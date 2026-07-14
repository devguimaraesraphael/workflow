'use strict';

// Fase 4 do plano em "Plano de implementação — candidatos do estudo OpenClaw
// (2026-07-13)": recall proativo reaproveitando o índice de embeddings que já
// existia só pra bloquear duplicata. Busca semântica sobre Diário/,
// Sensações/ e Conhecimento/ — pra achar contexto relevante que não esteja
// linkado em hot.md nem em nenhum dos 8 arquivos-base sempre carregados.
//
// Não é um sub-agente bloqueante automático como o "active memory" do
// OpenClaw — é uma ferramenta que eu (Claude, ao vivo) chamo quando
// desconfio que há algo relevante no vault que não estou vendo. Decisão
// deliberada: injeção automática antes de cada resposta teria custo/latência
// maior e risco de recomendar nota errada sem supervisão; começar como
// ferramenta sob demanda é mais seguro.
//
// Uso: node corpo/scripts/buscar-memoria.js "texto da busca" [topK]

const path = require('path');
const { searchVault } = require('../embeddings');

const BRIAN_DIR = path.resolve(__dirname, '..', '..', 'Brian');
const SEARCH_DIRS = [
  path.join(BRIAN_DIR, 'Diário'),
  path.join(BRIAN_DIR, 'Sensações'),
  path.join(BRIAN_DIR, 'Conhecimento'),
].map((d) => d); // Diário é percorrido recursivamente (Background/, Diálogo interno/, Exploração autônoma/, Conversas/)

async function main() {
  const query = process.argv[2];
  const topK = Number(process.argv[3]) || 5;

  if (!query || !query.trim()) {
    console.error('Uso: node buscar-memoria.js "texto da busca" [topK]');
    process.exitCode = 1;
    return;
  }

  const results = await searchVault(query, SEARCH_DIRS, topK);

  if (!results.length) {
    console.log('Nenhum resultado (Ollama indisponível, ou vault ainda sem embeddings indexados).');
    return;
  }

  console.log(`Notas mais relevantes pra "${query}":\n`);
  for (const r of results) {
    const rel = path.relative(BRIAN_DIR, r.file);
    console.log(`  ${(r.score * 100).toFixed(1)}%  Brian/${rel}`);
  }
}

main().catch((err) => {
  console.error('Erro:', err.message);
  process.exitCode = 1;
});
