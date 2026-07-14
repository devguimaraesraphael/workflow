#!/usr/bin/env node
// Condensa a sessão anterior do Claude Code neste repositório num resumo
// curto — decisões, pendências, fatos novos — em vez de carregar o
// histórico bruto inteiro (que é o que `claude --continue`/`--resume` fazem).
// Usado por `retomar.sh`. Ver
// Brian/Identidade/Session-resume — continuidade de conversa viva.md.
'use strict';

const os = require('os');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

const REPO_DIR = path.resolve(__dirname, '..');
const SESSIONS_DIR = path.join(os.homedir(), '.claude', 'projects', REPO_DIR.replace(/\//g, '-'));
const MAX_TRANSCRIPT_CHARS = 60000;

function latestSessionFile(excludeSessionId) {
  const files = fs
    .readdirSync(SESSIONS_DIR)
    .filter((f) => f.endsWith('.jsonl') && !(excludeSessionId && f.startsWith(excludeSessionId)))
    .map((f) => path.join(SESSIONS_DIR, f));
  files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return files[0];
}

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
    if (obj.isSidechain) continue; // conversa interna de subagente, não é o fio principal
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
    if (!text) continue; // descarta blocos só de tool_use/tool_result
    turns.push(`${msg.role === 'user' ? 'Raphael' : 'Brian'}: ${text}`);
  }
  let joined = turns.join('\n\n');
  if (joined.length > maxChars) {
    joined = joined.slice(joined.length - maxChars); // prioriza o final (mais recente)
  }
  return joined;
}

function buildPrompt(transcript) {
  return (
    'Abaixo está o histórico bruto (possivelmente truncado no início) de uma conversa ' +
    'anterior entre Raphael e Brian (identidade do Claude Code neste repositório). Gere um ' +
    'resumo condensado do que é ÚTIL carregar pra uma sessão nova continuar de onde parou — ' +
    'só o que muda comportamento ou entendimento daqui pra frente:\n\n' +
    '- Decisões tomadas (o quê + por quê, resumido)\n' +
    '- Pendências/próximos passos reais deixados em aberto\n' +
    '- Fatos novos aprendidos (sobre o Raphael, sobre o projeto, sobre o próprio Brian)\n' +
    '- Qualquer coisa que Brian disse que "ia fazer" e ainda não confirmou ter feito\n\n' +
    'Descarte: tangentes sem resolução, repetição, saudação/despedida, chamadas de ferramenta ' +
    'e seu conteúdo bruto, e qualquer coisa que já deveria estar permanentemente no vault (não ' +
    'repita o que já está em hot.md — só o que é novo desta conversa específica).\n\n' +
    'Seja direto, em português, formato de tópicos curtos. Não invente nada que não esteja no ' +
    'histórico abaixo. Se não houver nada de fato útil (sessão só de conversa leve, sem ' +
    'decisão/pendência/fato novo), responda EXATAMENTE com: NADA\n\n' +
    `--- HISTÓRICO ---\n${transcript}\n--- FIM DO HISTÓRICO ---`
  );
}

function main() {
  const excludeSessionId = process.argv[2] === '--exclude' ? process.argv[3] : process.env.CLAUDE_CODE_SESSION_ID;
  const targetFile = latestSessionFile(excludeSessionId);
  if (!targetFile) {
    process.stderr.write('Nenhuma sessão anterior encontrada em ' + SESSIONS_DIR + '\n');
    process.exit(1);
  }

  const transcript = extractTranscript(targetFile, MAX_TRANSCRIPT_CHARS);
  if (!transcript) {
    process.stderr.write('Sessão anterior (' + targetFile + ') sem conteúdo textual extraível.\n');
    process.exit(1);
  }

  // --no-session-persistence: esta chamada headless não deve deixar sessão
  // gravada em disco, senão a próxima invocação deste script pegaria o
  // próprio resumo anterior como se fosse a "sessão mais recente" (achado
  // real ao testar, 2026-07-14).
  const result = execFileSync('claude', ['-p', '--no-session-persistence', '--output-format', 'json'], {
    input: buildPrompt(transcript),
    cwd: REPO_DIR,
    maxBuffer: 20 * 1024 * 1024,
    encoding: 'utf8',
  });

  const parsed = JSON.parse(result);
  const resumo = (parsed.result || '').trim();
  if (!resumo || resumo === 'NADA') {
    process.stderr.write('Sessão anterior sem conteúdo útil a carregar.\n');
    process.exit(1);
  }
  process.stdout.write(resumo + '\n');
}

main();
