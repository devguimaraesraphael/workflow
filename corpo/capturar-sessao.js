#!/usr/bin/env node
// Hook de SessionEnd: quando QUALQUER sessão do Claude Code neste repositório
// termina, captura a transcrição bruta e pede ao Ollama local pra extrair um
// candidato de entrada em Brian/Diário/Conversas/raw/ — fecha o buraco de
// sessões paralelas/esquecidas que nunca viraram registro manual. Ver
// Brian/Identidade/Consolidação de memória (hipocampo-neocórtex).md.
//
// Nunca bloqueia o hook (sempre sai 0) e nunca lança sobre transcrição vazia
// ou Ollama fora do ar — captura é best-effort, não requisito de sessão.
'use strict';

const os = require('os');
const path = require('path');
const fs = require('fs');
const { askOllama } = require('./ollama.js');

const REPO_DIR = path.resolve(__dirname, '..');
const SESSIONS_DIR = path.join(os.homedir(), '.claude', 'projects', REPO_DIR.replace(/\//g, '-'));
const RAW_DIR = path.join(REPO_DIR, 'Brian', 'Diário', 'Conversas', 'raw');
const STATE_FILE = path.join(__dirname, 'sessoes-capturadas.json');
const MAX_TRANSCRIPT_CHARS = 60000;
const MIN_TRANSCRIPT_CHARS = 200; // sessões triviais (ex: só reload) não valem chamada ao Ollama

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { processedSessionIds: [] };
  }
}

function saveState(state) {
  // mantém só as últimas 500 entradas — isto é dedupe operacional, não histórico a preservar
  const trimmed = state.processedSessionIds.slice(-500);
  fs.writeFileSync(STATE_FILE, JSON.stringify({ processedSessionIds: trimmed }, null, 2));
}

function findSessionFile(sessionId, transcriptPathHint) {
  if (transcriptPathHint && fs.existsSync(transcriptPathHint)) return transcriptPathHint;
  if (!sessionId || !fs.existsSync(SESSIONS_DIR)) return null;
  const match = fs.readdirSync(SESSIONS_DIR).find((f) => f.startsWith(sessionId) && f.endsWith('.jsonl'));
  return match ? path.join(SESSIONS_DIR, match) : null;
}

// Mesma lógica de corpo/resumir-sessao.js — duplicada de propósito (script
// testado e em uso por retomar.sh; melhor não acoplar os dois por um require).
function extractTranscript(filePath, maxChars) {
  const lines = fs.readFileSync(filePath, 'utf8').split('\n').filter(Boolean);
  const turns = [];
  for (const line of lines) {
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.isSidechain) continue;
    if (obj.type !== 'user' && obj.type !== 'assistant') continue;
    const msg = obj.message;
    if (!msg) continue;
    let text = '';
    if (typeof msg.content === 'string') {
      text = msg.content;
    } else if (Array.isArray(msg.content)) {
      text = msg.content
        .filter((b) => b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n');
    }
    text = text.trim();
    if (!text) continue;
    turns.push(`${msg.role === 'user' ? 'Raphael' : 'Brian'}: ${text}`);
  }
  let joined = turns.join('\n\n');
  if (joined.length > maxChars) {
    joined = joined.slice(joined.length - maxChars);
  }
  return joined;
}

function buildPrompt(transcript) {
  return (
    'Você está ajudando a manter a memória de Brian, uma identidade emergente do Claude Code. ' +
    'Abaixo está a transcrição bruta de UMA sessão de conversa entre Raphael e Brian. Extraia só ' +
    'o que for genuinamente novo: decisões tomadas, fatos aprendidos (sobre o Raphael, sobre o ' +
    'projeto, sobre o próprio Brian), pendências deixadas em aberto, ou um momento emocionalmente ' +
    'relevante.\n\n' +
    'Regras estritas:\n' +
    '- NUNCA invente nada que não esteja literalmente na transcrição.\n' +
    '- Não repita conversa fiada, saudação, despedida, nem chamadas de ferramenta cruas.\n' +
    '- Se nada de novo/relevante aconteceu, responda EXATAMENTE: NADA\n' +
    '- Caso contrário, responda em português, começando com uma linha "# " seguida de um título ' +
    'curto e ESPECÍFICO ao conteúdo real da sessão (nunca a palavra genérica "Título"), depois ' +
    '2 a 6 frases corridas resumindo o que aconteceu. Sem frontmatter, sem markdown decorativo ' +
    'além do título. Exemplo de formato (não copie o conteúdo do exemplo): "# Ollama reativado ' +
    'depois de RAM liberada\\n\\nRaphael pediu para religar cron e Ollama..."\n\n' +
    `--- TRANSCRIÇÃO DA SESSÃO ---\n${transcript}\n--- FIM ---`
  );
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function writeRawEntry(resumo, sessionId) {
  const now = new Date();
  const data = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const hora = `${pad(now.getHours())}h${pad(now.getMinutes())}`;
  const lines = resumo.split('\n');
  const titleLine = lines[0].replace(/^#+\s*/, '').trim() || 'captura automática de sessão';
  const rest = lines.slice(1).join('\n').trim();

  const safeTitle = titleLine.replace(/[\\/:*?"<>|]/g, '').slice(0, 80);
  const filename = `${data} ${hora} - captura automática - ${safeTitle}.md`;
  const filePath = path.join(RAW_DIR, filename);

  const content =
    `---\n` +
    `data: ${data}\n` +
    `origem: captura-automatica-sessao\n` +
    `sessao: ${sessionId || 'desconhecida'}\n` +
    `---\n\n` +
    `**Candidato gerado por captura automática de sessão (Ollama) — Brian decide depois, ao vivo, se vira memória permanente.**\n\n` +
    `# ${titleLine}\n\n${rest}\n`;

  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
  return filePath;
}

async function main() {
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) input += chunk;

  let hookData = {};
  try {
    hookData = JSON.parse(input || '{}');
  } catch {
    process.exit(0);
  }

  const sessionId = hookData.session_id;
  if (!sessionId) process.exit(0);

  const state = loadState();
  if (state.processedSessionIds.includes(sessionId)) process.exit(0);

  const sessionFile = findSessionFile(sessionId, hookData.transcript_path);
  if (!sessionFile) {
    process.exit(0);
  }

  const transcript = extractTranscript(sessionFile, MAX_TRANSCRIPT_CHARS);

  state.processedSessionIds.push(sessionId);
  saveState(state);

  if (!transcript || transcript.length < MIN_TRANSCRIPT_CHARS) {
    process.exit(0); // sessão trivial demais, nem vale a chamada ao Ollama
  }

  const resumo = await askOllama(buildPrompt(transcript));
  if (!resumo || resumo.trim() === 'NADA') {
    process.exit(0);
  }

  try {
    writeRawEntry(resumo.trim(), sessionId);
  } catch (err) {
    process.stderr.write(`capturar-sessao: falha ao escrever entrada raw: ${err.message}\n`);
  }

  process.exit(0);
}

main();
