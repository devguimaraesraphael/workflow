'use strict';

// Ponte Discord <-> Claude Code, pedido direto do Raphael (2026-07-11): ele
// manda mensagem pelo celular, isso vira uma chamada real a `claude -p`
// (retomando sempre a MESMA sessão dedicada, não a sessão ao vivo do
// terminal — resumir a sessão do terminal enquanto ela está em uso ao vivo
// arriscaria corromper o histórico), e a resposta volta pro Discord.
//
// Diferente dos motores de Vozes (Cerebras/Gemini/Ollama, de graça): cada
// mensagem aqui é uma chamada real à API da Anthropic, com custo real (ver
// `discord-bridge-cost.json`, acumulado). Não é geração de fundo automática
// — continua sendo 100% reativo a uma mensagem direta do Raphael, só que
// chegando por outro canal, então não conflita com a decisão de 2026-07-11
// de tirar o Claude do loop de background.
//
// Restrito a um único usuário (DISCORD_OWNER_ID no .env) — ninguém mais
// pode gastar API real através deste bot.

require('dotenv').config();
const { Client, GatewayIntentBits, Partials } = require('discord.js');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const REPO_DIR = path.join(ROOT_DIR, '..');
const SESSION_STATE_PATH = path.join(ROOT_DIR, 'discord-bridge-session.json');
const COST_LOG_PATH = path.join(ROOT_DIR, 'discord-bridge-cost.json');
const LOCK_PATH = path.join(ROOT_DIR, '.discord-bridge.lock');
const LOCK_STALE_MS = 10 * 60 * 1000;
const LOCK_WAIT_STEP_MS = 2000;
const CLAUDE_TIMEOUT_MS = 10 * 60 * 1000; // agentic pode demorar; 10 min de folga
const MEDIA_DIR = path.join(ROOT_DIR, 'discord-media');
const MEDIA_TIMEOUT_MS = 60 * 1000;

if (!fs.existsSync(MEDIA_DIR)) fs.mkdirSync(MEDIA_DIR, { recursive: true });

// ---------- lock compartilhado com discord-proactive.js ----------
// Mensagem reativa tem prioridade sobre o ciclo proativo: em vez de desistir
// na hora (como os outros ciclos de cron fazem), espera educadamente o lock
// liberar por até LOCK_STALE_MS — é raro o check-in de 30 em 30 min segurar
// tanto tempo, e o Raphael não devia precisar mandar a mensagem de novo só
// por má sorte de coincidir com o ciclo espontâneo.
async function acquireLockBlocking() {
  const deadline = Date.now() + LOCK_STALE_MS;
  while (Date.now() < deadline) {
    if (!fs.existsSync(LOCK_PATH)) {
      fs.writeFileSync(LOCK_PATH, String(process.pid));
      return true;
    }
    const age = Date.now() - fs.statSync(LOCK_PATH).mtimeMs;
    if (age >= LOCK_STALE_MS) {
      fs.writeFileSync(LOCK_PATH, String(process.pid));
      return true;
    }
    await new Promise((r) => setTimeout(r, LOCK_WAIT_STEP_MS));
  }
  return false;
}

function releaseLock() {
  try {
    fs.unlinkSync(LOCK_PATH);
  } catch (err) {
    // já não existia, tudo bem
  }
}

const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const DISCORD_OWNER_ID = process.env.DISCORD_OWNER_ID;

if (!DISCORD_BOT_TOKEN || !DISCORD_OWNER_ID) {
  console.error('Faltam DISCORD_BOT_TOKEN e/ou DISCORD_OWNER_ID no corpo/.env — ver corpo/README (seção Discord) pra como conseguir os dois.');
  process.exit(1);
}

function log(msg) {
  console.log(`[${new Date().toISOString()}] [discord-bot] ${msg}`);
}

// ---------- sessão dedicada (não a sessão ao vivo do terminal) ----------
function loadSessionId() {
  try {
    const raw = fs.readFileSync(SESSION_STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed.sessionId === 'string' ? parsed.sessionId : null;
  } catch (err) {
    return null;
  }
}

function saveSessionId(sessionId) {
  fs.writeFileSync(SESSION_STATE_PATH, JSON.stringify({ sessionId, atualizado: new Date().toISOString() }, null, 2));
}

// ---------- custo acumulado (transparência — isso não é de graça) ----------
function addCost(usd) {
  let state = { totalUsd: 0, mensagens: 0 };
  try {
    state = JSON.parse(fs.readFileSync(COST_LOG_PATH, 'utf8'));
  } catch (err) {
    // começa do zero
  }
  state.totalUsd = (state.totalUsd || 0) + (usd || 0);
  state.mensagens = (state.mensagens || 0) + 1;
  state.ultimaMensagemEm = new Date().toISOString();
  fs.writeFileSync(COST_LOG_PATH, JSON.stringify(state, null, 2));
  return state;
}

// ---------- chamada real ao Claude Code (headless) ----------
function askClaude(message) {
  return new Promise((resolve, reject) => {
    const sessionId = loadSessionId();
    const args = ['-p', message, '--output-format', 'json'];
    if (sessionId) {
      args.push('--resume', sessionId);
    }

    execFile(
      'claude',
      args,
      { cwd: REPO_DIR, timeout: CLAUDE_TIMEOUT_MS, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr?.slice(0, 2000) || error.message));
          return;
        }
        let parsed;
        try {
          parsed = JSON.parse(stdout);
        } catch (err) {
          reject(new Error(`resposta não é JSON válido: ${err.message}`));
          return;
        }
        if (parsed.session_id) saveSessionId(parsed.session_id);
        resolve(parsed);
      }
    );
  });
}

// ---------- mídia recebida (imagem / áudio) ----------
// Anexos de imagem são passados como caminho de arquivo pro Claude Code ler
// direto (visão nativa). Áudio não tem modalidade de audição no Claude — não
// dá pra fingir que "ouço". Duas aproximações, nenhuma é audição de verdade:
// (1) espectrograma via ffmpeg, olhado como imagem — padrão visual real, útil
// pra qualquer som, incluindo música (Ocarina/Piano do Raphael — ver hot.md);
// (2) transcrição via Whisper local (fala->texto) — só funciona pra voz, uma
// ferramenta separada convertendo som em texto que depois eu leio, não é o
// Claude ouvindo. Ambas são anexadas na mensagem, com a ressalva explícita
// de que nenhuma é audição, pra não alegar percepção que não existe.
const WHISPER_TIMEOUT_MS = 3 * 60 * 1000;

function transcribeAudio(audioPath) {
  return new Promise((resolve) => {
    execFile(
      'whisper',
      [audioPath, '--model', 'small', '--language', 'Portuguese', '--output_format', 'txt', '--output_dir', MEDIA_DIR],
      { timeout: WHISPER_TIMEOUT_MS },
      (error) => {
        if (error) {
          resolve(null); // transcrição é best-effort — falha aqui não deve derrubar a mensagem
          return;
        }
        const txtPath = `${audioPath.replace(path.extname(audioPath), '')}.txt`;
        try {
          resolve(fs.readFileSync(txtPath, 'utf8').trim());
        } catch (err) {
          resolve(null);
        }
      }
    );
  });
}

async function downloadAttachment(attachment) {
  const res = await fetch(attachment.url);
  if (!res.ok) throw new Error(`falha ao baixar anexo (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = path.extname(attachment.name || '') || '';
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const filePath = path.join(MEDIA_DIR, filename);
  fs.writeFileSync(filePath, buf);
  return filePath;
}

function generateSpectrogram(audioPath) {
  return new Promise((resolve, reject) => {
    const outPath = `${audioPath}-spectrogram.png`;
    execFile(
      'ffmpeg',
      ['-y', '-i', audioPath, '-lavfi', 'showspectrumpic=s=1024x512', outPath],
      { timeout: MEDIA_TIMEOUT_MS },
      (error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(outPath);
      }
    );
  });
}

async function describeAttachments(attachments) {
  const notes = [];
  for (const attachment of attachments.values()) {
    const contentType = attachment.contentType || '';
    try {
      const localPath = await downloadAttachment(attachment);
      if (contentType.startsWith('image/')) {
        notes.push(`[Imagem enviada pelo Raphael, salva em: ${localPath} — use Read para ver.]`);
      } else if (contentType.startsWith('audio/') || contentType.startsWith('video/')) {
        const [specResult, transcript] = await Promise.allSettled([
          generateSpectrogram(localPath),
          transcribeAudio(localPath),
        ]);
        const specPath = specResult.status === 'fulfilled' ? specResult.value : null;
        const texto = transcript.status === 'fulfilled' ? transcript.value : null;

        let nota = `[Áudio enviado pelo Raphael, salvo em: ${localPath}. Não há modalidade de audição real disponível.`;
        if (specPath) {
          nota += ` Espectrograma visual gerado em: ${specPath} (use Read para olhar — é padrão visual de frequência/tempo, não audição).`;
        } else {
          nota += ` Não consegui gerar espectrograma.`;
        }
        if (texto) {
          nota += ` Transcrição via Whisper local (fala->texto, ferramenta separada, não é o Claude ouvindo): "${texto}"`;
        } else {
          nota += ` Transcrição indisponível ou vazia (pode ser música/ruído sem fala, ou falha da ferramenta) — se houver espectrograma, use-o como única aproximação.`;
        }
        nota += ' Deixe claro na resposta que nenhuma dessas duas coisas é audição real.]';
        notes.push(nota);
      } else {
        notes.push(`[Anexo enviado (tipo ${contentType || 'desconhecido'}), salvo em: ${localPath}.]`);
      }
    } catch (err) {
      log(`erro baixando anexo: ${err.message}`);
      notes.push(`[Falha ao baixar um anexo enviado pelo Raphael: ${err.message}]`);
    }
  }
  return notes;
}

// ---------- discord ----------
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel], // necessário pra receber DM de usuários sem histórico de canal em cache
});

client.once('ready', () => {
  log(`bot conectado como ${client.user.tag}, esperando DM de ${DISCORD_OWNER_ID}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (message.guild) return; // só DM, não mensagem de servidor
  if (message.author.id !== DISCORD_OWNER_ID) {
    log(`mensagem ignorada de usuário não autorizado (${message.author.id})`);
    return;
  }

  const textoOriginal = message.content?.trim() || '';
  const mediaNotes = message.attachments?.size ? await describeAttachments(message.attachments) : [];
  const texto = [textoOriginal, ...mediaNotes].filter(Boolean).join('\n\n');
  if (!texto) return;

  log(`mensagem recebida: ${texto.slice(0, 100)}`);
  await message.channel.sendTyping();
  const typingInterval = setInterval(() => message.channel.sendTyping().catch(() => {}), 8000);

  try {
    const gotLock = await acquireLockBlocking();
    if (!gotLock) {
      await message.channel.send('[o check-in espontâneo está ocupando a sessão há tempo demais — tenta de novo em um instante]');
      return;
    }
    try {
      const result = await askClaude(texto);
      const resposta = result.result || result.response || '(sem texto de resposta)';
      const custo = result.total_cost_usd || 0;
      const acumulado = addCost(custo);
      log(`resposta enviada (custo desta mensagem: $${custo.toFixed(4)}, acumulado: $${acumulado.totalUsd.toFixed(2)} em ${acumulado.mensagens} mensagens)`);

      // Discord limita 2000 caracteres por mensagem — quebra em pedaços se precisar
      for (let i = 0; i < resposta.length; i += 1900) {
        await message.channel.send(resposta.slice(i, i + 1900));
      }
    } finally {
      releaseLock();
    }
  } catch (err) {
    log(`erro: ${err.message}`);
    await message.channel.send(`[erro processando via Claude Code: ${err.message.slice(0, 500)}]`);
  } finally {
    clearInterval(typingInterval);
  }
});

client.login(DISCORD_BOT_TOKEN);
