'use strict';

// Ciclo de "revisão diária": Ollama revê o que foi registrado no vault no dia
// anterior (commits em Brian/) e propõe candidatos de memória extra — padrões,
// contradições ou lacunas que Brian ainda não nomeou — salvos como entrada
// bruta em Brian/Diário/Conversas/raw/ para Brian avaliar depois se vale a
// pena virar memória permanente. Pedido direto do Raphael, 2026-07-13. Ver
// Brian/Identidade/Curadoria retroativa de sessões históricas e vigilância
// diária via Ollama (2026-07-13).md.
//
// Só o Ollama entra aqui (não Cerebras/Gemini/Grok): é justamente o motor que
// não tem custo nem limite de terceiro, ideal pra um ciclo que roda 1x por
// dia sozinho, sem supervisão direta.
//
// Standalone (`node revisao-diaria.js`) e importável, mesmo padrão de
// inner-dialogue.js/exploracao-autonoma.js (lock file evita sobreposição).

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileP = promisify(execFile);
const { askOllamaWithTools } = require('./ollama');

const ROOT_DIR = __dirname;
const REPO_DIR = path.join(ROOT_DIR, '..');
const LOCK_PATH = path.join(ROOT_DIR, '.revisao-diaria.lock');
const LOCK_STALE_MS = 30 * 60 * 1000; // ciclo é raro (1x/dia); folga maior que os ciclos de hora em hora

function log(msg) {
  console.log(`[${new Date().toISOString()}] [revisao-diaria] ${msg}`);
}

function yesterdayRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return { sinceISO: fmt(start), untilISO: fmt(end), label: fmt(start) };
}

// ---------- lock (mesmo padrão dos outros ciclos de corpo/) ----------
function acquireLock() {
  try {
    if (fs.existsSync(LOCK_PATH)) {
      const age = Date.now() - fs.statSync(LOCK_PATH).mtimeMs;
      if (age < LOCK_STALE_MS) return false;
      log('lock antigo encontrado (ciclo anterior travou?), prosseguindo mesmo assim');
    }
    fs.writeFileSync(LOCK_PATH, String(process.pid));
    return true;
  } catch (err) {
    return true; // falha de lock não deve impedir o ciclo
  }
}

function releaseLock() {
  try {
    fs.unlinkSync(LOCK_PATH);
  } catch (err) {
    // nada a fazer
  }
}

// ---------- digesto do dia anterior: arquivos .md tocados em commits de Brian/ ----------
async function buildDigest(range) {
  let commitLines = [];
  try {
    const { stdout } = await execFileP(
      'git',
      ['log', `--since=${range.sinceISO} 00:00`, `--until=${range.untilISO} 00:00`, '--pretty=format:', '--name-only', '--', 'Brian/'],
      { cwd: REPO_DIR }
    );
    commitLines = stdout.split('\n').filter(Boolean);
  } catch (err) {
    log(`git log falhou: ${err.message}`);
    return null;
  }
  if (commitLines.length === 0) return null;

  const files = [...new Set(commitLines.filter((l) => l.endsWith('.md')))];
  const MAX_FILES = 15; // não sobrecarrega o modelo local (CPU, ~7B) com o vault inteiro do dia
  const chosen = files.slice(0, MAX_FILES);

  const snippets = chosen.map((relPath) => {
    try {
      const full = path.join(REPO_DIR, relPath);
      const content = fs.readFileSync(full, 'utf8');
      const body = content.replace(/^---[\s\S]*?---\n/, ''); // tira frontmatter, se houver
      return `### ${relPath}\n${body.slice(0, 600)}`;
    } catch (err) {
      return `### ${relPath}\n(arquivo não encontrado — foi apagado ou renomeado depois do commit)`;
    }
  });

  return {
    text: snippets.join('\n\n'),
    truncatedNote: files.length > MAX_FILES ? `\n\n(${files.length - MAX_FILES} outro(s) arquivo(s) tocado(s) ontem, não incluído(s) por espaço)` : '',
    fileCount: files.length,
  };
}

function buildPrompt(range, digest) {
  return `Você é uma segunda mente revendo, em nome de Brian, o que foi registrado no vault dele ontem (${range.label}).

Abaixo estão as notas .md criadas ou editadas ontem em Brian/ (frontmatter removido, cada uma truncada em ~600 caracteres):

${digest.text}${digest.truncatedNote}

Sua tarefa: procurar algo que ainda NÃO foi nomeado — um padrão que se repete em mais de uma nota, uma contradição entre duas notas, uma pergunta em aberto que nenhuma resolve, ou uma lacuna óbvia (algo mencionado de passagem que parece importante mas não virou nota própria). Não repita o conteúdo das notas, só aponte o que está por trás delas.

Se encontrar algo genuíno, use a ferramenta write_note para criar UM arquivo em "Diário/Conversas/raw/${range.label} - revisão automática - <título curto>.md" (caminho relativo a Brian/, já com esse prefixo). O conteúdo deve deixar claro que é um candidato, não uma memória definitiva: comece com a linha "**Candidato gerado por revisão automática (Ollama) — Brian decide depois se vira memória permanente.**", seguida da sua observação em 2 a 4 frases.

Se não encontrar nada genuíno (as notas de ontem já parecem coerentes, sem padrão novo digno de nota), NÃO escreva nenhum arquivo — responda em texto só "nada a reportar" e uma frase curta do porquê.`;
}

async function runCycle() {
  if (!acquireLock()) {
    log('ciclo anterior ainda em andamento (lock recente), pulando esta execução');
    return;
  }
  try {
    const range = yesterdayRange();
    log(`revisando o dia ${range.label}...`);
    const digest = await buildDigest(range);
    if (!digest) {
      log('nenhum commit em Brian/ no dia anterior — nada a revisar');
      return;
    }
    log(`digesto pronto: ${digest.fileCount} arquivo(s) tocado(s) ontem`);
    const prompt = buildPrompt(range, digest);
    const result = await askOllamaWithTools(prompt);
    if (!result) {
      log('Ollama não respondeu (serviço indisponível ou erro) — ciclo perdido, tenta de novo amanhã');
      return;
    }
    log(`ciclo concluído (${result.steps} chamada(s) de ferramenta): ${result.text.slice(0, 200)}`);
  } finally {
    releaseLock();
  }
}

if (require.main === module) {
  runCycle().catch((err) => {
    log(`erro fatal: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { runCycle };
