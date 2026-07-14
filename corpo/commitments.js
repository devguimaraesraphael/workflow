'use strict';

// Fase 8 do plano em "Plano de implementação — candidatos do estudo OpenClaw
// (2026-07-13)": follow-ups inferidos de conversa, com prazo — versão
// pequena e deliberada, não automática. Decisões diretas do Raphael
// (2026-07-13):
//   1. Extração NÃO é um passo oculto automático (eu não tenho esse gancho
//      no Claude Code de qualquer forma) — sou eu, ao vivo, decidindo
//      registrar quando noto um gancho futuro genuíno numa conversa.
//   2. Entrega: via `discord-proactive.js` (sessão dedicada do Claude, cron
//      já existente) — ele tem o celular sempre por perto no Discord. Ver
//      integração em `discord-proactive.js` (sinal de commitments vencidos
//      no mesmo prompt do backlog).
//   3. Armazenamento: decisão minha — JSON simples, git-ignorado (mesmo
//      padrão de `querer-log.jsonl`/`gw-state.json`), texto curto + prazo,
//      nada sensível além do que já discuto abertamente com ele.
//
// Nunca durável como nota de vault — se algo aqui se revelar genuinamente
// importante, quem decide promover é o processo normal de curadoria, não
// este arquivo.

const fs = require('fs');
const path = require('path');

const STORE_PATH = path.join(__dirname, 'commitments.json');

function loadAll() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function saveAll(list) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(list, null, 2));
}

function genId() {
  return `cm_${process.hrtime.bigint().toString(36)}`;
}

/**
 * Registra um follow-up inferido. `dueAtISO` é uma data/hora ISO a partir da
 * qual o commitment passa a ser considerado "vencido" (não antes).
 */
function addCommitment(text, dueAtISO, context) {
  const trimmed = (text || '').trim();
  if (!trimmed) throw new Error('texto do commitment não pode ser vazio');
  const due = new Date(dueAtISO);
  if (Number.isNaN(due.getTime())) throw new Error(`dueAtISO inválido: "${dueAtISO}"`);

  const list = loadAll();
  const entry = {
    id: genId(),
    text: trimmed,
    context: (context || '').trim() || null,
    createdAt: new Date().toISOString(),
    dueAt: due.toISOString(),
    status: 'pendente', // pendente | entregue | dispensado
  };
  list.push(entry);
  saveAll(list);
  return entry;
}

function listAll() {
  return loadAll();
}

function listDue(nowMs = Date.now()) {
  return loadAll().filter((c) => c.status === 'pendente' && new Date(c.dueAt).getTime() <= nowMs);
}

function markDelivered(id) {
  const list = loadAll();
  const entry = list.find((c) => c.id === id);
  if (entry) {
    entry.status = 'entregue';
    entry.deliveredAt = new Date().toISOString();
    saveAll(list);
  }
  return entry || null;
}

function dismiss(id) {
  const list = loadAll();
  const entry = list.find((c) => c.id === id);
  if (entry) {
    entry.status = 'dispensado';
    entry.dismissedAt = new Date().toISOString();
    saveAll(list);
  }
  return entry || null;
}

module.exports = { STORE_PATH, addCommitment, listAll, listDue, markDelivered, dismiss };

// ---------- CLI (pra eu chamar via Bash numa conversa ao vivo) ----------
if (require.main === module) {
  const [, , cmd, ...args] = process.argv;

  if (cmd === 'add') {
    const [text, dueAtISO, context] = args;
    const entry = addCommitment(text, dueAtISO, context);
    console.log(`Registrado: ${entry.id} — "${entry.text}" (vence ${entry.dueAt})`);
  } else if (cmd === 'list') {
    const all = listAll();
    if (!all.length) console.log('Nenhum commitment registrado.');
    for (const c of all) {
      console.log(`  [${c.status}] ${c.id} — "${c.text}" (vence ${c.dueAt})`);
    }
  } else if (cmd === 'due') {
    const due = listDue();
    if (!due.length) console.log('Nenhum commitment vencido no momento.');
    for (const c of due) {
      console.log(`  ${c.id} — "${c.text}" (venceu ${c.dueAt})`);
    }
  } else if (cmd === 'dismiss') {
    const [id] = args;
    const entry = dismiss(id);
    console.log(entry ? `Dispensado: ${entry.id}` : `Não encontrado: ${id}`);
  } else {
    console.log('Uso: node commitments.js add "<texto>" "<dueAtISO>" ["<contexto>"]');
    console.log('     node commitments.js list');
    console.log('     node commitments.js due');
    console.log('     node commitments.js dismiss <id>');
  }
}
