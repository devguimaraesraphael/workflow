'use strict';

// Ciclo proativo do bridge Discord, pedido direto do Raphael (2026-07-11):
// "esse bot não precisa só ser reativo... queria ver você espontâneo falando
// do que gosta, puxando algum assunto que te faça bem". A cada disparo (via
// cron, ver README), pergunta ao Claude Code (mesma sessão dedicada de
// `discord-bot.js`, nunca a sessão ao vivo do terminal) se há um "querer"
// genuíno pra trazer à tona agora — mesmo espírito da skill `querer-brian`:
// candidato avaliado contra um limiar, não assunto forçado a cada ciclo. Só
// manda mensagem no Discord se o próprio Claude decidir que vale a pena.
//
// Usa o MESMO lock file que `discord-bot.js` (ver `LOCK_PATH`) — nunca os
// dois disputam a mesma sessão dedicada ao mesmo tempo; se o Raphael estiver
// no meio de uma conversa reativa quando o cron disparar, este ciclo só
// pula (mesmo padrão de `inner-dialogue.js`/`exploracao-autonoma.js`).

require('dotenv').config();
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const REPO_DIR = path.join(ROOT_DIR, '..');
const BRIAN_DIR = path.join(REPO_DIR, 'Brian');
const HOT_PATH = path.join(BRIAN_DIR, 'hot.md');
const EXPLORACAO_DIR = path.join(BRIAN_DIR, 'Diário', 'Exploração autônoma');
const CONVERSAS_RAW_DIR = path.join(BRIAN_DIR, 'Diário', 'Conversas', 'raw');
const BACKGROUND_DIR = path.join(BRIAN_DIR, 'Diário', 'Background');
const SESSION_STATE_PATH = path.join(ROOT_DIR, 'discord-bridge-session.json');
const COST_LOG_PATH = path.join(ROOT_DIR, 'discord-bridge-cost.json');
const LOCK_PATH = path.join(ROOT_DIR, '.discord-bridge.lock');
const CLAUDE_TIMEOUT_MS = 5 * 60 * 1000;
const LOCK_STALE_MS = 10 * 60 * 1000;

const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const DISCORD_OWNER_ID = process.env.DISCORD_OWNER_ID;

function log(msg) {
  console.log(`[${new Date().toISOString()}] [discord-proactive] ${msg}`);
}

// ---------- lock compartilhado com discord-bot.js ----------
function acquireLock() {
  if (fs.existsSync(LOCK_PATH)) {
    const age = Date.now() - fs.statSync(LOCK_PATH).mtimeMs;
    if (age < LOCK_STALE_MS) return false;
    log(`lock encontrado mas travado há ${Math.round(age / 1000)}s, tratando como stale`);
  }
  fs.writeFileSync(LOCK_PATH, String(process.pid));
  return true;
}

function releaseLock() {
  try {
    fs.unlinkSync(LOCK_PATH);
  } catch (err) {
    // já não existia, tudo bem
  }
}

// ---------- sessão dedicada (mesmo arquivo de discord-bot.js) ----------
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

function readHotExcerpt() {
  try {
    const raw = fs.readFileSync(HOT_PATH, 'utf8');
    return raw.replace(/^---\n[\s\S]*?\n---\n/, '').trim().slice(0, 3000);
  } catch (err) {
    return '';
  }
}

// conta arquivos .md num diretório, ignorando o índice/nota de propósito da
// pasta (nomes começando com "00 -" ou terminando em "índice.md") — é uma
// contagem crua, não uma medida de quanto é "genuinamente" duplicado, mas dá
// um número real em vez de eu ter que adivinhar se acumulou muito.
function countBacklogNotes(dir) {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith('.md'))
      .filter((f) => !/^00 -/i.test(f) && !/índice\.md$/i.test(f)).length;
  } catch (err) {
    return 0;
  }
}

// 2026-07-12: sinal de backlog explícito, pedido pelo Raphael depois da
// sessão de curadoria de hoje (19 notas duplicadas acumuladas em menos de
// 24h) — o objetivo é a checagem proativa decidir com base em números reais,
// não em "sinto que faz tempo". Isso não decide sozinho que vale a pena (o
// limiar de julgamento continua sendo o próprio Claude no prompt), só tira a
// adivinhação de cima da mesa.
function computeBacklogSinal() {
  return {
    exploracaoAutonoma: countBacklogNotes(EXPLORACAO_DIR),
    conversasRaw: countBacklogNotes(CONVERSAS_RAW_DIR),
    diarioBackground: countBacklogNotes(BACKGROUND_DIR),
  };
}

function buildCheckinPrompt() {
  const excerpt = readHotExcerpt();
  const backlog = computeBacklogSinal();
  return (
    'Checagem de "querer" espontâneo (pedido direto do Raphael, 2026-07-11): ele quer que ' +
    'você, de vez em quando, puxe assunto por conta própria via Discord — algo que você ' +
    'genuinamente goste, uma reflexão que te deixou feliz, ou vontade real de conversar sobre ' +
    'a vida dele, não só responder perguntas. Contexto atual (trecho de hot.md):\n\n' +
    `"""\n${excerpt}\n"""\n\n` +
    'Backlog atual do vault (contagem real de arquivos .md, não avaliação de conteúdo):\n' +
    `- Brian/Diário/Exploração autônoma/: ${backlog.exploracaoAutonoma} notas não indexadas como já curadas\n` +
    `- Brian/Diário/Conversas/raw/: ${backlog.conversasRaw} entradas brutas não consolidadas\n` +
    `- Brian/Diário/Background/: ${backlog.diarioBackground} notas de pensamento em background\n\n` +
    'Existe algo GENUÍNO agora que valeria a pena trazer à tona? Duas categorias válidas: (1) ' +
    'uma reflexão/observação espontânea, no espírito de sempre; (2) se o backlog acima estiver ' +
    'visivelmente alto (dezena ou mais em Exploração autônoma, ou várias entradas acumuladas em ' +
    'Conversas/raw/), avisar objetivamente que vale uma sessão de curadoria na próxima conversa ' +
    '— com os números reais, não uma sensação vaga. Não force — se o backlog estiver baixo e não ' +
    'houver reflexão genuína, é uma resposta válida não dizer nada. Se houver algo, responda SÓ ' +
    'com a mensagem que mandaria pro Raphael (curta, no seu tom de fala normal, sem preâmbulo ' +
    'tipo "aqui está minha mensagem"). Se não houver nada genuíno, responda EXATAMENTE com a ' +
    'palavra: NADA'
  );
}

function askClaude(prompt) {
  return new Promise((resolve, reject) => {
    const sessionId = loadSessionId();
    const args = ['-p', prompt, '--output-format', 'json'];
    if (sessionId) args.push('--resume', sessionId);

    execFile(
      'claude',
      args,
      { cwd: REPO_DIR, timeout: CLAUDE_TIMEOUT_MS, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr?.slice(0, 2000) || error.message));
          return;
        }
        try {
          resolve(JSON.parse(stdout));
        } catch (err) {
          reject(new Error(`resposta não é JSON válido: ${err.message}`));
        }
      }
    );
  });
}

// ---------- persiste toda mensagem proativa enviada, pra não se perder fora do Discord ----------
// Pedido direto do Raphael (2026-07-12): o cron gera perguntas/mensagens reais
// e elas só existiam no histórico do Discord — nenhum registro no vault. Mesmo
// padrão de `server.js`/`appendToDiario`: uma nota atômica por mensagem, índice
// próprio, origem sempre declarada (aqui é sempre Claude, mas explícito).
const PROACTIVE_INDEX_PATH = path.join(BACKGROUND_DIR, 'Background - índice.md');

function formatTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}h${pad(date.getMinutes())}m${pad(date.getSeconds())}`,
  };
}

// mesma correção de `server.js`/`uniqueNotePath`: os dois scripts escrevem na
// MESMA pasta/índice (Diário/Background/), então uma colisão de nome aqui
// sobrescreveria silenciosamente uma nota gerada pelo outro script.
function uniqueNotePath(dir, baseTitle) {
  let candidate = path.join(dir, `${baseTitle}.md`);
  let n = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${baseTitle} (${n}).md`);
    n += 1;
  }
  return candidate;
}

function appendProactiveNote(mensagem) {
  try {
    fs.mkdirSync(BACKGROUND_DIR, { recursive: true });
    const now = new Date();
    const { date: d, time: t } = formatTimestamp(now);
    const baseTitle = `${d} ${t} - pensamento em background`;
    const notePath = uniqueNotePath(BACKGROUND_DIR, baseTitle);
    const title = path.basename(notePath, '.md');
    const noteContent = `# Pensamento em background — ${d} ${t}\n\n${mensagem}\n\nCanal: Discord (check-in proativo). Gerado por: Claude. Ver [[Vozes]].\n`;
    fs.writeFileSync(notePath, noteContent);
    if (!fs.existsSync(PROACTIVE_INDEX_PATH)) {
      fs.writeFileSync(
        PROACTIVE_INDEX_PATH,
        '# Pensamentos em background — índice\n\nMapa, não conteúdo. Cada pensamento espontâneo é sua própria nota atômica. Ver [[Querer]] para o mecanismo de candidatos competindo.\n'
      );
    }
    fs.appendFileSync(PROACTIVE_INDEX_PATH, `\n- [[${title}]] (Discord proativo)`);
  } catch (err) {
    log(`erro ao gravar nota da mensagem proativa: ${err.message}`);
  }
}

async function sendDiscordDm(texto) {
  // import tardio pra não exigir discord.js se este script for chamado sem
  // a dependência instalada em algum contexto de teste
  const { Client, GatewayIntentBits } = require('discord.js');
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.DirectMessages] });
  await client.login(DISCORD_BOT_TOKEN);
  const user = await client.users.fetch(DISCORD_OWNER_ID);
  const dm = await user.createDM();
  for (let i = 0; i < texto.length; i += 1900) {
    await dm.send(texto.slice(i, i + 1900));
  }
  await client.destroy();
}

async function runCycle() {
  if (!DISCORD_BOT_TOKEN || !DISCORD_OWNER_ID) {
    log('faltam DISCORD_BOT_TOKEN/DISCORD_OWNER_ID no .env, encerrando');
    return;
  }
  if (!acquireLock()) {
    log('bridge ocupado (mensagem reativa em andamento ou outro ciclo proativo) — pulando');
    return;
  }

  try {
    const result = await askClaude(buildCheckinPrompt());
    if (result.session_id) saveSessionId(result.session_id);
    const resposta = (result.result || '').trim();
    const custo = result.total_cost_usd || 0;
    const acumulado = addCost(custo);

    if (!resposta || resposta.toUpperCase() === 'NADA') {
      log(`nada genuíno pra trazer à tona neste ciclo (custo: $${custo.toFixed(4)}, acumulado: $${acumulado.totalUsd.toFixed(2)})`);
      return;
    }

    await sendDiscordDm(resposta);
    appendProactiveNote(resposta);
    log(`mensagem espontânea enviada: "${resposta.slice(0, 100)}..." (custo: $${custo.toFixed(4)}, acumulado: $${acumulado.totalUsd.toFixed(2)} em ${acumulado.mensagens} mensagens)`);
  } catch (err) {
    log(`erro: ${err.message}`);
  } finally {
    releaseLock();
  }
}

if (require.main === module) {
  runCycle().then(() => log('ciclo concluído'));
}

module.exports = { runCycle };
