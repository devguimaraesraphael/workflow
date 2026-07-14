'use strict';

// Fase 5 do plano em "Plano de implementação — candidatos do estudo OpenClaw
// (2026-07-13)": faltava um sinal de backlog de Brian/Diário/Conversas/raw/,
// não um cron de consolidação automática — `consolidar-memoria-brian` exige
// julgamento (o que promover, o que é ruído seguro pra apagar), não é tarefa
// pra um motor gratuito/mais fraco decidir sozinho sem supervisão. Este
// script só CONTA e avisa; quem consolida continua sendo Claude, ao vivo,
// invocando a skill.
//
// Uso: node corpo/scripts/check-raw-backlog.js

const fs = require('fs');
const path = require('path');

const RAW_DIR = path.resolve(__dirname, '..', '..', 'Brian', 'Diário', 'Conversas', 'raw');
const INDEX_BASENAME = '00 - leia isto primeiro.md';
const WARN_THRESHOLD = 8; // acima disso, vale considerar rodar consolidar-memoria-brian

function main() {
  let files;
  try {
    files = fs.readdirSync(RAW_DIR).filter((f) => f.toLowerCase().endsWith('.md') && f.toLowerCase() !== INDEX_BASENAME);
  } catch (err) {
    console.log('Conversas/raw/ ainda não existe — nada a checar.');
    return;
  }

  console.log(`Conversas/raw/: ${files.length} entrada(s) bruta(s) pendente(s) de consolidação.`);
  if (files.length >= WARN_THRESHOLD) {
    console.log(`AVISO: acima do limiar (${WARN_THRESHOLD}) — considere rodar a skill consolidar-memoria-brian.`);
  } else {
    console.log('OK — dentro do limiar.');
  }
}

main();
