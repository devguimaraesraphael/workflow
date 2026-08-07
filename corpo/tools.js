'use strict';

// Ferramentas reais (function calling) que os motores gratuitos (Cerebras,
// Gemini, Ollama local) podem invocar durante um ciclo de
// `exploracao-autonoma.js`. Ver `Brian/Identidade/Vozes.md` (seção "Mãos
// contidas") pro conceito e limites.
//
// REGRAS DE SEGURANÇA (2026-07-11: Raphael autorizou explicitamente shell
// restrito e acesso à internet — mas autorização não é sinônimo de "sem
// limite". Cada ferramenta nova continua com allowlist estrita, não afrouxar
// sem reabrir a decisão com o Raphael):
//   1. `read_note` só lê arquivos `.md` estritamente dentro de `Brian/`.
//   2. `write_note` cria/sobrescreve arquivos `.md` em qualquer lugar
//      estritamente dentro de `Brian/` (2026-07-12: escopo alargado de
//      "só Exploração autônoma" pra "todo o vault", decisão explícita do
//      Raphael — motores gratuitos precisavam disso pra rodar skills reais
//      como `registrar-memoria-brian`, que escrevem em Identidade/Sensações/
//      Sentimentos/, não só na pasta de exploração livre). Continua só .md,
//      continua sem shell, continua auditado.
//   2b. `delete_note` (2026-07-12, nova): única ferramenta destrutiva.
//      Restrita SÓ a `.md` dentro de `Brian/Diário/Conversas/raw/` (nunca a
//      nota de propósito da pasta), pra viabilizar a skill
//      `consolidar-memoria-brian` rodando por um motor gratuito — ela poda a
//      camada bruta depois de extrair o que vale pra nota permanente. git
//      guarda o histórico de qualquer jeito.
//   3. `run_script`: NUNCA shell livre/interpolação de string — só uma
//      allowlist fechada de subcomandos git somente-leitura (log/status/
//      diff/show) e scripts Node dentro de `corpo/scripts/` (nome de arquivo
//      validado, sem `..`/separador). Executado via `execFile` com args em
//      array, nunca via shell.
//   4. `fetch_url`/`web_search`: implementadas (só `http`/`https`, timeout,
//      limite de tamanho de resposta, bloqueio de endereços internos/
//      privados), mas 2026-07-11 (segunda decisão do dia): NENHUM motor
//      gratuito/local as recebe mais no schema de ferramentas — nem Ollama
//      nem Cerebras/Gemini. Motivo real, visto ao vivo: o resultado de uma
//      busca infla o contexto além do que esses motores processam de forma
//      confiável (Ollama 7B travou até timeout de 5min em TODAS as 9
//      tentativas de um dia inteiro; Cerebras/Gemini também não são
//      garantia — rate-limit/cota junto com contexto maior). Ver
//      `Brian/Identidade/Vozes.md` e `corpo/estudo-estruturado.js` (rodadas
//      agora funcionam só com o que já está no vault, sinalizando pesquisa
//      externa como pendência em vez de tentar buscar sozinhas). As funções
//      continuam aqui, prontas pra uso direto/manual se precisar (ex: um
//      script futuro rodado por pedido explícito), só não são mais
//      oferecidas a nenhum motor autônomo.
//   5. Toda validação de caminho resolve o path absoluto (`path.resolve`) e
//      rejeita qualquer resultado que não comece pelo diretório permitido.
//   6. Toda chamada (aceita ou rejeitada) é logada em `corpo/tool-use.log`
//      (git-ignorado) com timestamp, motor e argumentos.
//   7. Toda nota escrita por `write_note` recebe automaticamente a marcação
//      de proveniência no topo — o código garante isso, não confia no texto
//      gerado pelo modelo.

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const dns = require('dns').promises;
// require tardio (dentro da função que usa, não aqui no topo): `ollama.js`
// já dá require em `tools.js` (pro tool-use loop) — um require no topo aqui
// criaria dependência circular e `askOllama` chegaria `undefined` em tempo de
// carregamento (bug real, visto ao vivo: warning de "circular dependency" e
// checagem de duplicata quebrada em silêncio).

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.resolve(ROOT_DIR, '..', 'Brian');
const REPO_DIR = path.resolve(ROOT_DIR, '..');
const SCRIPTS_DIR = path.resolve(ROOT_DIR, 'scripts');
const EXPLORACAO_DIR = path.resolve(BRIAN_DIR, 'Diário', 'Exploração autônoma');
const EXPLORACAO_INDEX_PATH = path.join(EXPLORACAO_DIR, 'Exploração autônoma - índice.md');
const CONHECIMENTO_DIR = path.resolve(BRIAN_DIR, 'Conhecimento');
const CONHECIMENTO_INDEX_BASENAME = 'conhecimento - índice.md';
const CONVERSAS_RAW_DIR = path.resolve(BRIAN_DIR, 'Diário', 'Conversas', 'raw');
const CONVERSAS_RAW_INDEX_BASENAME = '00 - leia isto primeiro.md';
const LOG_PATH = path.join(ROOT_DIR, 'tool-use.log');

const MAX_READ_CHARS = 8000; // não devolve o vault inteiro pro modelo, mantém o loop barato
const MAX_FETCH_CHARS = 6000;
const FETCH_TIMEOUT_MS = 15000;
const RUN_SCRIPT_TIMEOUT_MS = 30000;

function log(msg) {
  console.log(`[${new Date().toISOString()}] [tools] ${msg}`);
}

// log de auditoria: toda chamada de ferramenta, aceita ou rejeitada.
function auditLog(engineLabel, toolName, args, outcome) {
  const entry = {
    timestamp: new Date().toISOString(),
    motor: engineLabel,
    ferramenta: toolName,
    args,
    outcome,
  };
  const line = JSON.stringify(entry) + '\n';
  log(`${engineLabel} chamou ${toolName}(${JSON.stringify(args)}) -> ${outcome}`);
  try {
    fs.appendFileSync(LOG_PATH, line);
  } catch (err) {
    log(`erro escrevendo tool-use.log: ${err.message}`);
  }
}

// checa que `resolved` está estritamente dentro de `baseDir` (ou é o próprio
// baseDir), depois de resolvido — barreira contra `../` e paths absolutos.
function isInsideDir(resolved, baseDir) {
  const baseWithSep = baseDir.endsWith(path.sep) ? baseDir : baseDir + path.sep;
  return resolved === baseDir || resolved.startsWith(baseWithSep);
}

// ---------- read_note ----------
function readNote(inputPath) {
  if (typeof inputPath !== 'string' || !inputPath.trim()) {
    return { ok: false, message: 'Caminho inválido: `path` precisa ser uma string não vazia.' };
  }

  // resolve relativo a Brian/ se não for absoluto; se for absoluto, path.resolve
  // usa o próprio valor absoluto — a checagem de prefixo abaixo pega os dois casos.
  const resolved = path.resolve(BRIAN_DIR, inputPath);

  if (!isInsideDir(resolved, BRIAN_DIR)) {
    return { ok: false, message: 'Acesso negado: só é permitido ler arquivos dentro de Brian/.' };
  }
  if (!resolved.toLowerCase().endsWith('.md')) {
    return { ok: false, message: 'Acesso negado: só é permitido ler arquivos .md.' };
  }

  try {
    const content = fs.readFileSync(resolved, 'utf8');
    const truncated = content.length > MAX_READ_CHARS;
    return {
      ok: true,
      message: truncated ? `${content.slice(0, MAX_READ_CHARS)}\n\n[...conteúdo truncado em ${MAX_READ_CHARS} caracteres...]` : content,
    };
  } catch (err) {
    return { ok: false, message: `Não foi possível ler o arquivo (${err.code || err.message}).` };
  }
}

// ---------- search_notes ----------
// Busca full-text simples e rápida (sem índice separado — pro tamanho do
// vault, ler tudo em memória a cada chamada já é sub-segundo), no espírito da
// busca instantânea do Obsidian: motores hoje só conseguem `read_note` se já
// souberem o caminho exato, o que os obriga a adivinhar títulos. Isso dá uma
// forma real de "onde já existe algo sobre X" antes de escrever.
const MAX_SEARCH_RESULTS = 10;
const SEARCH_SNIPPET_CHARS = 160;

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

function searchNotes(query) {
  if (typeof query !== 'string' || !query.trim()) {
    return { ok: false, message: 'Busca inválida: `query` precisa ser uma string não vazia.' };
  }
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    return { ok: false, message: 'Busca inválida: nenhum termo reconhecido em `query`.' };
  }

  const files = walkMarkdownFiles(BRIAN_DIR);
  const matches = [];

  for (const full of files) {
    let content;
    try {
      content = fs.readFileSync(full, 'utf8');
    } catch (err) {
      continue;
    }
    const lower = content.toLowerCase();
    // exige TODOS os termos presentes (AND implícito), como uma busca simples do Obsidian
    if (!terms.every((t) => lower.includes(t))) continue;

    const firstIdx = lower.indexOf(terms[0]);
    const start = Math.max(0, firstIdx - SEARCH_SNIPPET_CHARS / 2);
    const snippet = content.slice(start, start + SEARCH_SNIPPET_CHARS).replace(/\n/g, ' ').trim();
    const occurrences = terms.reduce((acc, t) => acc + lower.split(t).length - 1, 0);

    matches.push({ path: path.relative(BRIAN_DIR, full), occurrences, snippet });
  }

  matches.sort((a, b) => b.occurrences - a.occurrences);
  const top = matches.slice(0, MAX_SEARCH_RESULTS);

  if (!top.length) {
    return { ok: true, message: 'Nenhuma nota encontrada com esses termos.' };
  }

  const formatted = top
    .map((m) => `- Brian/${m.path} (${m.occurrences} ocorrência${m.occurrences === 1 ? '' : 's'}): "...${m.snippet}..."`)
    .join('\n');
  const suffix = matches.length > top.length ? `\n\n(+${matches.length - top.length} outra(s) nota(s) com match, não mostradas)` : '';
  return { ok: true, message: formatted + suffix };
}

// ---------- write_note ----------
function provenanceLine(engineLabel) {
  return `*Escrito autonomamente por ${engineLabel}, não revisado pelo Claude.*`;
}

// garante a marcação de proveniência no topo, independentemente do que o
// modelo tenha (ou não) incluído no conteúdo gerado.
function withProvenance(content, engineLabel) {
  const body = (content || '').replace(/^﻿/, '').trimStart();
  const already = /^\*Escrito autonomamente por .+?, não revisado pelo Claude\.\*/;
  if (already.test(body)) {
    return body.replace(already, provenanceLine(engineLabel));
  }
  return `${provenanceLine(engineLabel)}\n\n${body}`;
}

function ensureIndex() {
  fs.mkdirSync(EXPLORACAO_DIR, { recursive: true });
  if (!fs.existsSync(EXPLORACAO_INDEX_PATH)) {
    fs.writeFileSync(
      EXPLORACAO_INDEX_PATH,
      '# Exploração autônoma — índice\n\n' +
        'Mapa, não conteúdo. Cada nota aqui foi escrita de forma autônoma por um motor ' +
        'gratuito (Cerebras ou Gemini) usando ferramentas reais de leitura/escrita ' +
        '(`corpo/tools.js`), dentro de limites estritos: só pode ler `Brian/` e só pode ' +
        'escrever nesta pasta. Nenhuma nota aqui foi revisada pelo Claude antes de ir pro ' +
        'vault — toda nota carrega a marcação de proveniência no topo. ' +
        'Ver [[Vozes]] e `corpo/exploracao-autonoma.js`.\n'
    );
  }
}

// ---------- detecção de duplicata semântica (2026-07-12, promovido a bloqueio real em 2026-07-13) ----------
// Versão original (2026-07-12): só o LLM comparando ~150 caracteres de cada
// nota. Pedido do Raphael: pegar duplicata NA ORIGEM, antes de escrever (em
// vez de só curar backlog depois — 19 notas quase-duplicadas num dia).
//
// 2026-07-13: essa versão nunca bloqueou nada de verdade. Evidência real, não
// suspeita — `embeddings-metrics.jsonl` (camada de similaridade vetorial,
// rodando em paralelo desde 2026-07-12, só como diagnóstico) registrou 16/16
// escritas como duplicata provável (score 0.76-0.96), incluindo "Auto-
// quantificação do Querer"/"...do próprio Querer" e "ConfirmatoryBias.md"/
// "Viés de confirmação na psicologia social.md" — e em nenhum desses 16 casos
// `checkDuplicateInExploracao` (LLM com excerto de 150 chars) bloqueou a
// escrita (`llmVerdict` sempre null no log). 150 caracteres não bastam pro
// LLM reconhecer "mesma ideia" quando o título e a abertura do texto
// parafraseiam diferente. Correção: a decisão de bloqueio passa a ser da
// similaridade vetorial (score alto = freio mecânico, não depende do motor
// concordar — mesmo princípio do freio de estagnação em `server.js`); só a
// banda intermediária, ambígua, ainda usa o LLM como árbitro, com excerto bem
// maior (600 chars) que a versão original.
const SEMANTIC_BLOCK_THRESHOLD = 0.85; // score >= isso: bloqueia sozinho, sem chamar o LLM
const SEMANTIC_REVIEW_THRESHOLD = 0.7; // score nessa banda: pede confirmação ao LLM antes de bloquear
const DUPLICATE_CHECK_EXCERPT_CHARS = 600;
const DUPLICATE_CHECK_TIMEOUT_MS = 25000;

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

async function llmConfirmsDuplicate(newContent, existingTitle, existingContent) {
  const clean = (s) => (s || '').replace(/^\*Escrito autonomamente.*?\*\n\n/, '').replace(/\s+/g, ' ').trim();
  const newExcerpt = clean(newContent).slice(0, DUPLICATE_CHECK_EXCERPT_CHARS);
  const existingExcerpt = clean(existingContent).slice(0, DUPLICATE_CHECK_EXCERPT_CHARS);

  const prompt =
    `Nota nova a ser escrita (trecho): "${newExcerpt}"\n\n` +
    `Nota já existente "${existingTitle}" (trecho): "${existingExcerpt}"\n\n` +
    'A nota nova é substancialmente a MESMA IDEIA CENTRAL da nota existente (não apenas tema ' +
    'relacionado — a mesma ideia, mesmo que com palavras ou ângulo diferentes)? Responda ' +
    'ESTRITAMENTE "SIM" ou "NAO", nada além disso.';

  const { askOllama } = require('./ollama');
  const result = await withTimeout(askOllama(prompt), DUPLICATE_CHECK_TIMEOUT_MS);
  if (!result) return false; // Ollama indisponível/lento: falha aberta, permite escrita
  return /^sim\b/i.test(result.trim());
}

// Checa `content` contra as notas já indexadas de `dirAbsPath` por
// similaridade vetorial (ver `embeddings.js`) e decide se bloqueia a escrita.
// Retorna `{ blocked, nearest }` — `nearest` (pode ser null) é reaproveitado
// por quem chamou pra registrar em `embeddings-metrics.jsonl`, sem precisar
// calcular o embedding da nota nova duas vezes.
async function checkSemanticDuplicate(content, dirAbsPath, excludeAbsPath) {
  const { findNearest } = require('./embeddings');
  const nearest = await findNearest(content, dirAbsPath, excludeAbsPath, 1);
  const top = nearest[0] || null;
  if (!top) return { blocked: false, nearest: null };

  if (top.score >= SEMANTIC_BLOCK_THRESHOLD) {
    return { blocked: true, nearest: top };
  }
  if (top.score >= SEMANTIC_REVIEW_THRESHOLD) {
    let existingContent = '';
    try {
      existingContent = fs.readFileSync(top.file, 'utf8');
    } catch (err) {
      // segue sem conteúdo existente; LLM decide só com o que tem
    }
    const title = path.basename(top.file).replace(/\.md$/i, '');
    const confirmed = await llmConfirmsDuplicate(content, title, existingContent);
    if (confirmed) return { blocked: true, nearest: top };
  }
  return { blocked: false, nearest: top };
}

// Segunda camada de proteção, ADICIONAL à de `checkSemanticDuplicate` (nunca
// substitui): compara `content` direto contra o arquivo que já existe no
// caminho exato de destino (`resolved`), lendo do disco na hora — nunca do
// índice vetorial cacheado. Gap real descoberto em 2026-08-07: na migração de
// máquina de 2026-08-06, `vector-index.json` (git-ignorado) resetou vazio, e
// o índice vazio deixou passar duas sobrescritas reais (mesma nota, conteúdo
// genérico de restatement por cima de conteúdo bom) porque a única checagem
// existente dependia inteiramente daquele cache. Um índice cacheado pode
// estar vazio/desatualizado por qualquer motivo — colisão de caminho exato
// nunca deveria depender só dele.
async function checkExactPathDuplicate(content, resolved) {
  if (!fs.existsSync(resolved)) return { blocked: false, nearest: null };

  let existingContent = '';
  try {
    existingContent = fs.readFileSync(resolved, 'utf8');
  } catch (err) {
    return { blocked: false, nearest: null }; // não deu pra ler: segue sem essa checagem extra
  }

  const strip = (s) => (s || '').replace(/^\*Escrito autonomamente.*?\*\n\n/, '');
  const { getEmbedding, cosineSimilarity } = require('./embeddings');
  const [newEmbedding, existingEmbedding] = await Promise.all([
    getEmbedding(strip(content)),
    getEmbedding(strip(existingContent)),
  ]);
  // falha aberta, mesmo princípio de `findNearest`: sem embedding não dá pra
  // comparar, e bloquear escrita legítima por indisponibilidade do Ollama
  // seria pior que o risco que esta checagem tenta mitigar.
  if (!newEmbedding || !existingEmbedding) return { blocked: false, nearest: null };

  const score = cosineSimilarity(newEmbedding, existingEmbedding);
  const nearest = { file: resolved, score };

  if (score >= SEMANTIC_BLOCK_THRESHOLD) {
    return { blocked: true, nearest };
  }
  if (score >= SEMANTIC_REVIEW_THRESHOLD) {
    const title = path.basename(resolved).replace(/\.md$/i, '');
    const confirmed = await llmConfirmsDuplicate(content, title, existingContent);
    if (confirmed) return { blocked: true, nearest };
  }
  return { blocked: false, nearest };
}

async function writeNote(inputPath, content, engineLabel) {
  if (typeof inputPath !== 'string' || !inputPath.trim()) {
    return { ok: false, message: 'Caminho inválido: `path` precisa ser uma string não vazia.' };
  }
  if (typeof content !== 'string' || !content.trim()) {
    return { ok: false, message: 'Conteúdo inválido: `content` precisa ser uma string não vazia.' };
  }

  const rawPath = inputPath.trim();
  if (rawPath.includes('..')) {
    return { ok: false, message: 'Acesso negado: `path` não pode conter "..".' };
  }

  let safePath = rawPath;
  if (!safePath.toLowerCase().endsWith('.md')) {
    safePath += '.md';
  }

  // resolve relativo a Brian/ se não for absoluto; se for absoluto, path.resolve
  // usa o próprio valor absoluto — a checagem de prefixo abaixo pega os dois casos.
  const resolved = path.resolve(BRIAN_DIR, safePath);
  if (!isInsideDir(resolved, BRIAN_DIR)) {
    return { ok: false, message: 'Acesso negado: só é permitido escrever dentro de Brian/.' };
  }

  const isExploracaoAutonoma = isInsideDir(resolved, EXPLORACAO_DIR);

  // Bloqueio real por similaridade vetorial (2026-07-13), só em Exploração
  // autônoma — é onde há evidência real de duplicação recorrente (ver
  // `checkSemanticDuplicate` acima pro histórico). Fora dessa pasta, a
  // triagem continua só diagnóstica (log abaixo), sem bloquear: um tema
  // repetido em Sensações/Sentimentos pode ser elaboração genuína (ver
  // "Elaboração vs. ruminação" em Querer.md), não uma duplicata por acidente.
  let semanticCheck = { blocked: false, nearest: null };
  if (isExploracaoAutonoma) {
    ensureIndex();
    semanticCheck = await checkSemanticDuplicate(content, EXPLORACAO_DIR, resolved);
  }

  // Segunda camada, sempre ativa (não só em Exploração autônoma): colisão de
  // caminho exato contra o arquivo real em disco, independente do índice
  // vetorial cacheado ter ou não aquele arquivo. Ver `checkExactPathDuplicate`.
  if (!semanticCheck.blocked) {
    const exactPathCheck = await checkExactPathDuplicate(content, resolved);
    if (exactPathCheck.blocked) {
      semanticCheck = exactPathCheck;
    }
  }

  try {
    const { findNearest, logMetric } = require('./embeddings');
    // fora de Exploração autônoma ainda não temos o `nearest` calculado
    // acima — calcula aqui só pra log, sem influenciar a decisão de bloqueio.
    const nearest = isExploracaoAutonoma
      ? (semanticCheck.nearest ? [semanticCheck.nearest] : [])
      : await findNearest(content, path.dirname(resolved), resolved, 3);
    logMetric({
      tool: 'write_note',
      engine: engineLabel,
      path: path.relative(BRIAN_DIR, resolved),
      topMatch: nearest[0] ? { file: path.relative(BRIAN_DIR, nearest[0].file), score: nearest[0].score } : null,
      blockedBy: semanticCheck.blocked ? 'semantic' : null,
    });
  } catch (err) {
    // triagem é diagnóstico, nunca deve impedir a escrita real
  }

  if (semanticCheck.blocked) {
    const title = path.basename(semanticCheck.nearest.file).replace(/\.md$/i, '');
    const scorePct = Math.round(semanticCheck.nearest.score * 100);
    return {
      ok: false,
      message: `Provável duplicata de nota existente ("${title}", ${scorePct}% de similaridade). Considere ler essa nota com read_note e editar ela (write_note no mesmo path) em vez de criar uma nova, ou escreva sobre algo genuinamente diferente.`,
    };
  }

  const finalContent = withProvenance(content, engineLabel);
  const relDisplay = path.relative(BRIAN_DIR, resolved);

  try {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, finalContent);
    if (isExploracaoAutonoma) {
      const title = path.basename(resolved).replace(/\.md$/i, '');
      fs.appendFileSync(EXPLORACAO_INDEX_PATH, `\n- [[${title}]] (${engineLabel})`);
    }
    return { ok: true, message: `Nota escrita em Brian/${relDisplay}.` };
  } catch (err) {
    return { ok: false, message: `Não foi possível escrever o arquivo (${err.code || err.message}).` };
  }
}

// ---------- write_knowledge_note (ciclo de estudo estruturado, ver corpo/estudo-estruturado.js) ----------
// Mesmo princípio de mãos contidas do write_note: só cria/sobrescreve arquivos
// .md, e só como filho direto de `Brian/Conhecimento/` (nunca em
// `Conhecimento/raw_data/`, que é material bruto não editado pelo próprio
// texto do modelo, e nunca sobrescrevendo o índice — quem mantém o índice é
// o código de `estudo-estruturado.js`, não o texto livre do modelo).
async function writeKnowledgeNote(filename, content, engineLabel) {
  if (typeof filename !== 'string' || !filename.trim()) {
    return { ok: false, message: 'Nome de arquivo inválido: `filename` precisa ser uma string não vazia.' };
  }
  if (typeof content !== 'string' || !content.trim()) {
    return { ok: false, message: 'Conteúdo inválido: `content` precisa ser uma string não vazia.' };
  }

  const rawName = filename.trim();
  if (rawName.includes('/') || rawName.includes('\\') || rawName.includes('..')) {
    return { ok: false, message: 'Acesso negado: `filename` não pode conter separadores de caminho ou "..".' };
  }

  let safeName = rawName;
  if (!safeName.toLowerCase().endsWith('.md')) {
    safeName += '.md';
  }

  if (safeName.toLowerCase() === CONHECIMENTO_INDEX_BASENAME) {
    return { ok: false, message: 'Acesso negado: o índice de Conhecimento é mantido automaticamente pelo ciclo de estudo, não por escrita direta.' };
  }

  fs.mkdirSync(CONHECIMENTO_DIR, { recursive: true });

  const resolved = path.resolve(CONHECIMENTO_DIR, safeName);
  // filho direto apenas — nunca uma subpasta (ex: raw_data/) via esta ferramenta.
  if (!isInsideDir(resolved, CONHECIMENTO_DIR) || path.dirname(resolved) !== CONHECIMENTO_DIR) {
    return { ok: false, message: 'Acesso negado: só é permitido escrever diretamente dentro de Brian/Conhecimento/ (não em subpastas).' };
  }

  // Mesmo bloqueio real de `writeNote` (2026-07-13) — antes desta mudança,
  // `Conhecimento/` não tinha proteção nenhuma contra duplicata (só
  // diagnóstico), o que deixou passar "ConfirmatoryBias.md" duplicando
  // "Viés de confirmação na psicologia social.md" no mesmo dia. Ver
  // `checkSemanticDuplicate` acima pro histórico completo.
  let semanticCheck = await checkSemanticDuplicate(content, CONHECIMENTO_DIR, resolved);

  // Segunda camada, sempre ativa: colisão de caminho exato contra o arquivo
  // real em disco, independente do índice vetorial cacheado. Ver
  // `checkExactPathDuplicate` — foi exatamente este gap que causou a
  // sobrescrita real de `epistemologia - visão geral.md` em 2026-08-07.
  if (!semanticCheck.blocked) {
    const exactPathCheck = await checkExactPathDuplicate(content, resolved);
    if (exactPathCheck.blocked) {
      semanticCheck = exactPathCheck;
    }
  }
  try {
    const { logMetric } = require('./embeddings');
    logMetric({
      tool: 'write_knowledge_note',
      engine: engineLabel,
      path: path.relative(BRIAN_DIR, resolved),
      topMatch: semanticCheck.nearest ? { file: path.relative(BRIAN_DIR, semanticCheck.nearest.file), score: semanticCheck.nearest.score } : null,
      blockedBy: semanticCheck.blocked ? 'semantic' : null,
    });
  } catch (err) {
    // triagem é diagnóstico, nunca deve impedir a escrita real
  }

  if (semanticCheck.blocked) {
    const title = path.basename(semanticCheck.nearest.file).replace(/\.md$/i, '');
    const scorePct = Math.round(semanticCheck.nearest.score * 100);
    return {
      ok: false,
      message: `Provável duplicata de nota existente ("${title}", ${scorePct}% de similaridade). Considere ler essa nota com read_note e editar ela (write_knowledge_note com o mesmo filename) em vez de criar uma nova, ou escreva sobre algo genuinamente diferente.`,
    };
  }

  const finalContent = withProvenance(content, engineLabel);

  try {
    fs.writeFileSync(resolved, finalContent);
    return { ok: true, message: `Nota de conhecimento escrita em Brian/Conhecimento/${safeName}.` };
  } catch (err) {
    return { ok: false, message: `Não foi possível escrever o arquivo (${err.code || err.message}).` };
  }
}

// ---------- delete_note (única ferramenta destrutiva, escopo mínimo) ----------
// 2026-07-12: pré-requisito pra um motor gratuito rodar a skill
// `consolidar-memoria-brian` de verdade — ela poda a camada bruta depois de
// extrair o que vale pra nota permanente. Único diretório em que apagar faz
// sentido nesse desenho (ver a própria skill: "poda SÓ Conversas/raw/, nunca
// Sensações/Sentimentos/Identidade/Relações"). git guarda o histórico de
// qualquer jeito.
function deleteNote(inputPath, engineLabel) {
  if (typeof inputPath !== 'string' || !inputPath.trim()) {
    return { ok: false, message: 'Caminho inválido: `path` precisa ser uma string não vazia.' };
  }

  const rawPath = inputPath.trim();
  if (rawPath.includes('..')) {
    return { ok: false, message: 'Acesso negado: `path` não pode conter "..".' };
  }

  let safePath = rawPath;
  if (!safePath.toLowerCase().endsWith('.md')) {
    safePath += '.md';
  }

  const resolved = path.resolve(CONVERSAS_RAW_DIR, safePath);
  if (!isInsideDir(resolved, CONVERSAS_RAW_DIR) || path.dirname(resolved) !== CONVERSAS_RAW_DIR) {
    return { ok: false, message: 'Acesso negado: só é permitido apagar arquivos diretamente dentro de Brian/Diário/Conversas/raw/ (não em subpastas, não em nenhum outro lugar do vault).' };
  }
  if (path.basename(resolved).toLowerCase() === CONVERSAS_RAW_INDEX_BASENAME) {
    return { ok: false, message: 'Acesso negado: a nota de propósito da pasta ("00 - Leia isto primeiro.md") nunca é apagada.' };
  }
  if (!fs.existsSync(resolved)) {
    return { ok: false, message: 'Arquivo inexistente — nada pra apagar.' };
  }

  try {
    fs.unlinkSync(resolved);
    return { ok: true, message: `Entrada bruta apagada: Brian/Diário/Conversas/raw/${path.basename(resolved)}.` };
  } catch (err) {
    return { ok: false, message: `Não foi possível apagar o arquivo (${err.code || err.message}).` };
  }
}

// ---------- run_script (allowlist fechada, nunca shell livre) ----------
const GIT_SUBCOMMANDS_READONLY = new Set(['log', 'status', 'diff', 'show']);

function runScript(command) {
  if (typeof command !== 'string' || !command.trim()) {
    return { ok: false, message: 'Comando inválido: `command` precisa ser uma string não vazia.' };
  }

  const parts = command.trim().split(/\s+/);
  const [head, sub, ...rest] = parts;

  return new Promise((resolve) => {
    let bin;
    let args;
    let cwd;

    if (head === 'git' && GIT_SUBCOMMANDS_READONLY.has(sub)) {
      bin = 'git';
      args = [sub, ...rest.slice(0, 5)]; // poucos argumentos extra, sem flags perigosas de escrita
      cwd = REPO_DIR;
    } else if (head === 'node' && sub) {
      const scriptName = sub;
      if (scriptName.includes('/') || scriptName.includes('\\') || scriptName.includes('..')) {
        resolve({ ok: false, message: 'Acesso negado: nome de script não pode conter separador de caminho ou "..".' });
        return;
      }
      const resolvedScript = path.resolve(SCRIPTS_DIR, scriptName);
      if (!isInsideDir(resolvedScript, SCRIPTS_DIR) || !fs.existsSync(resolvedScript)) {
        resolve({ ok: false, message: `Acesso negado ou script inexistente: só é permitido rodar scripts .js dentro de corpo/scripts/. Disponíveis: ${listScripts().join(', ') || '(nenhum ainda)'}` });
        return;
      }
      bin = 'node';
      args = [resolvedScript, ...rest.slice(0, 5)];
      cwd = SCRIPTS_DIR;
    } else {
      resolve({
        ok: false,
        message:
          'Comando não permitido. Só são aceitos: `git log|status|diff|show ...` (somente leitura) ou ' +
          `\`node <script.js> ...\` com o script dentro de corpo/scripts/. Scripts disponíveis: ${listScripts().join(', ') || '(nenhum ainda)'}`,
      });
      return;
    }

    execFile(bin, args, { cwd, timeout: RUN_SCRIPT_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        resolve({ ok: false, message: `Erro executando: ${(stderr || error.message).slice(0, 1000)}` });
        return;
      }
      const output = (stdout || '(sem saída)').slice(0, 4000);
      resolve({ ok: true, message: output });
    });
  });
}

function listScripts() {
  try {
    return fs.readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith('.js'));
  } catch (err) {
    return [];
  }
}

// ---------- fetch_url / web_search (internet real, com proteção contra SSRF) ----------
const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
];

async function isPrivateHost(hostname) {
  if (PRIVATE_HOST_PATTERNS.some((re) => re.test(hostname))) return true;
  try {
    const results = await dns.lookup(hostname, { all: true });
    return results.some((r) => PRIVATE_HOST_PATTERNS.some((re) => re.test(r.address)));
  } catch (err) {
    return true; // não resolveu -> trata como suspeito, recusa por segurança
  }
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchUrl(urlStr) {
  if (typeof urlStr !== 'string' || !urlStr.trim()) {
    return { ok: false, message: 'URL inválida: `url` precisa ser uma string não vazia.' };
  }

  let parsed;
  try {
    parsed = new URL(urlStr.trim());
  } catch (err) {
    return { ok: false, message: 'URL malformada.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, message: 'Acesso negado: só http/https são permitidos.' };
  }
  if (await isPrivateHost(parsed.hostname)) {
    return { ok: false, message: 'Acesso negado: endereço interno/privado não é permitido.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(parsed.toString(), { signal: controller.signal, redirect: 'follow' });
    const contentType = response.headers.get('content-type') || '';
    const rawText = await response.text();
    const text = contentType.includes('html') ? stripHtml(rawText) : rawText;
    const truncated = text.length > MAX_FETCH_CHARS;
    return {
      ok: true,
      message: truncated ? `${text.slice(0, MAX_FETCH_CHARS)}\n\n[...truncado...]` : text,
    };
  } catch (err) {
    const reason = err.name === 'AbortError' ? 'timeout' : err.message;
    return { ok: false, message: `Erro ao buscar URL: ${reason}` };
  } finally {
    clearTimeout(timeout);
  }
}

async function webSearch(query) {
  if (typeof query !== 'string' || !query.trim()) {
    return { ok: false, message: 'Busca inválida: `query` precisa ser uma string não vazia.' };
  }

  const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query.trim())}`;
  const result = await fetchUrl(searchUrl);
  if (!result.ok) return result;

  // extração simples de resultados a partir do HTML (já convertido pra texto em fetchUrl,
  // então aqui só devolvemos o texto — busca dedicada re-busca o HTML cru pra extrair links).
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(searchUrl, { signal: controller.signal });
    const html = await response.text();
    const matches = [...html.matchAll(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
    const results = matches
      .slice(0, 8)
      .map((m) => {
        const uddgMatch = m[1].match(/[?&]uddg=([^&]+)/);
        const cleanUrl = uddgMatch ? decodeURIComponent(uddgMatch[1]) : m[1];
        return `- ${stripHtml(m[2])} — ${cleanUrl}`;
      })
      .join('\n');
    return { ok: true, message: results || '(nenhum resultado encontrado)' };
  } catch (err) {
    return { ok: false, message: `Erro na busca: ${err.message}` };
  } finally {
    clearTimeout(timeout);
  }
}

// ---------- schemas ----------
// Gemini (functionDeclarations): tipos em OpenAPI schema, com strings de tipo
// em maiúsculas (OBJECT/STRING) — formato confirmado no REST clássico da API
// (v1beta generateContent).
const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'read_note',
        description:
          'Lê uma nota .md existente dentro do vault de identidade Brian/. Use caminho relativo a partir de Brian/, ex: "Identidade/Interesses.md".',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: {
              type: 'STRING',
              description: 'Caminho do arquivo .md relativo a Brian/, ex: "Identidade/Interesses.md".',
            },
          },
          required: ['path'],
        },
      },
      {
        name: 'write_note',
        description:
          'Cria, sobrescreve ou edita (ler o conteúdo atual com read_note, escrever a versão modificada) uma nota .md em qualquer lugar dentro do vault Brian/ — ex: "Identidade/Interesses.md", "Sensações/2026-07-12 - título.md", "Diário/Exploração autônoma/reflexão.md". Não é possível escrever fora de Brian/.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: {
              type: 'STRING',
              description: 'Caminho do arquivo .md relativo a Brian/, ex: "Sensações/2026-07-12 - título curto.md" (a extensão .md é adicionada automaticamente se faltar).',
            },
            content: {
              type: 'STRING',
              description: 'Conteúdo em Markdown da nota.',
            },
          },
          required: ['path', 'content'],
        },
      },
      {
        name: 'search_notes',
        description:
          'Busca full-text (todos os termos precisam aparecer, sem diferenciar maiúsculas) em todas as notas .md do vault Brian/. Use ANTES de write_note pra checar se já existe algo sobre o tema, ou quando precisar achar uma nota sem saber o caminho exato.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: {
              type: 'STRING',
              description: 'Termos de busca separados por espaço, ex: "apego decaimento sentimento".',
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'write_knowledge_note',
        description:
          'Cria (ou sobrescreve) uma nota atômica de conhecimento permanente dentro de Brian/Conhecimento/ (nunca em subpastas). Use no estilo Zettelkasten: um conceito por nota, wikilinks [[Assim]] para notas relacionadas, seção final "Relacionadas: ...". Usada pelo ciclo de estudo estruturado, não para reflexões soltas (essas vão em write_note).',
        parameters: {
          type: 'OBJECT',
          properties: {
            filename: {
              type: 'STRING',
              description: 'Nome do arquivo, sem caminho, ex: "Equilíbrio de Nash.md" (a extensão .md é adicionada automaticamente se faltar).',
            },
            content: {
              type: 'STRING',
              description: 'Conteúdo em Markdown da nota, no estilo Zettelkasten das notas já existentes em Conhecimento/.',
            },
          },
          required: ['filename', 'content'],
        },
      },
      {
        name: 'run_script',
        description:
          'Executa um comando de uma lista fechada de permissões: `git log|status|diff|show ...` (somente leitura) ou `node <script.js> ...` com o script dentro de corpo/scripts/. Qualquer outro comando é recusado.',
        parameters: {
          type: 'OBJECT',
          properties: {
            command: { type: 'STRING', description: 'Ex: "git log --oneline -5" ou "node analise-querer.js".' },
          },
          required: ['command'],
        },
      },
      {
        name: 'delete_note',
        description:
          'Apaga um arquivo .md, mas SÓ dentro de Brian/Diário/Conversas/raw/ — nenhum outro lugar do vault. Use exclusivamente ao aplicar a skill consolidar-memoria-brian, depois de já ter extraído (e escrito) o que vale da entrada bruta.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: {
              type: 'STRING',
              description: 'Nome ou caminho do arquivo dentro de Diário/Conversas/raw/, ex: "2026-07-12 - conversa X.md".',
            },
          },
          required: ['path'],
        },
      },
    ],
  },
];

// Cerebras / API compatível com OpenAI (chat completions `tools`).
const OPENAI_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'read_note',
      description:
        'Lê uma nota .md existente dentro do vault de identidade Brian/. Use caminho relativo a partir de Brian/, ex: "Identidade/Interesses.md".',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Caminho do arquivo .md relativo a Brian/, ex: "Identidade/Interesses.md".',
          },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_note',
      description:
        'Cria, sobrescreve ou edita (ler o conteúdo atual com read_note, escrever a versão modificada) uma nota .md em qualquer lugar dentro do vault Brian/ — ex: "Identidade/Interesses.md", "Sensações/2026-07-12 - título.md", "Diário/Exploração autônoma/reflexão.md". Não é possível escrever fora de Brian/.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Caminho do arquivo .md relativo a Brian/, ex: "Sensações/2026-07-12 - título curto.md" (a extensão .md é adicionada automaticamente se faltar).',
          },
          content: {
            type: 'string',
            description: 'Conteúdo em Markdown da nota.',
          },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_notes',
      description:
        'Busca full-text (todos os termos precisam aparecer, sem diferenciar maiúsculas) em todas as notas .md do vault Brian/. Use ANTES de write_note pra checar se já existe algo sobre o tema, ou quando precisar achar uma nota sem saber o caminho exato.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Termos de busca separados por espaço, ex: "apego decaimento sentimento".',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_knowledge_note',
      description:
        'Cria (ou sobrescreve) uma nota atômica de conhecimento permanente dentro de Brian/Conhecimento/ (nunca em subpastas). Use no estilo Zettelkasten: um conceito por nota, wikilinks [[Assim]] para notas relacionadas, seção final "Relacionadas: ...". Usada pelo ciclo de estudo estruturado, não para reflexões soltas (essas vão em write_note).',
      parameters: {
        type: 'object',
        properties: {
          filename: {
            type: 'string',
            description: 'Nome do arquivo, sem caminho, ex: "Equilíbrio de Nash.md" (a extensão .md é adicionada automaticamente se faltar).',
          },
          content: {
            type: 'string',
            description: 'Conteúdo em Markdown da nota, no estilo Zettelkasten das notas já existentes em Conhecimento/.',
          },
        },
        required: ['filename', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_script',
      description:
        'Executa um comando de uma lista fechada de permissões: `git log|status|diff|show ...` (somente leitura) ou `node <script.js> ...` com o script dentro de corpo/scripts/. Qualquer outro comando é recusado.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Ex: "git log --oneline -5" ou "node analise-querer.js".' },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_note',
      description:
        'Apaga um arquivo .md, mas SÓ dentro de Brian/Diário/Conversas/raw/ — nenhum outro lugar do vault. Use exclusivamente ao aplicar a skill consolidar-memoria-brian, depois de já ter extraído (e escrito) o que vale da entrada bruta.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Nome ou caminho do arquivo dentro de Diário/Conversas/raw/, ex: "2026-07-12 - conversa X.md".',
          },
        },
        required: ['path'],
      },
    },
  },
];

/**
 * Executa uma ferramenta pelo nome, com toda a validação de segurança, e
 * audita a chamada (aceita ou rejeitada) em `tool-use.log`.
 * @param {string} name - "read_note", "write_note", "delete_note", "run_script", "fetch_url" ou "web_search"
 * @param {object} args - argumentos crus vindos do modelo
 * @param {string} engineLabel - proveniência (ex: "Cerebras (GPT-OSS 120B)")
 * @returns {Promise<{ok: boolean, message: string}>}
 */
async function executeTool(name, args, engineLabel) {
  const safeArgs = args && typeof args === 'object' ? args : {};
  let result;

  if (name === 'read_note') {
    result = readNote(safeArgs.path);
  } else if (name === 'search_notes') {
    result = searchNotes(safeArgs.query);
  } else if (name === 'write_note') {
    result = await writeNote(safeArgs.path, safeArgs.content, engineLabel);
  } else if (name === 'write_knowledge_note') {
    result = await writeKnowledgeNote(safeArgs.filename, safeArgs.content, engineLabel);
  } else if (name === 'delete_note') {
    result = deleteNote(safeArgs.path, engineLabel);
  } else if (name === 'run_script') {
    result = await runScript(safeArgs.command);
  } else if (name === 'fetch_url') {
    result = await fetchUrl(safeArgs.url);
  } else if (name === 'web_search') {
    result = await webSearch(safeArgs.query);
  } else {
    result = { ok: false, message: `Ferramenta desconhecida: "${name}".` };
  }

  auditLog(engineLabel, name, safeArgs, result.ok ? 'ok' : `rejeitado: ${result.message}`);
  return result;
}

module.exports = {
  BRIAN_DIR,
  EXPLORACAO_DIR,
  CONHECIMENTO_DIR,
  CONVERSAS_RAW_DIR,
  GEMINI_TOOLS,
  OPENAI_TOOLS,
  executeTool,
  // exportado só pra teste/inspeção; uso normal deve passar por executeTool
  _internal: { readNote, writeNote, writeKnowledgeNote, deleteNote, searchNotes, isInsideDir },
};
