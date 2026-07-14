'use strict';

// Fase 7 do plano em "Plano de implementação — candidatos do estudo OpenClaw
// (2026-07-13)": uma das "standing orders implícitas" nomeadas ali é checar
// a estrutura do frontmatter do vault rotineiramente, sem precisar que
// alguém lembre — motivado pelo bug real de 2026-07-13 (rollout de
// frontmatter em 410 notas, ~100 com YAML inválido de dois agentes com bugs
// de sintaxe diferentes, corrigido manualmente naquela sessão).
//
// NÃO é um validador de YAML de verdade (sem dependência nova só pra isso) —
// é um checador estrutural leve: todo .md do vault deveria abrir com "---" na
// primeira linha e fechar com outro "---" antes do conteúdo. Pega o erro mais
// comum (bloco de frontmatter que não fecha, ou ausente) sem entender a
// sintaxe YAML em si. Read-only, nunca escreve nada.
//
// Uso: node corpo/scripts/check-frontmatter.js

const fs = require('fs');
const path = require('path');

const BRIAN_DIR = path.resolve(__dirname, '..', '..', 'Brian');
const MAX_FRONTMATTER_LINES = 40; // se não fechar antes disso, é sinal de bloco quebrado

function walkMarkdownFiles(dir) {
  let results = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return results;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '.obsidian') continue;
      results = results.concat(walkMarkdownFiles(full));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      results.push(full);
    }
  }
  return results;
}

function checkFile(full) {
  let lines;
  try {
    lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  } catch (err) {
    return `não foi possível ler (${err.code || err.message})`;
  }
  if (lines[0] !== '---') return 'sem frontmatter (não abre com "---" na primeira linha)';

  const closeIdx = lines.slice(1, MAX_FRONTMATTER_LINES + 1).indexOf('---');
  if (closeIdx === -1) return `bloco de frontmatter não fecha nos primeiros ${MAX_FRONTMATTER_LINES} linhas`;

  return null;
}

function main() {
  const files = walkMarkdownFiles(BRIAN_DIR);
  const problems = [];
  for (const full of files) {
    const issue = checkFile(full);
    if (issue) problems.push({ file: path.relative(BRIAN_DIR, full), issue });
  }

  console.log(`${files.length} notas .md checadas.`);
  if (!problems.length) {
    console.log('OK — todas com frontmatter estruturalmente válido (checagem leve, não é validação de YAML completa).');
    return;
  }
  console.log(`${problems.length} nota(s) com problema estrutural:\n`);
  for (const p of problems) {
    console.log(`  - Brian/${p.file}: ${p.issue}`);
  }
}

main();
