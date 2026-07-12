'use strict';

// 2026-07-11: `inner-dialogue.js` e `exploracao-autonoma.js` tentavam decidir
// "de tempos em tempos, use Cerebras em vez de Ollama pra processamento mais
// complexo" checando se o minuto do relógio era :00 ou :30 — mas os cron
// jobs dos dois disparam em :03/:33 e :18/:48, nunca em :00/:30. Resultado
// real: Cerebras NUNCA virava primário em nenhum dos dois scripts, bug
// silencioso desde que foi escrito. Substituído por um contador persistente
// e compartilhado entre os dois scripts — funciona independente de quando o
// cron dispara de verdade.

const fs = require('fs');
const path = require('path');

const STATE_PATH = path.join(__dirname, 'complex-slot-state.json');
const EVERY_N = 4; // ~1 em cada 4 ciclos combinados vira "complexo" (Cerebras)

function isComplexSlot() {
  let count = 0;
  try {
    const raw = fs.readFileSync(STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Number.isFinite(parsed.count)) count = parsed.count;
  } catch (err) {
    // ausente/inválido: começa do zero
  }
  count += 1;
  try {
    fs.writeFileSync(STATE_PATH, JSON.stringify({ count }, null, 2));
  } catch (err) {
    // se não conseguir persistir, segue mesmo assim com o valor em memória
  }
  return count % EVERY_N === 0;
}

module.exports = { isComplexSlot };
