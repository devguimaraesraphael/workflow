#!/usr/bin/env node
// Hook de SessionStart: ao abrir qualquer sessão neste repositório, dispara em
// background um `claude -p` headless que roda a skill consolidar-memoria-brian
// sobre Brian/Diário/Conversas/raw/ — processa a camada bruta (decide o que
// vira nota permanente, linka, poda) sem esperar uma sessão longa terminar ou
// alguém lembrar de rodar a skill manualmente. Ver
// .claude/skills/consolidar-memoria-brian/SKILL.md.
//
// Só roda se houver backlog real (evita custo/ruído a cada sessão trivial) e
// nunca bloqueia o hook (sempre sai 0) — consolidação é best-effort, não
// requisito de sessão. `--permission-mode bypassPermissions` é necessário
// porque isto roda headless, sem ninguém pra aprovar Write/Edit; aceitável
// aqui porque CLAUDE.md já autoriza escrita livre em Brian/ e a skill só poda
// Conversas/raw/ (histórico git preserva tudo).
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const REPO_DIR = path.resolve(__dirname, '..');
const RAW_DIR = path.join(REPO_DIR, 'Brian', 'Diário', 'Conversas', 'raw');
const LOCK_PATH = path.join(__dirname, '.consolidar-memoria.lock');
const LOG_PATH = path.join(__dirname, 'consolidar-memoria.log');
const LOCK_STALE_MS = 30 * 60 * 1000; // consolidação pode demorar; folga generosa antes de considerar travado
const MIN_ENTRIES = 3; // backlog trivial (1-2 entradas) espera acumular mais, não vale disparar Claude a cada sessão
const CLAUDE_TIMEOUT_MS = 20 * 60 * 1000;
const IGNORED_FILES = new Set(['00 - Leia isto primeiro.md']);

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(LOG_PATH, line);
  } catch {
    // falha de log não deve impedir o hook
  }
}

function countRawEntries() {
  let files;
  try {
    files = fs.readdirSync(RAW_DIR);
  } catch {
    return 0;
  }
  return files.filter((f) => f.endsWith('.md') && !IGNORED_FILES.has(f)).length;
}

function acquireLock() {
  try {
    if (fs.existsSync(LOCK_PATH)) {
      const age = Date.now() - fs.statSync(LOCK_PATH).mtimeMs;
      if (age < LOCK_STALE_MS) return false;
      log('lock antigo encontrado (execução anterior travou?), prosseguindo mesmo assim');
    }
    fs.writeFileSync(LOCK_PATH, String(process.pid));
    return true;
  } catch {
    return true; // falha de lock não deve impedir a consolidação
  }
}

function releaseLock() {
  try {
    fs.unlinkSync(LOCK_PATH);
  } catch {
    // nada a fazer
  }
}

const PROMPT =
  'Invoque a skill consolidar-memoria-brian e execute o processo completo dela agora, ' +
  'sem pedir confirmação (esta é uma execução headless, disparada automaticamente pelo ' +
  'início de uma sessão, ninguém está olhando pra aprovar passo a passo). Siga a skill à ' +
  'risca, inclusive o que ela diz para NÃO fazer. Ao final, responda em 1-2 frases curtas ' +
  'o que foi consolidado/podado, ou "nada a consolidar" se o backlog não gerou nada.';

function runConsolidacao() {
  return new Promise((resolve) => {
    execFile(
      'claude',
      ['-p', PROMPT, '--output-format', 'json', '--permission-mode', 'bypassPermissions'],
      { cwd: REPO_DIR, timeout: CLAUDE_TIMEOUT_MS, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          log(`falhou: ${stderr?.slice(0, 2000) || error.message}`);
          resolve();
          return;
        }
        try {
          const parsed = JSON.parse(stdout);
          log(`concluído: ${(parsed.result || '').slice(0, 500)}`);
        } catch {
          log(`concluído (saída não-JSON): ${stdout.slice(0, 500)}`);
        }
        resolve();
      }
    );
  });
}

async function main() {
  const entryCount = countRawEntries();
  if (entryCount < MIN_ENTRIES) {
    process.exit(0); // backlog trivial, nem vale acordar o Claude
  }
  if (!acquireLock()) {
    log('outra consolidação já em andamento (lock recente), pulando esta sessão');
    process.exit(0);
  }
  try {
    log(`iniciando consolidação (${entryCount} entrada(s) em raw/)`);
    await runConsolidacao();
  } finally {
    releaseLock();
  }
  process.exit(0);
}

main();
