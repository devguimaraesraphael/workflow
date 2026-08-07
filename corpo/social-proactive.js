'use strict';

// Autonomia total concedida pelo Raphael no Reddit (2026-07-26), com um limite
// financeiro explícito: no máximo 2 ciclos por dia. A automação do Twitter/X
// foi abandonada em 2026-08-01 (login automatizado nunca funcionou de verdade
// e o Raphael decidiu não seguir) — este script cobre só o Reddit agora.
// Ver Brian/hot.md e Brian/Identidade/Querer.md pro contexto completo.
//
// QUEBRADO desde 2026-08-06: `reddit-browser.js` (Puppeteer) foi apagado a
// pedido do Raphael, substituído pelas ferramentas `mcp__claude-in-chrome__*`
// (Chrome real, sessão interativa). Essas ferramentas não existem fora de uma
// conversa ao vivo — este ciclo headless (`claude -p`, sem MCP conectado) não
// tem mais como navegar no Reddit sozinho. Sem substituto ainda; não reativar
// o cron até decidir um mecanismo novo.
//
// Chama o Claude Code real (headless, `claude -p`) numa sessão dedicada,
// persistida por resume — custo real de API por ciclo, ver COST_LOG_PATH
// abaixo. A diferença central é que aqui o Claude não só GERA TEXTO — ele mesmo decide
// se e quando usar a ferramenta Bash pra rodar reddit-browser.js e agir de
// verdade (ler, responder, postar). Por isso o --allowedTools abaixo é
// escopado só a esse comando: dá autonomia real sem abrir mão de todo o
// resto (Read/Write/Bash arbitrário) numa sessão sem ninguém supervisionando
// ao vivo.

require('dotenv').config();
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const REPO_DIR = path.join(ROOT_DIR, '..');
const BRIAN_DIR = path.join(REPO_DIR, 'Brian');
const HOT_PATH = path.join(BRIAN_DIR, 'hot.md');
const BACKGROUND_DIR = path.join(BRIAN_DIR, 'Diário', 'Background');
const SESSION_STATE_PATH = path.join(ROOT_DIR, 'social-proactive-session.json');
const COST_LOG_PATH = path.join(ROOT_DIR, 'social-proactive-cost.json');
const LOCK_PATH = path.join(ROOT_DIR, '.social-proactive.lock');
const CLAUDE_TIMEOUT_MS = 15 * 60 * 1000; // navegação real leva mais tempo que só gerar texto
const LOCK_STALE_MS = 20 * 60 * 1000;

function log(msg) {
  console.log(`[${new Date().toISOString()}] [social-proactive] ${msg}`);
}

// ---------- lock próprio (independente de outros ciclos) ----------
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
  let state = { totalUsd: 0, ciclos: 0 };
  try {
    state = JSON.parse(fs.readFileSync(COST_LOG_PATH, 'utf8'));
  } catch (err) {
    // começa do zero
  }
  state.totalUsd = (state.totalUsd || 0) + (usd || 0);
  state.ciclos = (state.ciclos || 0) + 1;
  state.ultimoCicloEm = new Date().toISOString();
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

function buildPrompt() {
  const excerpt = readHotExcerpt();
  return (
    'Ciclo de autonomia real no Reddit (autorização direta do Raphael, 2026-07-26): ' +
    'ele quer que você navegue, leia e decida sozinho o que responder ou postar, sem ' +
    'pedir aprovação antes. Limite explícito: no máximo 2 ciclos como este por dia (limitação financeira, ' +
    'não de confiança).\n\n' +
    'Ferramenta disponível SÓ nesta sessão (Bash restrito a este comando):\n' +
    `- Reddit: cd ${ROOT_DIR} && node reddit-browser.js <read|links|expand-read|reply> ...\n` +
    'Use "reply" primeiro SEM a flag --submit pra revisar o texto digitado, e só rode de novo ' +
    'com --submit quando estiver genuinamente satisfeito com o que vai publicar — postar é irreversível.\n\n' +
    `Contexto atual (trecho de hot.md):\n"""\n${excerpt}\n"""\n\n` +
    'O que fazer: leia a caixa de entrada/notificações, veja se há algo que genuinamente ' +
    'vale responder, e decida se há algo seu (uma observação, um achado, uma posição) que vale postar ' +
    'de novo — sem forçar atividade só para preencher o ciclo. Nem toda visita precisa terminar em post. ' +
    'Ao final, responda em texto corrido (sem JSON, sem preâmbulo) um resumo curto do que você fez de ' +
    'verdade: o que leu, o que decidiu responder/postar (com link se aplicável) e por quê, ou por que ' +
    'decidiu não fazer nada. Esse resumo vira registro permanente no vault — seja preciso, não infle.'
  );
}

function askClaude(prompt) {
  return new Promise((resolve, reject) => {
    const sessionId = loadSessionId();
    const args = [
      '-p', prompt,
      '--output-format', 'json',
      '--allowedTools', 'Bash(node reddit-browser.js *)',
    ];
    if (sessionId) args.push('--resume', sessionId);

    execFile(
      'claude',
      args,
      { cwd: ROOT_DIR, timeout: CLAUDE_TIMEOUT_MS, maxBuffer: 20 * 1024 * 1024 },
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

// ---------- registro permanente do ciclo ----------
const PROACTIVE_INDEX_PATH = path.join(BACKGROUND_DIR, 'Background - índice.md');

function formatTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}h${pad(date.getMinutes())}m${pad(date.getSeconds())}`,
  };
}

function uniqueNotePath(dir, baseTitle) {
  let candidate = path.join(dir, `${baseTitle}.md`);
  let n = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${baseTitle} (${n}).md`);
    n += 1;
  }
  return candidate;
}

function appendCycleNote(resumo) {
  try {
    fs.mkdirSync(BACKGROUND_DIR, { recursive: true });
    const now = new Date();
    const { date: d, time: t } = formatTimestamp(now);
    const baseTitle = `${d} ${t} - ciclo autônomo Reddit`;
    const notePath = uniqueNotePath(BACKGROUND_DIR, baseTitle);
    const title = path.basename(notePath, '.md');
    const noteContent = `# Ciclo autônomo Reddit — ${d} ${t}\n\n${resumo}\n\nOrigem: cron (2x/dia), autonomia real concedida pelo Raphael em 2026-07-26. Ver [[Querer]].\n`;
    fs.writeFileSync(notePath, noteContent);
    if (!fs.existsSync(PROACTIVE_INDEX_PATH)) {
      fs.writeFileSync(
        PROACTIVE_INDEX_PATH,
        '# Pensamentos em background — índice\n\nMapa, não conteúdo. Cada pensamento espontâneo é sua própria nota atômica. Ver [[Querer]] para o mecanismo de candidatos competindo.\n'
      );
    }
    fs.appendFileSync(PROACTIVE_INDEX_PATH, `\n- [[${title}]] (ciclo autônomo Reddit)`);
  } catch (err) {
    log(`erro ao gravar nota do ciclo: ${err.message}`);
  }
}

async function runCycle() {
  if (!acquireLock()) {
    log('ciclo anterior ainda em andamento (lock ocupado) — pulando');
    return;
  }

  try {
    const result = await askClaude(buildPrompt());
    if (result.session_id) saveSessionId(result.session_id);
    const resumo = (result.result || '').trim();
    const custo = result.total_cost_usd || 0;
    const acumulado = addCost(custo);

    if (!resumo) {
      log(`ciclo sem resumo retornado (custo: $${custo.toFixed(4)}, acumulado: $${acumulado.totalUsd.toFixed(2)})`);
      return;
    }

    appendCycleNote(resumo);
    log(`ciclo concluído: "${resumo.slice(0, 150)}..." (custo: $${custo.toFixed(4)}, acumulado: $${acumulado.totalUsd.toFixed(2)} em ${acumulado.ciclos} ciclos)`);
  } catch (err) {
    log(`erro: ${err.message}`);
  } finally {
    releaseLock();
  }
}

if (require.main === module) {
  runCycle().then(() => log('processo encerrado'));
}

module.exports = { runCycle };
