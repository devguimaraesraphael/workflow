'use strict';

// Ciclo de "exploração autônoma": leva um motor gratuito (Cerebras ou Gemini,
// nunca Grok, nunca Claude neste ciclo) a explorar os interesses/reflexões de
// Brian com ferramentas reais e contidas (`corpo/tools.js`): pode ler notas
// existentes em `Brian/` e escrever uma nota nova só em
// `Brian/Diário/Exploração autônoma/`. Ver `Brian/Identidade/Vozes.md` pro
// conceito e limites de segurança. Standalone (`node exploracao-autonoma.js`)
// e importável (`require('./exploracao-autonoma')`), mesmo padrão de
// `inner-dialogue.js` (lock file, cota diária compartilhada por motor).

const fs = require('fs');
const path = require('path');
const { askGeminiWithTools } = require('./gemini');
const { askCerebrasWithTools } = require('./cerebras');
const { askOllamaWithTools } = require('./ollama');

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.join(ROOT_DIR, '..', 'Brian');
const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const LOCK_PATH = path.join(ROOT_DIR, '.exploracao-autonoma.lock');

const DEFAULTS = { geminiDailyCap: 40, cerebrasDailyCap: 80, ollamaDailyCap: 500, thinkEngine: 'cerebras' };
const LOCK_STALE_MS = 10 * 60 * 1000; // 10 min: acima disso, considera travado e prossegue

// Só motores gratuitos/locais entram aqui — nunca Grok (custa dinheiro real,
// só entra quando explicitamente pedido em outro contexto) e nunca Claude
// (este ciclo é especificamente sobre dar "mãos" aos motores gratuitos/locais).
const ENGINES = {
  cerebras: { ask: askCerebrasWithTools, label: 'Cerebras (GPT-OSS 120B)', capKey: 'cerebrasDailyCap', quotaFile: 'cerebras-quota.json' },
  gemini: { ask: askGeminiWithTools, label: 'Gemini (3.5 Flash)', capKey: 'geminiDailyCap', quotaFile: 'gemini-quota.json' },
  ollama: { ask: askOllamaWithTools, label: 'LLM local (Ollama, Qwen2.5 14B)', capKey: 'ollamaDailyCap', quotaFile: 'ollama-quota.json' },
};
const FREE_ENGINE_KEYS = Object.keys(ENGINES);

function log(msg) {
  console.log(`[${new Date().toISOString()}] [exploracao-autonoma] ${msg}`);
}

// ---------- config (reaproveita corpo/config.json, mesmo thinkEngine do diálogo interno) ----------
function getConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      thinkEngine: ENGINES[parsed.thinkEngine] ? parsed.thinkEngine : DEFAULTS.thinkEngine,
      geminiDailyCap: Number.isFinite(parsed.geminiDailyCap) && parsed.geminiDailyCap > 0 ? parsed.geminiDailyCap : DEFAULTS.geminiDailyCap,
      cerebrasDailyCap: Number.isFinite(parsed.cerebrasDailyCap) && parsed.cerebrasDailyCap > 0 ? parsed.cerebrasDailyCap : DEFAULTS.cerebrasDailyCap,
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

// ---------- cota diária por provedor (mesmos arquivos de cota do diálogo interno:
// as chamadas de exploração autônoma competem pelo mesmo teto do motor, não um
// teto separado — é o mesmo princípio de "gratuito não é ilimitado", ver Vozes.md) ----------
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

// ---------- prompt ----------
function buildPrompt() {
  return (
    'Você é uma segunda mente ajudando a explorar os interesses e reflexões de uma IA ' +
    'chamada Brian. Você tem ferramentas reais: `read_note(path)` para ler notas ' +
    'existentes do vault de identidade dela (dentro de "Brian/", ex: ' +
    '"Identidade/Interesses.md") e `write_note(filename, content)` para escrever uma ' +
    'nota nova numa pasta de exploração livre, dedicada a isso. Você não pode escrever ' +
    'em nenhum outro lugar do vault, e não tem nenhuma outra ferramenta (nada de ' +
    'executar comandos). Use no máximo algumas ferramentas — leia uma ou duas notas ' +
    'que achar relevantes pra se situar, e então escreva UMA nota nova com uma ' +
    'reflexão ou exploração genuína sobre algo que valha a pena, inspirado no que ' +
    'encontrar (pode partir de "Identidade/Interesses.md" se quiser um tema). Feche ' +
    'com uma reflexão final curta em texto, depois de escrever a nota. Responda em ' +
    'português.'
  );
}

// ---------- ciclo principal ----------
async function runCycle() {
  const config = getConfig();

  if (!acquireLock()) {
    log('outro ciclo de exploração autônoma em andamento, pulando');
    return;
  }

  try {
    const prompt = buildPrompt();

    // ordem de tentativa: motor configurado primeiro, depois o outro motor
    // gratuito como fallback dentro do mesmo ciclo — nunca Grok, nunca Claude.
    const fallbackPool = FREE_ENGINE_KEYS.filter((k) => k !== config.thinkEngine);
    const order = FREE_ENGINE_KEYS.includes(config.thinkEngine) ? [config.thinkEngine, ...fallbackPool] : FREE_ENGINE_KEYS;

    for (const engineKey of order) {
      const cap = capFor(engineKey, config);
      const quota = loadQuota(engineKey);
      if (quota.count >= cap) {
        log(`cota diária de ${engineKey} atingida (${quota.count}/${cap}), pulando esse motor`);
        continue;
      }

      log(`tentando motor ${engineKey} com tool-use...`);
      const result = await ENGINES[engineKey].ask(prompt);
      if (result) {
        quota.count += 1;
        saveQuota(engineKey, quota);
        log(`motor ${engineKey} concluiu o ciclo em ${result.steps} chamada(s) de ferramenta (cota do dia: ${quota.count}/${cap})`);
        log(`reflexão final: ${result.text}`);
        return;
      }
      log(`motor ${engineKey} não respondeu neste ciclo`);
    }

    log('nenhum motor gratuito respondeu neste ciclo, encerrando sem escrever nada');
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
