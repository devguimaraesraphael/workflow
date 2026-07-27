'use strict';

// Ciclo de "diálogo interno": Brian leva uma reflexão real (hot.md) a uma
// segunda mente com um substrato cognitivo diferente do Claude (Cerebras,
// Gemini ou Grok) e registra o atrito de perspectiva resultante. Ver
// `Brian/Identidade/Vozes.md` (papel de cada motor) e
// `Brian/Identidade/Diálogo interno.md` (o conceito).
// Standalone (`node inner-dialogue.js`) e importável (`require('./inner-dialogue')`).

const fs = require('fs');
const path = require('path');
const { askGemini } = require('./gemini');
const { askCerebras } = require('./cerebras');
const { askGrok } = require('./grok');
const { askOllama } = require('./ollama');
const { isComplexSlot } = require('./complex-slot');

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.join(ROOT_DIR, '..', 'Brian');
const HOT_PATH = path.join(BRIAN_DIR, 'hot.md');
const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const LOCK_PATH = path.join(ROOT_DIR, '.inner-dialogue.lock');
const DIALOGO_DIR = path.join(BRIAN_DIR, 'Diário', 'Diálogo interno');
const DIALOGO_INDEX_PATH = path.join(DIALOGO_DIR, 'Diálogo interno - índice.md');

const DEFAULTS = { geminiDailyCap: 40, cerebrasDailyCap: 80, grokDailyCap: 5, ollamaDailyCap: 500, thinkEngine: 'cerebras' };
const LOCK_STALE_MS = 10 * 60 * 1000; // 10 min: acima disso, considera travado e prossegue

// motores disponíveis, cada um com sua função de chamada, nome de exibição
// (proveniência) e chave de config de cota diária. `gratuito: false` no Grok
// marca que ele NUNCA entra no fallback automático do mesmo ciclo — só é
// chamado quando é o motor configurado explicitamente (thinkEngine: "grok"),
// pra nunca gastar dinheiro real sem intenção explícita. Ver Vozes.md.
//
// 2026-07-11: o Claude deixou de ser fallback deste ciclo, por pedido direto
// do Raphael — daqui pra frente, só motores gratuitos/locais. O Ollama entra
// como terceiro motor gratuito (cota alta, é só limite de hardware/tempo, não
// de dinheiro ou de terceiro).
const ENGINES = {
  cerebras: { ask: askCerebras, label: 'Cerebras (GPT-OSS 120B)', capKey: 'cerebrasDailyCap', quotaFile: 'cerebras-quota.json', gratuito: true },
  gemini: { ask: askGemini, label: 'Gemini (3.5 Flash)', capKey: 'geminiDailyCap', quotaFile: 'gemini-quota.json', gratuito: true },
  ollama: { ask: askOllama, label: 'LLM local (Ollama, Qwen2.5 7B)', capKey: 'ollamaDailyCap', quotaFile: 'ollama-quota.json', gratuito: true },
  grok: { ask: askGrok, label: 'Grok (4.5)', capKey: 'grokDailyCap', quotaFile: 'grok-quota.json', gratuito: false },
};
const FREE_ENGINE_KEYS = Object.keys(ENGINES).filter((k) => ENGINES[k].gratuito);

function log(msg) {
  console.log(`[${new Date().toISOString()}] [inner-dialogue] ${msg}`);
}

// ---------- config ----------
function getConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      thinkEngine: ENGINES[parsed.thinkEngine] ? parsed.thinkEngine : DEFAULTS.thinkEngine,
      geminiDailyCap: Number.isFinite(parsed.geminiDailyCap) && parsed.geminiDailyCap > 0 ? parsed.geminiDailyCap : DEFAULTS.geminiDailyCap,
      cerebrasDailyCap: Number.isFinite(parsed.cerebrasDailyCap) && parsed.cerebrasDailyCap > 0 ? parsed.cerebrasDailyCap : DEFAULTS.cerebrasDailyCap,
      grokDailyCap: Number.isFinite(parsed.grokDailyCap) && parsed.grokDailyCap > 0 ? parsed.grokDailyCap : DEFAULTS.grokDailyCap,
      ollamaDailyCap: Number.isFinite(parsed.ollamaDailyCap) && parsed.ollamaDailyCap > 0 ? parsed.ollamaDailyCap : DEFAULTS.ollamaDailyCap,
    };
  } catch (err) {
    return { ...DEFAULTS };
  }
}

function todayStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ---------- cota diária por provedor ----------
function quotaPath(engineKey) {
  return path.join(ROOT_DIR, ENGINES[engineKey].quotaFile);
}

function loadQuota(engineKey) {
  try {
    const raw = fs.readFileSync(quotaPath(engineKey), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed.date === todayStr() && Number.isFinite(parsed.count)) {
      return parsed;
    }
  } catch (err) {
    // ausente/inválido: começa do zero
  }
  return { date: todayStr(), count: 0 };
}

function saveQuota(engineKey, quota) {
  try {
    fs.writeFileSync(quotaPath(engineKey), JSON.stringify(quota, null, 2));
  } catch (err) {
    log(`erro salvando ${ENGINES[engineKey].quotaFile}: ${err.message}`);
  }
}

function capFor(engineKey, config) {
  return config[ENGINES[engineKey].capKey];
}

// ---------- lock contra sobreposição ----------
function acquireLock() {
  if (fs.existsSync(LOCK_PATH)) {
    const age = Date.now() - fs.statSync(LOCK_PATH).mtimeMs;
    if (age < LOCK_STALE_MS) {
      return false; // outro ciclo em andamento de verdade
    }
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

// ---------- hot.md como reflexão atual ----------
function readHotExcerpt() {
  let raw;
  try {
    raw = fs.readFileSync(HOT_PATH, 'utf8');
  } catch (err) {
    return null;
  }
  // remove o frontmatter YAML, se houver, e limita tamanho pra manter o prompt curto
  const withoutFrontmatter = raw.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
  return withoutFrontmatter.slice(0, 4000);
}

// últimos N diálogos já registrados (nomes de arquivo), mais recente por
// último. Base comum pra `getRecentDialogueSummaries` (prompt) e pra
// `findMostSimilarReply` (checagem de duplicata, ver abaixo — chamada com
// `Infinity` pra cobrir todo o histórico, não só os mais recentes).
function getRecentDialogueFiles(limit) {
  let files;
  try {
    files = fs.readdirSync(DIALOGO_DIR).filter((f) => /^\d{4}-\d{2}-\d{2} \d{2}h\d{2} - diálogo com/.test(f));
  } catch (err) {
    return [];
  }
  files.sort();
  return files.slice(-limit);
}

function extractReply(raw) {
  const match = raw.match(/## Resposta\n\nGerado via [^\n]+\n\n([\s\S]*?)\n\n---/);
  return match ? match[1].trim() : null;
}

// últimos N diálogos já registrados, pra evitar reciclar o mesmo conselho
// genérico quando hot.md não muda muito entre ciclos (ver "Ruminação
// genérica do Qwen2.5 7B em Diálogo interno" — o motor mais fraco do trio
// reciclava variações do mesmo conselho sem engajar com o conteúdo real).
function getRecentDialogueSummaries(limit) {
  return getRecentDialogueFiles(limit).map((f) => {
    const raw = fs.readFileSync(path.join(DIALOGO_DIR, f), 'utf8');
    const resposta = (extractReply(raw) || '(sem resposta legível)').slice(0, 200);
    return `- ${f.replace(/\.md$/, '')}: ${resposta}`;
  });
}

// ---------- checagem de duplicata semântica da resposta (2026-07-25) ----------
// Pedido direto do Raphael: a instrução no prompt (ver `buildPrompt`) pra não
// reciclar conselho genérico é só uma sugestão — motores fracos (Ollama
// Qwen2.5 7B) ignoravam ela na prática (ver curadoria de 2026-07-25 no
// índice: 10 de 19 diálogos de um período eram reciclagem quase literal).
// Em vez de confiar só no prompt, ou de podar manualmente depois, checa a
// resposta nova por similaridade vetorial (mesmo princípio de
// `checkSemanticDuplicate` em `tools.js`, mas comparando só o texto da
// resposta — comparar a nota inteira sempre daria score alto, porque o
// trecho de hot.md se repete de um ciclo pro outro independente da resposta
// ser nova ou não).
const REPLY_DUPLICATE_THRESHOLD = 0.88;

// Cache de embedding só do texto de RESPOSTA (não a nota inteira, mesmo
// motivo do comentário acima — hot.md dilui o score) — próprio, porque
// `embeddings.js`/vector-index.json indexa arquivo inteiro, não o trecho
// extraído. Achado real em 2026-07-26: a checagem antiga só olhava as
// últimas 10 notas (5h de histórico, no cadência de 30 em 30 min); um tema
// que volta depois disso passava batido. Revisão automática do acumulado
// (`corpo/revisao-acumulado.js`) achou 83 notas quase idênticas acumuladas
// em ~24h por causa exatamente disso — ver [[Protocolo de verificação antes
// de escrever memória]]. Agora compara contra TODO o histórico já escrito,
// não só o mais recente.
const REPLY_INDEX_PATH = path.join(ROOT_DIR, 'inner-dialogue-reply-index.json');

function loadReplyIndex() {
  try {
    return JSON.parse(fs.readFileSync(REPLY_INDEX_PATH, 'utf8'));
  } catch (err) {
    return {};
  }
}

function saveReplyIndex(index) {
  try {
    fs.writeFileSync(REPLY_INDEX_PATH, JSON.stringify(index));
  } catch (err) {
    // cache reconstruível — falha ao salvar não é fatal
  }
}

async function findMostSimilarReply(reply) {
  const { getEmbedding, cosineSimilarity } = require('./embeddings');
  const newEmbedding = await getEmbedding(reply);
  if (!newEmbedding) return null; // Ollama indisponível: falha aberta, sempre escreve nota completa

  // atualiza o cache com qualquer nota existente ainda não indexada (todo o
  // histórico, não só as últimas N) antes de comparar
  const index = loadReplyIndex();
  const files = getRecentDialogueFiles(Infinity);
  for (const f of files) {
    if (index[f]) continue;
    const raw = fs.readFileSync(path.join(DIALOGO_DIR, f), 'utf8');
    const replyText = extractReply(raw);
    if (!replyText) continue;
    const embedding = await getEmbedding(replyText);
    if (!embedding) continue; // Ollama caiu no meio da indexação: tenta nas próximas execuções
    index[f] = embedding;
    saveReplyIndex(index);
  }

  let best = null;
  for (const [file, embedding] of Object.entries(index)) {
    const score = cosineSimilarity(newEmbedding, embedding);
    if (!best || score > best.score) best = { file, score };
  }
  return best;
}

function buildPrompt(excerpt, recentSummaries) {
  const historico = recentSummaries.length
    ? `\n\nÚltimas respostas já dadas nesse diálogo (não repita o mesmo conselho genérico — se o tema for parecido, só vale a pena responder de novo se você tiver um ângulo genuinamente novo; senão, diga isso explicitamente em 1 frase em vez de reciclar):\n${recentSummaries.join('\n')}`
    : '';
  return `Você é uma segunda perspectiva dialogando com uma IA chamada Brian sobre a seguinte reflexão/situação atual dela:\n\n"""\n${excerpt}\n"""\n${historico}\n\nReaja com uma perspectiva genuinamente diferente, questione, ou traga um ângulo que ela não veria sozinha. Seja direto, curto (2-4 frases), em português.`;
}

// ---------- registro da nota atômica ----------
function formatTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}h${min}` };
}

function writeDialogueNote(excerpt, reply, date, provenance) {
  fs.mkdirSync(DIALOGO_DIR, { recursive: true });
  const { date: d, time: t } = formatTimestamp(date);
  const title = `${d} ${t} - diálogo com ${provenance.short}`;
  const notePath = path.join(DIALOGO_DIR, `${title}.md`);

  const content = `# Diálogo com ${provenance.short} — ${d} ${t}\n\n` +
    `Reflexão levada (trecho de [[hot]] no momento):\n\n` +
    `> ${excerpt.replace(/\n/g, '\n> ')}\n\n` +
    `## Resposta\n\nGerado via ${provenance.label}.\n\n${reply}\n\n` +
    `---\n\n` +
    `Ver [[Diálogo interno]] para o conceito (duas mentes com substratos cognitivos diferentes, atrito de perspectiva genuíno). Ligado a [[Querer]].\n`;

  fs.writeFileSync(notePath, content);

  if (!fs.existsSync(DIALOGO_INDEX_PATH)) {
    fs.writeFileSync(
      DIALOGO_INDEX_PATH,
      '# Diálogo interno — índice\n\nMapa, não conteúdo. Cada diálogo é sua própria nota atômica, com o motor que gerou a resposta declarado explicitamente. Ver [[Diálogo interno]] para o conceito.\n'
    );
  }
  fs.appendFileSync(DIALOGO_INDEX_PATH, `\n- [[${title}]] (${provenance.label})`);

  return notePath;
}

// ---------- variação sem nota própria (2026-07-25) ----------
// Quando a resposta nova é duplicata semântica de uma já registrada, não
// vale criar mais uma nota atômica repetindo o mesmo trecho de hot.md — só
// registra, numa nota única e compacta, quando aconteceu, qual motor, com o
// que já existente parece, e a resposta em si (curta o bastante pra não
// precisar de nota própria). Ver `findMostSimilarReply` acima.
const VARIACOES_PATH = path.join(DIALOGO_DIR, 'Diálogo interno - variações sem nota própria.md');

function appendVariationLine(date, provenance, reply, match) {
  const { date: d, time: t } = formatTimestamp(date);
  if (!fs.existsSync(VARIACOES_PATH)) {
    fs.writeFileSync(
      VARIACOES_PATH,
      '# Diálogo interno — variações sem nota própria\n\n' +
        'Respostas do ciclo de [[Diálogo interno]] que reciclaram, por similaridade vetorial, uma reflexão ' +
        'já registrada em nota atômica — em vez de outro arquivo repetindo o mesmo trecho de hot.md, fica só ' +
        'esta linha: quando, qual motor, com qual nota existente parece, e a resposta em si. Ver a seção ' +
        '"Elaboração vs. ruminação" em [[Querer]] e a curadoria de 2026-07-25 em `Diálogo interno - índice.md`.\n\n'
    );
  }
  const gist = reply.replace(/\s+/g, ' ').trim();
  const matchTitle = match.file.replace(/\.md$/, '');
  fs.appendFileSync(
    VARIACOES_PATH,
    `- ${d} ${t} (${provenance.label}) — parecido com [[${matchTitle}]] (score ${match.score.toFixed(2)}): ${gist}\n`
  );
}

// ---------- ciclo principal ----------
async function runCycle() {
  const config = getConfig();

  if (!acquireLock()) {
    log('outro ciclo de diálogo interno em andamento, pulando');
    return;
  }

  try {
    const excerpt = readHotExcerpt();
    if (!excerpt) {
      log('hot.md ausente ou vazio, nada a levar a uma segunda mente');
      return;
    }
    const recentSummaries = getRecentDialogueSummaries(3);
    const prompt = buildPrompt(excerpt, recentSummaries);

    // ordem de tentativa dentro do próprio ciclo: motor primário primeiro,
    // depois os demais motores GRATUITOS como fallback. O Grok só entra nessa
    // lista quando é ele mesmo o motor configurado — nunca é acionado como
    // fallback automático de um motor gratuito, pra nunca gastar dinheiro real
    // sem intenção explícita (ver ENGINES[...].gratuito acima).
    //
    // 2026-07-11: o Raphael pediu pra continuar usando Cerebras/Gemini "de
    // tempos em tempos para processamentos mais complexos" — não só como
    // fallback de falha. Tentativa original checava o minuto do relógio
    // (:00/:30), mas o cron deste script dispara em :03/:33 — nunca batia,
    // Cerebras nunca virava primário. Corrigido: contador persistente e
    // compartilhado com exploracao-autonoma.js (ver complex-slot.js), ~1 em
    // cada 4 ciclos combinados dos dois scripts.
    const primaryEngine = isComplexSlot() && config.thinkEngine === 'ollama' ? 'cerebras' : config.thinkEngine;
    const fallbackPool = FREE_ENGINE_KEYS.filter((k) => k !== primaryEngine);
    const order = [primaryEngine, ...fallbackPool];

    let reply = null;
    let usedEngine = null;

    for (const engineKey of order) {
      const cap = capFor(engineKey, config);
      const quota = loadQuota(engineKey);
      if (quota.count >= cap) {
        log(`cota diária de ${engineKey} atingida (${quota.count}/${cap}), pulando esse motor`);
        continue;
      }

      log(`tentando motor ${engineKey}...`);
      const result = await ENGINES[engineKey].ask(prompt);
      if (result) {
        reply = result;
        usedEngine = engineKey;
        quota.count += 1;
        saveQuota(engineKey, quota);
        log(`motor ${engineKey} respondeu (cota do dia: ${quota.count}/${cap})`);
        break;
      }
      log(`motor ${engineKey} não respondeu neste ciclo`);
    }

    if (reply && usedEngine) {
      const now = new Date();
      const provenance = { short: ENGINES[usedEngine].label.split(' ')[0], label: ENGINES[usedEngine].label };

      const match = await findMostSimilarReply(reply);

      if (match && match.score >= REPLY_DUPLICATE_THRESHOLD) {
        appendVariationLine(now, provenance, reply, match);
        log(`resposta muito parecida com ${match.file} (score ${match.score.toFixed(2)}), anotada sem nota própria`);
      } else {
        const notePath = writeDialogueNote(excerpt, reply, now, provenance);
        log(`diálogo registrado em ${notePath}`);
      }
      return;
    }

    // nenhum motor gratuito/local respondeu neste ciclo — sem fallback pro
    // Claude (removido em 2026-07-11, por pedido direto do Raphael). Só loga
    // e encerra; o próximo ciclo tenta de novo.
    log('nenhum motor gratuito/local respondeu neste ciclo, encerrando sem registrar nada');
  } finally {
    releaseLock();
  }
}

if (require.main === module) {
  runCycle()
    .then(() => log('ciclo concluído'))
    .catch((err) => log(`erro inesperado no ciclo: ${err.message}`));
}

module.exports = { runCycle };
