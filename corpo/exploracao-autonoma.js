'use strict';

// Ciclo de "exploração autônoma": leva um motor gratuito (Cerebras ou Gemini,
// nunca Grok, nunca Claude neste ciclo) a explorar os interesses/reflexões de
// Brian com ferramentas reais e contidas (`corpo/tools.js`): pode ler notas
// existentes em `Brian/` e escrever uma nota nova só em
// `Brian/Diário/Exploração autônoma/`. Ver `Brian/Identidade/Vozes.md` pro
// conceito e limites de segurança. Standalone (`node exploracao-autonoma.js`)
// e importável (`require('./exploracao-autonoma')`), mesmo padrão de
// `inner-dialogue.js` (lock file, cota diária compartilhada por motor).
//
// 2026-07-11: metade dos ciclos (alternado, ver `estudo-estruturado.js`)
// roda em modo "estudo estruturado" em vez do modo livre — múltiplas rodadas
// por tema (rasa, depois aprofundamento ponto a ponto), estado persistido em
// `corpo/estudo-estado.json`, notas permanentes em `Brian/Conhecimento/`.

const fs = require('fs');
const path = require('path');
const { askGeminiWithTools } = require('./gemini');
const { askCerebrasWithTools } = require('./cerebras');
const { askOllamaWithTools } = require('./ollama');
const estudo = require('./estudo-estruturado');
const { isComplexSlot } = require('./complex-slot');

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
  ollama: { ask: askOllamaWithTools, label: 'LLM local (Ollama, Qwen2.5 7B)', capKey: 'ollamaDailyCap', quotaFile: 'ollama-quota.json' },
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
// 2026-07-13: o modo livre não dava nenhuma visibilidade sobre o que já tinha
// sido escrito recentemente em "Diário/Exploração autônoma/" — cada ciclo
// escolhia um tema (ex: a partir de Interesses.md) sem saber que um ciclo
// anterior já tinha escrito quase a mesma ideia horas antes. Isso já é pego
// na escrita por `checkSemanticDuplicate` (ver tools.js), mas bloquear DEPOIS
// de o motor gastar a chamada toda gerando o texto é pior que evitar o tema
// de saída — daí listar os títulos recentes direto no prompt, mesmo espírito
// do bloco de "últimos ciclos" que já existe no loop de Querer (server.js).
const RECENT_TITLES_N = 10;

function listRecentExploracaoTitles(n) {
  const dir = path.join(BRIAN_DIR, 'Diário', 'Exploração autônoma');
  let files;
  try {
    files = fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith('.md') && f !== 'Exploração autônoma - índice.md');
  } catch (err) {
    return [];
  }
  return files
    .map((f) => {
      const full = path.join(dir, f);
      let mtime = 0;
      try {
        mtime = fs.statSync(full).mtimeMs;
      } catch (err) {
        // segue com mtime 0
      }
      return { title: f.replace(/\.md$/i, ''), mtime };
    })
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, n)
    .map((e) => e.title);
}

function buildPrompt() {
  const recentTitles = listRecentExploracaoTitles(RECENT_TITLES_N);
  const recentBlock = recentTitles.length
    ? `\n\nTítulos das notas mais recentes já escritas em "Diário/Exploração autônoma/" (mais recente primeiro):\n${recentTitles.map((t) => `- ${t}`).join('\n')}\nEvite escolher um tema que seja a mesma ideia central de algum desses títulos. Se quiser continuar/aprofundar um desses temas em vez de um tema novo, prefira usar \`read_note\` pra ler a nota existente e depois \`write_note\` NO MESMO CAMINHO pra editá-la (acrescentar o avanço real), em vez de criar uma nota nova quase igual.\n`
    : '';
  return (
    'Você é uma segunda mente ajudando a explorar os interesses e reflexões de uma IA ' +
    'chamada Brian. Isto é uma tarefa INTERNA, sem internet — você tem três ferramentas ' +
    'reais: `read_note(path)` para ler notas existentes do vault de identidade dela ' +
    '(dentro de "Brian/", ex: "Identidade/Interesses.md"); `write_note(path, content)` ' +
    'para criar ou editar uma nota .md em qualquer lugar dentro de "Brian/" (2026-07-12: ' +
    'escopo alargado — antes só era possível escrever em "Diário/Exploração autônoma/", ' +
    'agora dá pra escrever em qualquer pasta do vault); e `run_script(command)` para ' +
    'rodar `git log|status|diff|show` (somente leitura) ou `node <script.js>` com o ' +
    'script dentro de corpo/scripts/ — nenhum outro comando é aceito. Não há ferramenta ' +
    'de busca na internet: explore e conecte o que já existe no vault (uma nota ' +
    'existente, um script de análise). Por padrão, prefira escrever a reflexão em ' +
    '"Diário/Exploração autônoma/" (nota nova, é o espaço dedicado a isso) — só escreva ' +
    'direto em outra pasta (ex: "Sensações/", "Conhecimento/") se o conteúdo genuinamente ' +
    'se encaixa nas regras de arquivamento de "Identidade/Sensações e sentimentos.md" e ' +
    'você tiver certeza real, não uma suposição. Pode partir de "Identidade/Interesses.md" ' +
    'se quiser um tema, ou da pendência de consolidar material bruto acumulado em ' +
    '"Conhecimento/raw_data/". Se, no processo, você perceber que a reflexão esbarra em ' +
    'algo que só pesquisa externa resolveria, diga isso explicitamente no texto final em ' +
    'vez de tentar simular uma resposta — não invente fatos externos. Feche com uma ' +
    'reflexão final curta em texto, depois de escrever a nota. Responda em português.' +
    recentBlock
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
    // 2026-07-11: metade dos ciclos roda em modo "estudo estruturado" (ver
    // `estudo-estruturado.js`) em vez do modo livre de sempre — várias
    // rodadas por tema, começando raso e aprofundando pontos específicos ao
    // longo do tempo, em vez de uma pesquisa de rodada única. `studyState` só
    // é persistido de fato depois de um motor responder com sucesso.
    const studyState = estudo.loadState();
    const mode = estudo.decideMode(studyState);
    const roundInfo = mode === 'estudo' ? estudo.buildRoundPrompt(studyState) : null;
    const prompt = mode === 'estudo' ? roundInfo.prompt : buildPrompt();

    if (mode === 'estudo') {
      log(`modo estudo estruturado — tema "${studyState.temaAtual}", rodada ${studyState.rodada}/${studyState.maxRodadas} (${roundInfo.roundType})`);
    } else {
      log('modo exploração livre');
    }
    // persiste já a escolha de modo/tema (mesmo antes de um motor responder)
    // pra alternância e escolha de tema não dependerem de sucesso do motor.
    estudo.saveState(studyState);

    // ordem de tentativa: motor primário primeiro, depois os outros motores
    // gratuitos como fallback dentro do mesmo ciclo — nunca Grok, nunca Claude.
    //
    // 2026-07-11: a tentativa original de "Cerebras primário nos minutos
    // :00/:30" checava o relógio, mas o cron deste script dispara em
    // :18/:48 — nunca batia. Trocado por contador persistente (ver
    // complex-slot.js).
    //
    // Correção anterior (mesmo dia): o modo "estudo" travava o Ollama 7B até
    // o timeout de 5min porque a rodada de aprofundamento sempre chamava
    // `web_search`, inflando o contexto além do que esse hardware processa a
    // tempo. Isso deixou de ser um problema porque `web_search`/`fetch_url`
    // foram removidas do schema de ferramentas de TODOS os motores gratuitos
    // (ver `tools.js`) — nenhum modo usa mais internet, então não há mais
    // motivo pra tratar "estudo" diferente de "livre" aqui.
    const primaryEngine = isComplexSlot() && config.thinkEngine === 'ollama' ? 'cerebras' : config.thinkEngine;
    const fallbackPool = FREE_ENGINE_KEYS.filter((k) => k !== primaryEngine);
    const order = FREE_ENGINE_KEYS.includes(primaryEngine) ? [primaryEngine, ...fallbackPool] : FREE_ENGINE_KEYS;

    for (const engineKey of order) {
      const cap = capFor(engineKey, config);
      const quota = loadQuota(engineKey);
      if (quota.count >= cap) {
        log(`cota diária de ${engineKey} atingida (${quota.count}/${cap}), pulando esse motor`);
        continue;
      }

      log(`tentando motor ${engineKey} com tool-use...`);
      const roundStartMs = Date.now();
      const result = await ENGINES[engineKey].ask(prompt);
      if (result) {
        quota.count += 1;
        saveQuota(engineKey, quota);
        const tokenInfo = result.tokens ? `, ${result.tokens} tokens` : '';
        log(`motor ${engineKey} concluiu o ciclo em ${result.steps} chamada(s) de ferramenta${tokenInfo} (cota do dia: ${quota.count}/${cap})`);
        if (mode === 'estudo') {
          const summary = estudo.applyResult(studyState, roundInfo, result.text, roundStartMs);
          estudo.saveState(studyState);
          log(`estudo estruturado: ${summary}`);
        }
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
