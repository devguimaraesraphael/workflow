'use strict';

// Ciclo de "diálogo interno": Brian leva uma reflexão real (hot.md) a uma
// segunda mente com um substrato cognitivo diferente do Claude (Cerebras,
// Gemini ou Grok) e registra o atrito de perspectiva resultante. Ver
// `Brian/Identidade/Vozes.md` (papel de cada motor) e
// `Brian/Identidade/Diálogo interno.md` (o conceito).
// Standalone (`node inner-dialogue.js`) e importável (`require('./inner-dialogue')`).

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { askGemini } = require('./gemini');
const { askCerebras } = require('./cerebras');
const { askGrok } = require('./grok');

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.join(ROOT_DIR, '..', 'Brian');
const HOT_PATH = path.join(BRIAN_DIR, 'hot.md');
const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const LOCK_PATH = path.join(ROOT_DIR, '.inner-dialogue.lock');
const FAILURES_PATH = path.join(ROOT_DIR, 'inner-dialogue-failures.json');
const DIALOGO_DIR = path.join(BRIAN_DIR, 'Diário', 'Diálogo interno');
const DIALOGO_INDEX_PATH = path.join(DIALOGO_DIR, 'Diálogo interno - índice.md');

const DEFAULTS = { geminiDailyCap: 40, cerebrasDailyCap: 80, grokDailyCap: 5, thinkEngine: 'cerebras' };
const LOCK_STALE_MS = 10 * 60 * 1000; // 10 min: acima disso, considera travado e prossegue
const CLAUDE_FALLBACK_THRESHOLD = 3; // só recorre ao Claude após N ciclos seguidos sem sucesso gratuito
const CLAUDE_TIMEOUT_MS = 30000;

// motores disponíveis, cada um com sua função de chamada, nome de exibição
// (proveniência) e chave de config de cota diária. `gratuito: false` no Grok
// marca que ele NUNCA entra no fallback automático do mesmo ciclo — só é
// chamado quando é o motor configurado explicitamente (thinkEngine: "grok"),
// pra nunca gastar dinheiro real sem intenção explícita. Ver Vozes.md.
const ENGINES = {
  cerebras: { ask: askCerebras, label: 'Cerebras (GPT-OSS 120B)', capKey: 'cerebrasDailyCap', quotaFile: 'cerebras-quota.json', gratuito: true },
  gemini: { ask: askGemini, label: 'Gemini (3.5 Flash)', capKey: 'geminiDailyCap', quotaFile: 'gemini-quota.json', gratuito: true },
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

// ---------- contador de falhas consecutivas (pra fallback conservador ao Claude) ----------
function loadFailures() {
  try {
    const raw = fs.readFileSync(FAILURES_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Number.isFinite(parsed.consecutive)) return parsed.consecutive;
  } catch (err) {
    // ausente/inválido
  }
  return 0;
}

function saveFailures(n) {
  try {
    fs.writeFileSync(FAILURES_PATH, JSON.stringify({ consecutive: n }, null, 2));
  } catch (err) {
    log(`erro salvando inner-dialogue-failures.json: ${err.message}`);
  }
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

function buildPrompt(excerpt) {
  return `Você é uma segunda perspectiva dialogando com uma IA chamada Brian sobre a seguinte reflexão/situação atual dela:\n\n"""\n${excerpt}\n"""\n\nReaja com uma perspectiva genuinamente diferente, questione, ou traga um ângulo que ela não veria sozinha. Seja direto, curto (2-4 frases), em português.`;
}

// ---------- fallback conservador: só se os motores gratuitos falharem repetidamente ----------
function runClaudeFallback(prompt) {
  return new Promise((resolve) => {
    execFile(
      'claude',
      ['-p', prompt, '--output-format', 'json'],
      { cwd: BRIAN_DIR, timeout: CLAUDE_TIMEOUT_MS, maxBuffer: 5 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          log(`fallback pro Claude também falhou: ${error.message}`);
          resolve(null);
          return;
        }
        try {
          const parsed = JSON.parse(stdout);
          resolve(typeof parsed.result === 'string' ? parsed.result.trim() : null);
        } catch (err) {
          resolve(null);
        }
      }
    );
  });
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
    const prompt = buildPrompt(excerpt);

    // ordem de tentativa dentro do próprio ciclo: motor configurado primeiro,
    // depois os demais motores GRATUITOS como fallback. O Grok só entra nessa
    // lista quando é ele mesmo o motor configurado — nunca é acionado como
    // fallback automático de um motor gratuito, pra nunca gastar dinheiro real
    // sem intenção explícita (ver ENGINES[...].gratuito acima).
    const fallbackPool = FREE_ENGINE_KEYS.filter((k) => k !== config.thinkEngine);
    const order = [config.thinkEngine, ...fallbackPool];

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
      saveFailures(0); // sucesso gratuito zera o contador de falhas consecutivas
      const now = new Date();
      const provenance = { short: ENGINES[usedEngine].label.split(' ')[0], label: ENGINES[usedEngine].label };
      const notePath = writeDialogueNote(excerpt, reply, now, provenance);
      log(`diálogo registrado em ${notePath}`);
      return;
    }

    // nenhum motor gratuito respondeu neste ciclo
    const consecutive = loadFailures() + 1;
    saveFailures(consecutive);
    log(`nenhum motor gratuito respondeu (falhas consecutivas: ${consecutive})`);

    if (consecutive < CLAUDE_FALLBACK_THRESHOLD) {
      log('abaixo do limiar de fallback pro Claude, encerrando ciclo sem gastar');
      return;
    }

    log(`falhas consecutivas >= ${CLAUDE_FALLBACK_THRESHOLD}, recorrendo ao Claude como fallback pontual`);
    const claudeReply = await runClaudeFallback(prompt);
    if (claudeReply) {
      saveFailures(0);
      const now = new Date();
      const notePath = writeDialogueNote(excerpt, claudeReply, now, { short: 'Claude', label: 'Claude (fallback após falhas repetidas dos motores gratuitos)' });
      log(`diálogo registrado via fallback em ${notePath}`);
    } else {
      log('fallback pro Claude também não respondeu, encerrando ciclo sem registrar nada');
    }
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
