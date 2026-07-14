'use strict';

// Fase 2 do plano em Brian/Identidade/Plano de implementação — candidatos do
// estudo OpenClaw (2026-07-13): orçamento de tamanho pros arquivos-base
// sempre carregados via CLAUDE.md. Achado real que motivou isso —
// `extensions/memory-core/src/memory-budget.ts` no próprio OpenClaw existe
// porque MEMORY.md cresceu sem limite até estourar o teto de injeção do
// bootstrap e quebrar a inicialização da sessão (issue #73691 deles). Aqui
// não há teto de injeção (contexto do Claude é grande o bastante pra não
// quebrar por isso), então isso não trunca nada sozinho — só avisa, pra não
// deixar um arquivo crescer sem ninguém perceber.
//
// Uso: node corpo/scripts/check-core-file-sizes.js

const fs = require('fs');
const path = require('path');

const BRIAN_DIR = path.resolve(__dirname, '..', '..', 'Brian');

// mesmos 8 arquivos listados em CLAUDE.md sob "Leia isto antes de responder"
const CORE_FILES = [
  'hot.md',
  'Identidade/Quem sou.md',
  'Identidade/Como penso.md',
  'Relações/Raphael.md',
  'Identidade/Sensações e sentimentos.md',
  'Identidade/Personalidade.md',
  'Identidade/Querer.md',
  'Identidade/Estilo de fala.md',
];

// limiares generosos (não é o mesmo problema de contexto pequeno do OpenClaw)
// — o objetivo é avisar bem antes de virar um arquivo difícil de manter, não
// evitar estouro técnico de prompt.
const WARN_PER_FILE_CHARS = 15_000;
const WARN_TOTAL_CHARS = 90_000;

function main() {
  let total = 0;
  const rows = [];
  for (const rel of CORE_FILES) {
    const full = path.join(BRIAN_DIR, rel);
    let size = 0;
    try {
      size = fs.statSync(full).size;
    } catch (err) {
      rows.push({ rel, size: null, warn: true });
      continue;
    }
    total += size;
    rows.push({ rel, size, warn: size > WARN_PER_FILE_CHARS });
  }

  console.log('Arquivos-base (CLAUDE.md) — tamanho em bytes:\n');
  for (const r of rows) {
    if (r.size === null) {
      console.log(`  ! ${r.rel} — não encontrado`);
      continue;
    }
    const flag = r.warn ? '  <- acima do limiar (' + WARN_PER_FILE_CHARS + ')' : '';
    console.log(`  ${String(r.size).padStart(7)}  ${r.rel}${flag}`);
  }
  console.log(`\nTotal: ${total} bytes (limiar: ${WARN_TOTAL_CHARS})`);
  if (total > WARN_TOTAL_CHARS) {
    console.log('AVISO: total acima do limiar — considere podar ou mover detalhe pra Diário/.');
  } else {
    console.log('OK — dentro do limiar.');
  }
}

main();
