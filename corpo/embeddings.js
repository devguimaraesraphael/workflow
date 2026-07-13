'use strict';

// Índice vetorial leve pra triagem de duplicata semântica, rodando 100% local
// via Ollama (`nomic-embed-text`, 768 dimensões) — sem custo de API paga.
//
// Contexto (2026-07-12): a checagem de duplicata que já existe em `tools.js`
// (`checkDuplicateInExploracao`) pergunta pro próprio LLM de chat "isso é a
// mesma ideia?", só dentro de `Diário/Exploração autônoma/`. O Raphael pediu
// uma segunda camada, por similaridade vetorial, testada por uma semana com
// métricas registradas, antes de decidir se substitui ou complementa aquela.
//
// Desenho: não é um banco vetorial de verdade (Chroma/Qdrant) — pro tamanho
// do vault (algumas centenas de notas), um índice em JSON com busca por força
// bruta (cosine similarity) é instantâneo e não traz mais uma dependência pra
// manter. Se o vault crescer ordens de grandeza, revisitar essa escolha.
//
// 2026-07-13: promovido de diagnóstico pra critério de bloqueio real (ver
// `checkSemanticDuplicate` em `tools.js`). Ficou uma semana só registrando em
// `embeddings-metrics.jsonl` (2026-07-12 a 2026-07-13) e sinalizou 16/16
// escritas reais como duplicata provável (score 0.76-0.96) — o bloqueio
// anterior (LLM comparando 150 chars) nunca pegou nenhuma delas. `findNearest`
// em si continua sendo só o cálculo de similaridade; a decisão de bloquear ou
// não mora em `tools.js`, não aqui.

const fs = require('fs');
const path = require('path');

const EMBED_URL = 'http://127.0.0.1:11434/api/embeddings';
const EMBED_MODEL = 'nomic-embed-text';
const EMBED_TIMEOUT_MS = 15000;
const MAX_EMBED_CHARS = 4000; // nomic-embed-text aguenta ~2048 tokens; sobra de margem

const INDEX_PATH = path.join(__dirname, 'vector-index.json');
const METRICS_PATH = path.join(__dirname, 'embeddings-metrics.jsonl');

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

// falha aberta: qualquer problema (Ollama fora do ar, modelo não baixado,
// timeout) retorna null — nunca lança, nunca bloqueia quem chamou.
async function getEmbedding(text) {
  const prompt = (text || '').slice(0, MAX_EMBED_CHARS);
  if (!prompt.trim()) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EMBED_TIMEOUT_MS);
    const resp = await withTimeout(
      fetch(EMBED_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: EMBED_MODEL, prompt }),
        signal: controller.signal,
      }),
      EMBED_TIMEOUT_MS
    );
    clearTimeout(timer);
    if (!resp || !resp.ok) return null;
    const data = await resp.json();
    return Array.isArray(data.embedding) ? data.embedding : null;
  } catch (err) {
    return null;
  }
}

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function loadIndex() {
  try {
    return JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
  } catch (err) {
    return {};
  }
}

function saveIndex(index) {
  try {
    fs.writeFileSync(INDEX_PATH, JSON.stringify(index));
  } catch (err) {
    // índice é cache reconstruível — falha ao salvar não é fatal
  }
}

function stripProvenance(content) {
  return (content || '').replace(/^\*Escrito autonomamente.*?\*\n\n/, '');
}

// Atualiza (incrementalmente, por mtime) o índice vetorial de todos os .md
// diretos de um diretório. Retorna o índice completo já atualizado.
async function updateIndexForDir(dirAbsPath) {
  const index = loadIndex();
  let files;
  try {
    files = fs.readdirSync(dirAbsPath).filter((f) => f.toLowerCase().endsWith('.md'));
  } catch (err) {
    return index; // diretório ainda não existe: nada a indexar
  }

  for (const f of files) {
    const full = path.join(dirAbsPath, f);
    let mtimeMs;
    try {
      mtimeMs = fs.statSync(full).mtimeMs;
    } catch (err) {
      continue;
    }
    const existing = index[full];
    if (existing && existing.mtimeMs === mtimeMs) continue; // sem mudança, pula

    let content;
    try {
      content = stripProvenance(fs.readFileSync(full, 'utf8'));
    } catch (err) {
      continue;
    }
    const embedding = await getEmbedding(content);
    if (!embedding) continue; // Ollama indisponível: deixa pra próxima chamada tentar de novo
    index[full] = { mtimeMs, embedding };
    saveIndex(index); // salva a cada arquivo — processo pode ser interrompido a qualquer momento
  }

  return index;
}

// Compara `content` contra as notas já indexadas de `dirAbsPath` (excluindo
// `excludeAbsPath`, útil quando o arquivo já existe e está sendo
// sobrescrito). Retorna a lista ordenada por similaridade (maior primeiro),
// ou [] se o Ollama não respondeu.
async function findNearest(content, dirAbsPath, excludeAbsPath, topK = 3) {
  const index = await updateIndexForDir(dirAbsPath);
  const queryEmbedding = await getEmbedding(stripProvenance(content));
  if (!queryEmbedding) return [];

  const scored = Object.entries(index)
    .filter(([file]) => file !== excludeAbsPath)
    .map(([file, entry]) => ({ file, score: cosineSimilarity(queryEmbedding, entry.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored;
}

function logMetric(entry) {
  try {
    fs.appendFileSync(METRICS_PATH, JSON.stringify({ timestamp: new Date().toISOString(), ...entry }) + '\n');
  } catch (err) {
    // log é diagnóstico, não crítico
  }
}

module.exports = { getEmbedding, cosineSimilarity, findNearest, updateIndexForDir, logMetric, INDEX_PATH, METRICS_PATH };
