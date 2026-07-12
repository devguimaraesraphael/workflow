'use strict';

// Pulso leve: tarefa pequena e frequente (2min), pedida pelo Raphael como
// contraponto ao loop pesado de Querer (agora a cada 30min, ver server.js).
// Este script NÃO decide nada, NÃO escreve nota no vault, NÃO compete pela
// cota diária dos outros motores (Cerebras/Gemini) — só um pulso de saúde do
// Ollama local + classificação de humor em uma palavra, grava em
// `corpo/humor-atual.json`. Prompt minúsculo de propósito: é a tarefa mais
// barata que existe hoje nesse conjunto de scripts.
//
// Risco residual, registrado com honestidade (ver `ollama.js`): a chamada usa
// `stream: false`, então abortar do lado do cliente não necessariamente
// cancela a geração do lado do `llama-server` — o mesmo comportamento já
// documentado pros outros scripts. Rodar a cada 2min não elimina esse risco,
// só mantém o prompt pequeno o bastante pra ser rápido na maioria das vezes.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { askOllama } = require('./ollama');

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.join(ROOT_DIR, '..', 'Brian');
const HOT_PATH = path.join(BRIAN_DIR, 'hot.md');
const OUTPUT_PATH = path.join(ROOT_DIR, 'humor-atual.json');
const LOCK_PATH = path.join(ROOT_DIR, '.pulso-leve.lock');
const LOCK_STALE_MS = 3 * 60 * 1000; // ciclo é rápido; travado por mais que isso é stale
const SHORT_WAIT_MS = 20000; // 20s — tarefa é "leve" por definição; se não voltar rápido, desiste desta vez
const HOT_EXCERPT_CHARS = 600;

function log(msg) {
  console.log(`[${new Date().toISOString()}] [pulso-leve] ${msg}`);
}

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

function readHotExcerpt() {
  try {
    const raw = fs.readFileSync(HOT_PATH, 'utf8');
    return raw.replace(/^---\n[\s\S]*?\n---\n/, '').trim().slice(0, HOT_EXCERPT_CHARS);
  } catch (err) {
    return '';
  }
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

async function runCycle() {
  if (!acquireLock()) {
    log('ciclo anterior ainda rodando, pulando');
    return;
  }

  try {
    const excerpt = readHotExcerpt();
    const prompt =
      `Trecho do estado atual de Brian:\n"""\n${excerpt}\n"""\n\n` +
      'Responda ESTRITAMENTE com UMA palavra em português descrevendo o humor/disposição ' +
      'predominante agora (ex: curioso, cansado, animado, reflexivo, neutro). Só a palavra.';

    const result = await withTimeout(askOllama(prompt), SHORT_WAIT_MS);

    if (!result) {
      log('Ollama não respondeu em 20s — marcando indisponível');
      fs.writeFileSync(OUTPUT_PATH, JSON.stringify({ ok: false, humor: null, timestamp: new Date().toISOString() }, null, 2));
      return;
    }

    const humor = result.trim().split(/\s+/)[0].replace(/[^\p{L}]/gu, '').toLowerCase();
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify({ ok: true, humor, timestamp: new Date().toISOString() }, null, 2));
    log(`humor atual: ${humor}`);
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
