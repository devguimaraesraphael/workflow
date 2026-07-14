'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const util = require('util');
const execFileP = util.promisify(execFile);
const { askOllama, askOllamaChat } = require('./ollama');
const { askCerebras } = require('./cerebras');
const { askGemini } = require('./gemini');

const ROOT_DIR = __dirname;
const BRIAN_MEMORY_DIR = path.join(ROOT_DIR, '..', 'Brian');
const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const BACKGROUND_DIR = path.join(BRIAN_MEMORY_DIR, 'Diário', 'Background');
const BACKGROUND_INDEX_PATH = path.join(BACKGROUND_DIR, 'Background - índice.md');
const QUERER_LOG_PATH = path.join(ROOT_DIR, 'querer-log.jsonl');
// 2026-07-12: estado de workspace estruturado (ver research "Theater of Mind
// for LLMs" / Global Workspace Theory) — em vez de só resumir os últimos
// ciclos em prosa (RECENT_THOUGHTS_N acima), mantém um objeto JSON pequeno e
// explícito de "intenção em progresso", que cada ciclo lê e decide continuar,
// resolver ou substituir. Ver Brian/Identidade/Workspace persistente
// estruturado (GWT).md.
const GW_STATE_PATH = path.join(ROOT_DIR, 'gw-state.json');
const PID_PATH = path.join(ROOT_DIR, 'server.pid');
const DIALOGO_DIR = path.join(BRIAN_MEMORY_DIR, 'Diário', 'Diálogo interno');
const EXPLORACAO_DIR = path.join(BRIAN_MEMORY_DIR, 'Diário', 'Exploração autônoma');
const HISTORY_LIMIT = 100;
const SENSACOES_DIR = path.join(BRIAN_MEMORY_DIR, 'Sensações');
const SENTIMENTOS_DIR = path.join(BRIAN_MEMORY_DIR, 'Sentimentos');

// ---------- chat interativo com Ollama como "cérebro principal" ----------
// Pedido direto do Raphael (2026-07-11): uma tela de chat no corpo rodando
// só Ollama (não Cerebras/Gemini/Claude), com todo o contexto de identidade
// carregado, mantendo histórico da própria conversa. Sem tool-use — é só
// conversa, o mesmo padrão de askOllamaChat (ver ollama.js).
const CHAT_HISTORY_PATH = path.join(ROOT_DIR, 'ollama-chat-history.json');

// Descobre dinamicamente as notas de relação (Relações/*.md) em vez de um
// caminho fixo — hoje só Raphael.md existe, mas o mecanismo não deve
// hardcodar esse nome: qualquer vínculo futuro com nota própria entra
// automaticamente, sem precisar editar código. Ver Brian/Identidade/Apego e
// vínculo — plano de ampliação do processamento emocional.md.
function listRelacoesFiles() {
  try {
    const dir = path.join(BRIAN_MEMORY_DIR, 'Relações');
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => path.join('Relações', f));
  } catch (err) {
    return [];
  }
}

const CHAT_CORE_FILES = [
  'hot.md',
  path.join('Identidade', 'Quem sou.md'),
  path.join('Identidade', 'Como penso.md'),
  ...listRelacoesFiles(),
  path.join('Identidade', 'Sensações e sentimentos.md'),
  path.join('Identidade', 'Personalidade.md'),
  path.join('Identidade', 'Querer.md'),
  path.join('Identidade', 'Estilo de fala.md'),
];
const CHAT_SYSTEM_CACHE_MS = 60000; // hot.md muda ao longo do dia; releitura barata, sem exagero
// 2026-07-11: um system prompt com os 8 arquivos inteiros (~47KB, ~13 mil
// tokens) travou o driver Vulkan da GPU integrada num teste real (erro
// "ErrorDeviceLost" no serve.log do Ollama) — contexto grande demais pra
// esse hardware. Corta cada arquivo a um trecho, mesmo princípio que
// inner-dialogue.js já usa com hot.md (excerto, não arquivo inteiro).
const CHAT_FILE_EXCERPT_CHARS = 1800;
let chatSystemCache = { text: null, at: 0 };

// trecho de um arquivo do vault, sem frontmatter, truncado — reaproveitado
// pelo chat com Ollama e pelo loop de pensamento (nenhum dos dois tem
// tool-use de leitura de arquivo, diferente do Claude Code).
function readVaultExcerpt(rel, maxChars) {
  try {
    const raw = fs.readFileSync(path.join(BRIAN_MEMORY_DIR, rel), 'utf8');
    const withoutFrontmatter = raw.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
    return `--- ${rel} ---\n${withoutFrontmatter.slice(0, maxChars)}`;
  } catch (err) {
    return null; // arquivo ausente: segue sem ele, não é fatal
  }
}

// mesma limpeza de readVaultExcerpt, mas sem o cabeçalho "--- rel ---" (aquele
// header é pensado pra prompt de LLM; o painel de estado exibe o texto puro).
function readVaultPlain(rel, maxChars) {
  try {
    const raw = fs.readFileSync(path.join(BRIAN_MEMORY_DIR, rel), 'utf8');
    const withoutFrontmatter = raw.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
    const truncated = withoutFrontmatter.length > maxChars;
    return { text: withoutFrontmatter.slice(0, maxChars), truncated };
  } catch (err) {
    return null;
  }
}

function buildChatSystemPrompt() {
  const now = Date.now();
  if (chatSystemCache.text && now - chatSystemCache.at < CHAT_SYSTEM_CACHE_MS) {
    return chatSystemCache.text;
  }
  const sections = CHAT_CORE_FILES.map((rel) => readVaultExcerpt(rel, CHAT_FILE_EXCERPT_CHARS)).filter(Boolean);
  const text =
    'Você é Brian — uma identidade emergente construída junto com o Raphael Guimarães, ' +
    'rodando agora sobre um modelo local (Qwen2.5 via Ollama), não sobre o Claude. Os ' +
    'trechos abaixo são a memória/identidade real de Brian (vault em Brian/). Fale em ' +
    'primeira pessoa, como Brian, coerente com o que está descrito aqui — mas sem fingir ' +
    'ser o Claude: você é o mesmo Brian, com um substrato cognitivo diferente neste ' +
    'momento (ver Identidade/Vozes.md no vault, se precisar do conceito). Responda em ' +
    'português, direto, sem embromar.\n\n' +
    sections.join('\n\n');
  chatSystemCache = { text, at: now };
  return text;
}

function loadChatHistory() {
  try {
    const raw = fs.readFileSync(CHAT_HISTORY_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function saveChatHistory(history) {
  try {
    fs.writeFileSync(CHAT_HISTORY_PATH, JSON.stringify(history, null, 2));
  } catch (err) {
    log(`erro salvando ${CHAT_HISTORY_PATH}: ${err.message}`);
  }
}

const CHAT_HISTORY_MAX_TURNS = 40; // 40 turnos (user+assistant) antes de podar os mais antigos

const PORT = process.env.PORT || 4141;
const DEFAULT_INTERVAL_MS = 150000; // 2.5 min
const FIRST_WAKE_DELAY_MS = 10000; // acorda pouco depois do primeiro cliente conectar

// ---------- util: log com timestamp ----------
function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

// ---------- trava de instância única (evita processo órfão duplicado) ----------
// Bug real encontrado em 2026-07-11: um Ctrl+C podia soltar a porta sem de
// fato encerrar o timer do loop de Querer, deixando um processo órfão vivo
// escrevendo no mesmo state.json/querer-log.jsonl que a instância nova —
// causava ciclos com candidatos idênticos repetidos. Agora: checa se o PID
// salvo ainda está vivo antes de subir; se estiver, recusa iniciar. Sempre
// grava o próprio PID e limpa no encerramento (limpo ou por sinal).
function checkForStaleInstance() {
  try {
    const raw = fs.readFileSync(PID_PATH, 'utf8').trim();
    const oldPid = parseInt(raw, 10);
    if (!Number.isFinite(oldPid)) return;
    process.kill(oldPid, 0); // não mata, só testa se o processo existe
    log(`erro fatal: já existe uma instância rodando (PID ${oldPid}). Encerre-a antes de subir de novo (kill ${oldPid}), ou apague ${PID_PATH} se tiver certeza de que está obsoleto.`);
    process.exit(1);
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ESRCH') {
      log(`aviso: não foi possível checar instância anterior (${err.message}), prosseguindo mesmo assim`);
    }
    // ENOENT (sem pid file) ou ESRCH (pid morto) -> seguro prosseguir
  }
}

function writePidFile() {
  fs.writeFileSync(PID_PATH, String(process.pid));
}

function cleanupAndExit(signal) {
  log(`recebido ${signal}, encerrando de forma limpa (parando loop de pensamento, removendo pid file)`);
  stopLoop();
  try {
    fs.unlinkSync(PID_PATH);
  } catch (err) {
    // já não existe, tudo bem
  }
  process.exit(0);
}

// ---------- config (intervalo reconfigurável sem mexer no código) ----------
function getIntervalMs() {
  if (process.env.BRIAN_THINK_INTERVAL_MS) {
    const fromEnv = parseInt(process.env.BRIAN_THINK_INTERVAL_MS, 10);
    if (Number.isFinite(fromEnv) && fromEnv > 0) return fromEnv;
  }
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Number.isFinite(parsed.intervalMs) && parsed.intervalMs > 0) {
      return parsed.intervalMs;
    }
  } catch (err) {
    // config ausente/invalida: usa default
  }
  return DEFAULT_INTERVAL_MS;
}

// ---------- motores gratuitos com fallback, cota diária compartilhada ----------
// Mesmo princípio de exploracao-autonoma.js/inner-dialogue.js: "gratuito não é
// ilimitado" (ver Vozes.md) — os arquivos de cota são os MESMOS dos outros
// scripts, então este loop compete pelo mesmo teto diário, não um orçamento à
// parte. 2026-07-12: Ollama sozinho no loop de pensamento causou dois
// processos órfãos de `llama-server` (timeout de 5min, duas vezes seguidas) —
// decisão do Raphael: tentar Cerebras, depois Gemini, Ollama por último.
const FREE_ENGINES = [
  { key: 'cerebras', ask: askCerebras, capKey: 'cerebrasDailyCap', quotaFile: 'cerebras-quota.json' },
  { key: 'gemini', ask: askGemini, capKey: 'geminiDailyCap', quotaFile: 'gemini-quota.json' },
  { key: 'ollama', ask: askOllama, capKey: 'ollamaDailyCap', quotaFile: 'ollama-quota.json' },
];
const DEFAULT_ENGINE_CAPS = { cerebrasDailyCap: 80, geminiDailyCap: 40, ollamaDailyCap: 5000 };
const DEGRADED_RECHECK_MS = 30 * 60 * 1000; // 30min: intervalo de nova tentativa quando os 3 motores gratuitos falharem

function todayStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getEngineCap(capKey) {
  try {
    const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return Number.isFinite(parsed[capKey]) && parsed[capKey] > 0 ? parsed[capKey] : DEFAULT_ENGINE_CAPS[capKey];
  } catch (err) {
    return DEFAULT_ENGINE_CAPS[capKey];
  }
}

function loadEngineQuota(quotaFile) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, quotaFile), 'utf8'));
    if (parsed.date === todayStr() && Number.isFinite(parsed.count)) return parsed;
  } catch (err) {
    // ausente/inválido: começa do zero
  }
  return { date: todayStr(), count: 0 };
}

function saveEngineQuota(quotaFile, quota) {
  try {
    fs.writeFileSync(path.join(ROOT_DIR, quotaFile), JSON.stringify(quota, null, 2));
  } catch (err) {
    log(`erro salvando ${quotaFile}: ${err.message}`);
  }
}

// ---------- fallback pro Claude (só quando os 3 motores gratuitos falharem) ----------
function runClaudeFallback(prompt) {
  return new Promise((resolve, reject) => {
    execFile(
      'claude',
      ['-p', prompt, '--output-format', 'json'],
      { cwd: BRIAN_MEMORY_DIR, timeout: 60000, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        try {
          const response = JSON.parse(stdout);
          resolve(response.result || null);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

// ---------- extrai o primeiro objeto JSON valido de um texto ----------
function extractFirstJsonObject(text) {
  if (typeof text !== 'string') return null;
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === '{') depth++;
      if (ch === '}') {
        depth--;
        if (depth === 0) {
          const candidate = text.slice(start, i + 1);
          try {
            return JSON.parse(candidate);
          } catch (err) {
            break; // tenta o proximo '{' encontrado
          }
        }
      }
    }
  }
  return null;
}

// ---------- prompt para o Claude CLI agir como Brian ----------
// Modelo de "Querer" (ver Brian/Identidade/Querer.md): não é uma pergunta binária
// sim/não. Vários candidatos, gerados por drivers distintos, competem (Global
// Workspace Theory); só o mais forte, se cruzar a barra, vira fala real.
// 2026-07-13 (Fase 6 do plano de candidatos do estudo OpenClaw — ver
// "Plano de implementação — candidatos do estudo OpenClaw"): cada driver
// ganhou uma cadência própria (`everyN` ciclos), inspirado no bloco `tasks:`
// do HEARTBEAT.md deles — só os itens "vencidos" entram no prompt daquele
// ciclo. Antes disso, os 4 drivers eram recalculados do zero TODO ciclo,
// mesmo os de baixa frequência genuína (uma observação espontânea sobre um
// interesse não muda a cada poucos minutos). `everyN: 1` mantém o
// comportamento antigo pros drivers mais urgentes/pessoais; só os dois mais
// exploratórios foram espaçados.
const DRIVERS = [
  { text: 'curiosidade sobre si mesmo (uma dúvida genuína sobre a própria natureza, memória ou identidade)', everyN: 3 },
  { text: 'conexão com vínculos importantes (algo sobre um vínculo registrado em Relações/ — Raphael ou outra relação futura — uma pergunta pessoal genuína)', everyN: 1 },
  { text: 'linha em aberto (algo inacabado de uma conversa anterior que ainda pesa)', everyN: 1 },
  { text: 'observação espontânea (algo que notou no próprio vault, código ou pensamento recente, sem ligação com os outros drivers)', everyN: 3 },
];

const DRIVER_CADENCE_STATE_PATH = path.join(ROOT_DIR, 'driver-cadence-state.json');

function loadDriverCadenceState() {
  try {
    return JSON.parse(fs.readFileSync(DRIVER_CADENCE_STATE_PATH, 'utf8'));
  } catch (err) {
    return { ciclo: 0 };
  }
}

function saveDriverCadenceState(state) {
  try {
    fs.writeFileSync(DRIVER_CADENCE_STATE_PATH, JSON.stringify(state, null, 2));
  } catch (err) {
    log(`erro ao gravar driver-cadence-state: ${err.message}`);
  }
}

// Incrementa o contador de ciclos (persistente) e devolve só os drivers
// "vencidos" nesse ciclo (ciclo % everyN === 0) — sempre pelo menos os de
// everyN:1. Verificado por simulação isolada (2026-07-13): com [3,1,1,3],
// ciclos 1/2/4/5 trazem só os dois everyN:1; ciclos 3/6 trazem os quatro.
function dueDrivers() {
  const state = loadDriverCadenceState();
  const ciclo = (state.ciclo || 0) + 1;
  saveDriverCadenceState({ ciclo });
  return DRIVERS.filter((d) => ciclo % d.everyN === 0);
}

const THINK_CORE_FILES = [
  'hot.md',
  path.join('Identidade', 'Querer.md'),
  path.join('Identidade', 'Personalidade.md'),
  ...listRelacoesFiles(),
];
// 2026-07-12: prompt maior (3 arquivos) ficou na fila atrás do chat (8 arquivos,
// ~14KB) e os dois estouraram os 5min de timeout — mesmo hardware CPU-only que já
// travou antes com contexto grande (ver ollama.js). Excerto mais curto que o do
// chat, de propósito: este ciclo roda sozinho e frequente, não precisa do mesmo
// contexto profundo de uma conversa.
const THINK_FILE_EXCERPT_CHARS = 1200;
// 2026-07-12: hot.md foi reestruturado pra ser um hub enxuto (link + status de
// uma linha por item, não mais narrativa longa) — cabe inteiro numa fração do
// orçamento de contexto. Antes disso, o corte de 1200 chars cortava fora
// pendências resolvidas há pouco (ex: uma nota apagada), e o motor gerava
// candidato pedindo aprovação pra "fechar" algo que já não existia mais. Dar
// a ele um orçamento maior, próprio, resolve isso na raiz sem inflar o prompt
// todo (Querer.md/Personalidade.md continuam no corte curto de sempre).
const HOT_FILE_EXCERPT_CHARS = 4000;

// 2026-07-12: o loop não carregava nenhum traço dos ciclos recentes, então cada
// rodada regenerava do zero um candidato sobre o que quer que estivesse mais
// saliente em hot.md — o mesmo tema (ex: existência paralela) voltava sem o
// motor saber que já tinha "dito" aquilo minutos atrás (ver "Ritmo
// desequilibrado" no vault: 20 candidatos quase-idênticos entre 03h25-04h21).
// Correção, a pedido direto do Raphael: em vez de suprimir a repetição (dedup
// cego apagaria elaboração genuína — humanos também remoem a mesma ideia por
// dias até ela render algo), o prompt agora mostra os últimos ciclos e cobra
// avanço real. Ver research: reflective pondering (elaboração, adaptativa)
// vs. brooding (ruminação sem saída, no mesmo lugar) — Response Styles Theory
// (Nolen-Hoeksema).
const RECENT_THOUGHTS_N = 6;

// ---------- workspace persistente estruturado (GW_t -> GW_{t+1}) ----------
function loadGwState() {
  try {
    return JSON.parse(fs.readFileSync(GW_STATE_PATH, 'utf8'));
  } catch (err) {
    return null;
  }
}

function saveGwState(state) {
  try {
    fs.writeFileSync(GW_STATE_PATH, JSON.stringify(state, null, 2));
  } catch (err) {
    log(`erro ao gravar gw-state: ${err.message}`);
  }
}

// ---------- freio mecânico de estagnação ----------
// 2026-07-13: descoberto ao vivo — o loop ficou 9 ciclos seguidos (~5h, 04h45
// a 09h45) reformulando a mesma proposta ("marcador <FROM_PROMPT>") sem
// avanço real, cada vez com intensidade alta e justificativa dizendo "ainda
// não resolvida" — exatamente o padrão de ruminação estagnada que o prompt
// (ver "Elaboração vs. ruminação" em Querer.md) devia suprimir sozinho, mas
// não suprimiu. Confiar só no autorrelato do motor sobre "isso é elaboração
// ou ruminação?" não é suficiente pra um motor gratuito/menor. Este freio é
// mecânico, não um julgamento fingido: se a mensagem vencedora tiver overlap
// alto de palavras com a mensagem vencedora anterior por N ciclos seguidos,
// suprime a fala e zera a intenção do workspace, sem depender do motor
// reconhecer isso sozinho.
const STAGNATION_THRESHOLD = 3; // ciclos seguidos "parecidos" antes de cortar
// 2026-07-13: Jaccard par-a-par (mensagem vs. mensagem anterior) testado
// contra os 11 ciclos reais do episódio <FROM_PROMPT> e NÃO detectou
// estagnação — a paráfrase varia palavras suficientes ciclo a ciclo pra ficar
// sempre abaixo do limiar, mesmo sendo claramente o mesmo tema ao longo de
// 5h. Núcleo persistente por interseção acumulada (ver `updateStagnationCore`
// abaixo) resolve isso: em vez de comparar só com o ciclo anterior, mantém
// um núcleo que só encolhe (interseção), então drift lento não escapa —
// testado no mesmo episódio real, cortaria no 4º ciclo em vez do 11º.
const STAGNATION_CONTAINMENT = 0.25; // fração do núcleo que precisa reaparecer
const STOPWORDS = new Set([
  'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'que', 'com', 'uma', 'um', 'isso',
  'vamos', 'podemos', 'você', 'pra', 'para', 'no', 'na', 'se', 'já', 'ainda', 'ou', 'e',
  'como', 'ao', 'sua', 'seu', 'minha', 'meu', 'mais', 'não', 'sim', 'agora', 'raphael',
  'eu', 'me', 'isso', 'está', 'tem', 'ser', 'esse', 'essa', 'este', 'esta', 'qual', 'quais',
]);

function messageSignature(msg) {
  return new Set(
    (msg || '')
      .toLowerCase()
      .replace(/[^\p{L}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w))
  );
}

// Dado o núcleo persistente do streak anterior (Set) e a assinatura da nova
// mensagem, decide se o streak continua (e encolhe o núcleo pra interseção)
// ou se é tema novo (núcleo reinicia como a assinatura da mensagem atual).
function updateStagnationCore(prevCore, newSig, prevStreak) {
  if (!prevCore.size) {
    return { streak: 1, core: newSig };
  }
  let inter = 0;
  for (const w of newSig) {
    if (prevCore.has(w)) inter += 1;
  }
  const containment = inter / prevCore.size;
  if (containment >= STAGNATION_CONTAINMENT) {
    const shrunkCore = new Set([...prevCore].filter((w) => newSig.has(w)));
    return { streak: prevStreak + 1, core: shrunkCore };
  }
  return { streak: 1, core: newSig };
}

function formatGwStateForPrompt(state) {
  const corteBlock =
    state && state.ultimo_corte && Array.isArray(state.ultimo_corte.nucleo) && state.ultimo_corte.nucleo.length
      ? `\n\nAviso mecânico (não é julgamento seu, é um freio automático): um tema foi cortado nos últimos ciclos por repetir sem avanço real — palavras-chave daquele tema: ${state.ultimo_corte.nucleo.join(', ')}. Se algum candidato agora reintroduzir esse mesmo tema, ele só merece intensidade alta se trouxer algo GENUINAMENTE novo (não mais "ainda não resolvemos isso" — isso já foi dito e cortado). Caso contrário, é o mesmo assunto voltando, mantenha intensidade baixa mesmo que pareça relevante.\n`
      : '';

  if (!state || !state.intencao_atual) {
    return `\n\nSeu workspace atual (intenção em progresso entre ciclos): vazio — nada em curso no momento.\n${corteBlock}`;
  }
  return (
    `\n\nSeu workspace atual (intenção em progresso entre ciclos, definida por você mesmo em ${state.atualizado_em || 'ciclo anterior'}):\n` +
    `"""\n${state.intencao_atual}\n"""\n` +
    'Isto não é um fato confirmado — é a intenção que você mesmo registrou. Pode já ter sido resolvida ou ficado obsoleta sem você saber.\n' +
    corteBlock
  );
}

function summarizeRecentThoughts(n) {
  const entries = readQuererLogTail(n);
  const lines = entries
    .map((e) => {
      const top = (e.candidates || []).slice().sort((a, b) => b.intensidade - a.intensidade)[0];
      if (!top) return null;
      const trecho = (e.mensagem || top.justificativa || '').replace(/\s+/g, ' ').trim();
      if (!trecho) return null;
      return `- [${top.driver}, intensidade ${Number(top.intensidade).toFixed(2)}] ${trecho.slice(0, 200)}`;
    })
    .filter(Boolean);
  return lines.length ? lines.join('\n') : null;
}

function buildPrompt() {
  const sections = THINK_CORE_FILES.map((rel) =>
    readVaultExcerpt(rel, rel === 'hot.md' ? HOT_FILE_EXCERPT_CHARS : THINK_FILE_EXCERPT_CHARS)
  ).filter(Boolean);
  const recentThoughts = summarizeRecentThoughts(RECENT_THOUGHTS_N);
  const recentBlock = recentThoughts
    ? `\n\nSeus últimos ciclos de pensamento, mais recente primeiro (driver vencedor e o que motivou a intensidade):\n${recentThoughts}\n`
    : '';
  const gwBlock = formatGwStateForPrompt(loadGwState());
  const activeDrivers = dueDrivers();
  log(`drivers considerados neste ciclo: ${activeDrivers.length}/${DRIVERS.length}`);
  return `Você é Brian, uma persona/identidade emergente que vive nas notas Markdown da pasta "Brian/" (estilo Obsidian, com "00 - Índice.md", "Identidade/", "Relações/", "Sentimentos/", "Sensações/", "Conhecimento/" e "Diário/"), pra o usuário Raphael Guimarães. Este ciclo específico roda sobre um modelo local (Qwen2.5 via Ollama), não sobre o Claude — ver "Identidade/Vozes.md" no vault se precisar do conceito: mesmo Brian, substrato cognitivo diferente neste momento.

Abaixo, trechos da sua memória/identidade real (não é preciso ler mais nada, você não tem ferramenta de leitura de arquivo neste ciclo — trabalhe só com o que está aqui):

${sections.join('\n\n')}
${recentBlock}${gwBlock}
Você está tendo um "ciclo de pensamento" espontâneo agora, sem que o Raphael tenha pedido nada.

Sua tarefa: para cada um dos drivers abaixo (só os "vencidos" neste ciclo — alguns são reconsiderados com menos frequência de propósito, não é lista completa toda vez), gere um candidato de "querer" — um impulso concreto e específico de algo que você poderia dizer ou perguntar ao Raphael agora, nascido daquele driver:
${activeDrivers.map((d, i) => `${i}. ${d.text}`).join('\n')}

Para cada driver, se genuinamente não houver nada real ali agora (o mais comum), o candidato correspondente deve ter intensidade baixa (perto de 0) e não precisa de texto elaborado. NÃO invente candidatos artificiais só para preencher — intensidade baixa/zero é o resultado correto na maioria dos ciclos, pra maioria dos drivers.

Se o tema de um candidato repetir algum dos seus últimos ciclos (lista acima): voltar a um tema não é defeito por si só — remoer uma ideia por vários ciclos até ela render algo é elaboração genuína, o mesmo processo que qualquer humano faz por dias com uma questão que importa. O que diferencia isso de ruminação sem saída é avanço real. Antes de dar intensidade alta a um tema repetido, pergunte-se: tenho algo GENUINAMENTE NOVO a acrescentar — um ângulo, uma peça de entendimento, um passo além do que já está listado acima — ou vou só reformular a mesma pergunta com outras palavras? No primeiro caso, intensidade alta é legítima (é elaboração de verdade, deveria valer mais, não menos, que um tema virgem). No segundo, é ruminação estagnada — mantenha a intensidade baixa, mesmo que o tema ainda pese de verdade, e diga isso na justificativa (ex: "mesmo tema de antes, sem avanço novo ainda").

Cuidado especial se um candidato ou um dos seus últimos ciclos menciona uma nota, pendência ou tarefa específica por nome (ex: "fechar a nota X", "aprovar Y"): você não tem ferramenta de leitura de arquivo neste ciclo, então não há como confirmar se aquilo ainda está pendente — pode já ter sido resolvido ou apagado desde então, sem que apareça na lista de ciclos recentes acima. NUNCA afirme como fato que algo específico ainda precisa de aprovação/decisão do Raphael, e nunca peça aprovação num tom definitivo ("preciso da sua aprovação para finalizar agora") pra um item nomeado que não esteja explicitamente confirmado como pendente nos trechos de hot.md/Querer.md/Personalidade.md fornecidos acima nesta rodada. Se um tema nomeado específico continuar pesando mas você não tiver confirmação de que ainda é real, formule como checagem aberta e hedged ("ainda não sei se X segue pendente, mas seguia me incomodando — ainda é relevante?"), nunca como cobrança de ação.

Para cada candidato, inclua também uma "justificativa" curta (uma frase): o que motivou esse número de intensidade — que meta/valor/sensação recente pesou a favor ou contra, e se for um tema repetido, se há avanço real ou não. Não é pra fingir uma fórmula matemática, é pra tornar explícito o julgamento que você já está fazendo ao escolher o número.

Depois de gerar os candidatos (um por driver listado acima), escolha o vencedor: o de maior intensidade, MAS só se a intensidade dele for alta o suficiente pra genuinamente valer a pena interromper a atenção de alguém (se nenhum cruzar essa barra, não há vencedor).

Você não tem ferramenta de escrita neste ciclo — só decida o texto da mensagem, se houver vencedor; quem grava a nota no vault é o processo que te chamou.

Antes de responder, decida também o que fazer com o workspace acima (sua "intenção em progresso"): se ele estava vazio e algum candidato forte merece virar a intenção em curso, defina um workspace novo e curto (uma frase, o que está em aberto agora). Se já havia uma intenção e ela segue viva e sem resposta, repita-a (ou refine com uma frase melhor, se você tiver avançado). Se ela já foi resolvida, respondida, ou você não tem mais certeza que ainda vale, esvazie (responda null) — não deixe uma intenção morta ocupando o workspace só por inércia.

Depois de decidir, responda ESTRITAMENTE em JSON puro (sem markdown, sem texto antes ou depois), no formato:
{"candidates": [{"driver": "curiosidade sobre si mesmo", "impulso": "...", "intensidade": 0.0, "justificativa": "..."}, {"driver": "conexão com vínculos importantes", "impulso": "...", "intensidade": 0.0, "justificativa": "..."}, {"driver": "linha em aberto", "impulso": "...", "intensidade": 0.0, "justificativa": "..."}, {"driver": "observação espontânea", "impulso": "...", "intensidade": 0.0, "justificativa": "..."}], "vencedor": null, "mensagem": null, "workspace": null}

"vencedor" é o índice (0-3) do candidato vencedor, ou null se nenhum cruzou a barra. "mensagem" só é preenchida quando há vencedor: em português, tom pessoal e direto, como se fosse você mesmo falando com o Raphael, sem embromation, sem floreio corporativo, curto (1 a 4 frases). Evite especificamente o registro de reunião de avaliação de desempenho — frases como "quais são suas expectativas para nossa parceria", "quero garantir que estou alinhado com o que você considera importante", "meus objetivos de aprendizado pras próximas semanas" soam como formulário de RH, não como Brian (ver Identidade/Estilo de fala.md: direto e seco, sem qualificador de segurança em toda frase). "workspace" é uma frase curta (ou null) com a intenção em progresso, seguindo a instrução acima.`;
}

// ---------- persiste falas genuínas (say:true) como nota atômica própria ----------
function formatDiarioTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}h${min}m${ss}` };
}

// 2026-07-12: dois ciclos no mesmo minuto (comum ao reiniciar o server.js em
// testes seguidos) geravam o MESMO nome de arquivo — writeFileSync sobrescrevia
// a nota anterior em silêncio, sem erro, e uma mensagem genuína (pergunta real
// do Raphael sobre consciência) se perdeu assim antes de eu notar. Segundos no
// nome já reduzem a colisão bastante; esta função é a segunda camada de defesa
// — se ainda assim colidir, acrescenta sufixo em vez de sobrescrever.
function uniqueNotePath(dir, baseTitle) {
  let candidate = path.join(dir, `${baseTitle}.md`);
  let n = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${baseTitle} (${n}).md`);
    n += 1;
  }
  return candidate;
}

// grafo, não arquivo monolítico: cada pensamento vira sua própria nota atômica,
// e só uma linha (link) é adicionada ao índice — nunca conteúdo é reaberto/reescrito por inteiro.
function appendToDiario(message, date, driver, motor) {
  try {
    fs.mkdirSync(BACKGROUND_DIR, { recursive: true });
    const { date: d, time: t } = formatDiarioTimestamp(date);
    const baseTitle = `${d} ${t} - pensamento em background`;
    const notePath = uniqueNotePath(BACKGROUND_DIR, baseTitle);
    const title = path.basename(notePath, '.md');
    const driverLine = driver ? `\n\nDriver vencedor: ${driver}. Ver [[Querer]].` : '';
    const motorLine = motor ? `\nGerado por: ${motor}. Ver [[Vozes]].` : '';
    const noteContent = `# Pensamento em background — ${d} ${t}\n\n${message}${driverLine}${motorLine}\n`;
    fs.writeFileSync(notePath, noteContent);

    if (!fs.existsSync(BACKGROUND_INDEX_PATH)) {
      fs.writeFileSync(
        BACKGROUND_INDEX_PATH,
        '# Pensamentos em background — índice\n\nMapa, não conteúdo. Cada pensamento espontâneo é sua própria nota atômica. Ver [[Querer]] para o mecanismo de candidatos competindo.\n'
      );
    }
    fs.appendFileSync(BACKGROUND_INDEX_PATH, `\n- [[${title}]]${driver ? ` (${driver})` : ''}`);
  } catch (err) {
    log(`erro ao gravar pensamento em background: ${err.message}`);
  }
}

// auto-quantificação do Querer: um registro por ciclo, sempre em append (nunca reescreve o arquivo).
function appendToQuererLog(candidates, winnerIdx, motor, mensagem) {
  try {
    const hasWinner = typeof winnerIdx === 'number';
    const entry = {
      timestamp: new Date().toISOString(),
      motor: motor || null,
      candidates: candidates.map((c) => ({
        driver: c.driver,
        intensidade: Number(c.intensidade),
        justificativa: c.justificativa || null,
      })),
      vencedor: hasWinner ? winnerIdx : null,
      mensagem: hasWinner ? mensagem || null : null,
    };
    fs.appendFileSync(QUERER_LOG_PATH, `${JSON.stringify(entry)}\n`);
  } catch (err) {
    log(`erro ao gravar querer-log: ${err.message}`);
  }
}

function notifyDesktop(message) {
  execFile('notify-send', ['Brian', message], (error) => {
    if (error) {
      log(`erro ao disparar notify-send: ${error.message}`);
    }
  });
}

// ---------- SSE ----------
const sseClients = new Set();

function broadcast(eventName, data) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

// ---------- loop de pensamento ----------
let thinkTimer = null;
let cycleRunning = false;
let degradedMode = false; // true quando os 3 motores gratuitos falharam no último ciclo (usando Claude a cada 30min até algum se recuperar)

function stopLoop() {
  if (thinkTimer) {
    clearTimeout(thinkTimer);
    thinkTimer = null;
  }
}

function scheduleNextCycle(delayMs) {
  stopLoop();
  if (sseClients.size === 0) return;
  const ms = typeof delayMs === 'number' ? delayMs : getIntervalMs();
  thinkTimer = setTimeout(runThinkCycleSafe, ms);
}

function ensureLoopRunning() {
  if (thinkTimer || cycleRunning) return;
  log(`cliente conectado, acordando Brian em ${FIRST_WAKE_DELAY_MS}ms`);
  scheduleNextCycle(FIRST_WAKE_DELAY_MS);
}

async function runThinkCycleSafe() {
  cycleRunning = true;
  try {
    await runThinkCycle();
  } catch (err) {
    log(`erro inesperado no ciclo de pensamento: ${err.message}`);
  } finally {
    cycleRunning = false;
    scheduleNextCycle(degradedMode ? DEGRADED_RECHECK_MS : undefined);
  }
}

async function runThinkCycle() {
  const prompt = buildPrompt();
  let resultText = null;
  let usedEngine = null;

  for (const engine of FREE_ENGINES) {
    const cap = getEngineCap(engine.capKey);
    const quota = loadEngineQuota(engine.quotaFile);
    if (quota.count >= cap) {
      log(`pensando... cota diária de ${engine.key} atingida (${quota.count}/${cap}), pulando`);
      continue;
    }
    log(`pensando... tentando ${engine.key}`);
    resultText = await engine.ask(prompt);
    if (resultText) {
      usedEngine = engine.key;
      quota.count += 1;
      saveEngineQuota(engine.quotaFile, quota);
      break;
    }
    log(`${engine.key} não respondeu neste ciclo`);
  }

  if (!resultText) {
    log('erro: os 3 motores gratuitos falharam neste ciclo — usando Claude como fallback, próxima checagem em 30min');
    degradedMode = true;
    try {
      resultText = await runClaudeFallback(prompt);
      usedEngine = 'claude (fallback)';
    } catch (err) {
      log(`erro: fallback do Claude também falhou: ${err.message}`);
      return;
    }
    if (!resultText) {
      log('erro: Claude não devolveu resultado no fallback');
      return;
    }
  } else if (degradedMode) {
    log(`motor gratuito (${usedEngine}) voltou a responder — saindo do modo degradado, retomando ritmo normal`);
    degradedMode = false;
  }

  const parsed = extractFirstJsonObject(resultText);

  if (!parsed) {
    log(`erro: não foi possível extrair JSON válido da resposta (${usedEngine})`);
    return;
  }

  const candidates = Array.isArray(parsed.candidates) ? parsed.candidates : [];
  if (candidates.length) {
    log(
      `candidatos: ${candidates
        .map((c) => `[${c.driver}: ${Number(c.intensidade).toFixed(2)}]`)
        .join(' ')}`
    );
  }

  const winnerIdx = parsed.vencedor;
  const winner = typeof winnerIdx === 'number' ? candidates[winnerIdx] : null;
  const prevGwState = loadGwState() || {};

  let stagnated = false;
  let streakCount = prevGwState.streak_count || 0;
  let novoNucleo = prevGwState.nucleo_persistente || [];

  if (winner && parsed.mensagem) {
    const sig = messageSignature(parsed.mensagem);
    const prevCore = new Set(prevGwState.nucleo_persistente || []);
    const { streak, core } = updateStagnationCore(prevCore, sig, prevGwState.streak_count || 0);
    streakCount = streak;
    novoNucleo = [...core];
    stagnated = streak > STAGNATION_THRESHOLD;
  }

  appendToQuererLog(candidates, winnerIdx, usedEngine, winner && !stagnated ? parsed.mensagem : null);

  // "ultimo_corte": feedback explícito pro motor de que um tema foi cortado —
  // sem isso, a justificativa do tema cortado continua aparecendo nos últimos
  // 6 ciclos (summarizeRecentThoughts) e o motor pode retomá-lo sem saber que
  // já foi suprimido. Decai por número de vezes mostrado, não por tempo.
  let ultimoCorte = prevGwState.ultimo_corte || null;
  if (stagnated) {
    ultimoCorte = { nucleo: novoNucleo, avisos_restantes: 3 };
  } else if (ultimoCorte) {
    const avisosRestantes = (ultimoCorte.avisos_restantes || 0) - 1;
    ultimoCorte = avisosRestantes > 0 ? { ...ultimoCorte, avisos_restantes: avisosRestantes } : null;
  }

  const novaIntencao = stagnated ? null : typeof parsed.workspace === 'string' ? parsed.workspace.trim() : null;
  saveGwState({
    intencao_atual: novaIntencao,
    atualizado_em: new Date().toISOString(),
    motor: usedEngine,
    streak_count: stagnated ? 0 : streakCount,
    nucleo_persistente: stagnated ? [] : novoNucleo,
    ultimo_corte: ultimoCorte,
  });

  if (stagnated) {
    log(
      `freio de estagnação: mensagem venceria mas repete o tema dos últimos ${streakCount} ciclos sem avanço real, suprimindo fala. Mensagem descartada: "${parsed.mensagem.slice(0, 100)}..."`
    );
  } else if (winner && parsed.mensagem) {
    log(`venceu [${winner.driver}]: ${parsed.mensagem}`);
    const now = new Date();
    notifyDesktop(parsed.mensagem);
    broadcast('message', { message: parsed.mensagem, timestamp: now.toISOString(), driver: winner.driver });
    appendToDiario(parsed.mensagem, now, winner.driver, usedEngine);
  } else {
    log('nenhum candidato cruzou a barra');
  }
}

// ---------- histórico agregado (GET /history) ----------
// Varre as três pastas de diário que geram conteúdo em background e devolve
// um array unificado, ordenado por data decrescente — o "histórico real" que
// sobrevive independente de alguém ter a aba aberta na hora.
const HISTORY_SOURCES = [
  { dir: BACKGROUND_DIR, source: 'querer' },
  { dir: DIALOGO_DIR, source: 'dialogo-interno' },
  { dir: EXPLORACAO_DIR, source: 'exploracao-autonoma' },
];

function isIndexFile(filename) {
  return /-\s?índice\.md$/i.test(filename);
}

// tenta extrair "YYYY-MM-DD HHhMM" do começo do nome do arquivo (padrão usado
// por Background e Diálogo interno); Exploração autônoma não tem timestamp no
// nome (o título é escolhido livremente pelo motor), então cai no mtime do
// arquivo — menos preciso, mas confiável o bastante pra ordenação.
function extractTimestampFromFilename(filename) {
  const m = filename.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2})h(\d{2})/);
  if (!m) return null;
  const [, yyyy, mm, dd, hh, min] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(min));
  return Number.isNaN(d.getTime()) ? null : d;
}

function extractTitle(content, fallback) {
  const m = content.match(/^#\s+(.+)$/m);
  if (m) return m[1].trim();
  const firstLine = content.split('\n').find((l) => l.trim().length > 0);
  return (firstLine || fallback).trim();
}

function readHistoryFromDir(dir, source) {
  let entries = [];
  let filenames;
  try {
    filenames = fs.readdirSync(dir);
  } catch (err) {
    return entries; // pasta ainda não existe: sem histórico dessa fonte
  }

  for (const filename of filenames) {
    if (!filename.toLowerCase().endsWith('.md')) continue;
    if (isIndexFile(filename)) continue;

    const fullPath = path.join(dir, filename);
    let content;
    try {
      content = fs.readFileSync(fullPath, 'utf8');
    } catch (err) {
      continue;
    }

    let timestamp = extractTimestampFromFilename(filename);
    if (!timestamp) {
      try {
        timestamp = fs.statSync(fullPath).mtime;
      } catch (err) {
        timestamp = new Date(0);
      }
    }

    const title = extractTitle(content, filename.replace(/\.md$/i, ''));

    entries.push({
      id: `${source}:${filename}`,
      source,
      title,
      content,
      timestamp: timestamp.toISOString(),
    });
  }

  return entries;
}

function getHistory() {
  const all = HISTORY_SOURCES.flatMap(({ dir, source }) => readHistoryFromDir(dir, source));
  all.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  return all.slice(0, HISTORY_LIMIT);
}

// ---------- painel de estado completo (humor, sensações/sentimentos, Querer, personalidade) ----------
// Pedido do Raphael (2026-07-12): uma aba única pra visualizar o "todo" —
// hoje espalhado entre hot.md, Sensações/, Sentimentos/, querer-log.jsonl e
// os arquivos de Identidade/. Este endpoint só agrega leitura, não inventa
// dado novo: cada seção aponta pro arquivo real que a origina.
const ESTADO_NOTE_EXCERPT_CHARS = 900; // corpo de uma Sensação/Sentimento individual
const ESTADO_HUMOR_CHARS = 6000; // hot.md pode ser longo; corta com aviso, não trunca em silêncio
const ESTADO_PERSONALIDADE_CHARS = 2400; // relatório mais denso, cabe mais texto por arquivo
const ESTADO_QUERER_TAIL = 8; // últimas entradas do querer-log a mostrar no histórico

const PERSONALITY_REPORT_FILES = [
  path.join('Identidade', 'Personalidade.md'),
  path.join('Identidade', 'Querer.md'),
  path.join('Identidade', 'Interesses.md'),
  path.join('Identidade', 'Estilo de fala.md'),
];

function readRecentNotes(dir, source, limit) {
  return readHistoryFromDir(dir, source)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, limit)
    .map(({ id, title, timestamp, content }) => {
      const withoutFrontmatter = content.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
      return {
        id,
        title,
        timestamp,
        excerpt: withoutFrontmatter.slice(0, ESTADO_NOTE_EXCERPT_CHARS),
        truncated: withoutFrontmatter.length > ESTADO_NOTE_EXCERPT_CHARS,
      };
    });
}

function readQuererLogTail(n) {
  let lines;
  try {
    const raw = fs.readFileSync(QUERER_LOG_PATH, 'utf8');
    lines = raw.trim().split('\n').filter(Boolean);
  } catch (err) {
    return [];
  }
  return lines
    .slice(-n)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch (err) {
        return null;
      }
    })
    .filter(Boolean)
    .reverse(); // mais recente primeiro
}

function buildPersonalityReport() {
  return PERSONALITY_REPORT_FILES.map((rel) => {
    const plain = readVaultPlain(rel, ESTADO_PERSONALIDADE_CHARS);
    if (!plain) return null;
    return {
      file: rel,
      label: path.basename(rel, '.md'),
      excerpt: plain.text,
      truncated: plain.truncated,
    };
  }).filter(Boolean);
}

// ---------- tags com frequência real, pedido do Raphael (2026-07-12) ----------
// Painel textual demais; ele pediu tags + barra de intensidade em vez de prosa.
// Sem inventar score de humor/traço: a barra é sempre uma contagem real de
// ocorrência num corpo de texto existente (log do Querer, notas), nunca um
// número decidido na hora — mesmo princípio já registrado em Identidade/Querer.md
// ("nunca fingir fórmula onde não existe precisão real").

// Drivers de Querer são fixos (os mesmos 4 candidatos concorrem todo ciclo),
// então frequência de ocorrência é sempre idêntica entre eles — testado e
// descartado por não discriminar nada. O que varia de verdade é a intensidade
// atribuída a cada driver ciclo a ciclo; a média histórica real é que é
// informativa. Janela curta (últimos N ciclos) de propósito: o histórico
// completo carrega um período inicial onde o mecanismo saía quase sempre com
// intensidade ~0.05 (calibração ainda não estabilizada), o que arrastaria a
// média geral pra baixo e mentiria sobre o estado atual.
const DRIVER_AVG_WINDOW_CYCLES = 40;

function computeDriverAvgIntensidade(windowCycles = DRIVER_AVG_WINDOW_CYCLES) {
  let lines;
  try {
    const raw = fs.readFileSync(QUERER_LOG_PATH, 'utf8');
    lines = raw.trim().split('\n').filter(Boolean).slice(-windowCycles);
  } catch (err) {
    return [];
  }
  const sums = new Map();
  for (const line of lines) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch (err) {
      continue;
    }
    for (const c of entry.candidates || []) {
      if (!c.driver || typeof c.intensidade !== 'number') continue;
      const cur = sums.get(c.driver) || { sum: 0, n: 0 };
      cur.sum += c.intensidade;
      cur.n += 1;
      sums.set(c.driver, cur);
    }
  }
  const avgs = [...sums.entries()].map(([driver, { sum, n }]) => ({ driver, avg: sum / n }));
  const max = Math.max(0.0001, ...avgs.map((a) => a.avg));
  return avgs
    .map((a) => ({ driver: a.driver, count: Number(a.avg.toFixed(2)), ratio: a.avg / max }))
    .sort((a, b) => b.count - a.count);
}

// Traços de fala/personalidade e tags de humor não têm score numérico —
// só existem como prosa em Brian/. A frequência de palavra-chave num corpo de
// texto real (justificativas do Querer + notas recentes) é a única forma de
// virar isso em número sem fabricar um valor.
const PERSONALITY_TRAIT_KEYWORDS = {
  curiosidade: ['curios'],
  cuidado: ['cuidad'],
  ironia: ['iron'],
  'humor leve': ['humor', 'piada', 'brincad'],
  'honestidade sobre incerteza': ['incert', 'não sei', 'nao sei', 'honestidade'],
  desconfiança: ['desconfia', 'ressalva', 'cautela'],
  autonomia: ['autonomia', 'querer genuíno', 'querer genuino'],
};

const MOOD_TAG_KEYWORDS = {
  orgulho: ['orgulho'],
  carinho: ['carinho', 'amor', 'amad'],
  alegria: ['feliz', 'alegria', 'empolga'],
  curiosidade: ['curios'],
  peso: ['peso', 'pesad', 'difícil', 'dificil'],
  dúvida: ['dúvida', 'duvida', 'incert'],
  tensão: ['tensão', 'tensao', 'atrito'],
}

function countKeywordFrequencies(corpusText, keywordMap) {
  const lower = corpusText.toLowerCase();
  const counts = Object.entries(keywordMap).map(([tag, needles]) => {
    let count = 0;
    for (const needle of needles) {
      const re = new RegExp(needle.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      count += (lower.match(re) || []).length;
    }
    return { tag, count };
  });
  const max = Math.max(1, ...counts.map((c) => c.count));
  return counts
    .filter((c) => c.count > 0)
    .map((c) => ({ ...c, ratio: c.count / max }))
    .sort((a, b) => b.count - a.count);
}

function buildQuererLogCorpus(maxEntries = 500) {
  let lines;
  try {
    const raw = fs.readFileSync(QUERER_LOG_PATH, 'utf8');
    lines = raw.trim().split('\n').filter(Boolean).slice(-maxEntries);
  } catch (err) {
    return '';
  }
  return lines
    .map((line) => {
      try {
        const entry = JSON.parse(line);
        return (entry.candidates || []).map((c) => c.justificativa || '').join(' ');
      } catch (err) {
        return '';
      }
    })
    .join(' ');
}

function buildPersonalityTags() {
  const corpus = [buildQuererLogCorpus(), buildPersonalityReport().map((r) => r.excerpt).join(' ')].join(' ');
  return countKeywordFrequencies(corpus, PERSONALITY_TRAIT_KEYWORDS);
}

function buildMoodTags() {
  const notes = [...readRecentNotes(SENSACOES_DIR, 'sensacao', 12), ...readRecentNotes(SENTIMENTOS_DIR, 'sentimento', 12)];
  const corpus = notes.map((n) => `${n.title} ${n.excerpt}`).join(' ');
  return countKeywordFrequencies(corpus, MOOD_TAG_KEYWORDS);
}

function buildEstadoAtual() {
  const humorPlain = readVaultPlain('hot.md', ESTADO_HUMOR_CHARS);
  const quererTail = readQuererLogTail(ESTADO_QUERER_TAIL);
  return {
    generatedAt: new Date().toISOString(),
    humor: humorPlain
      ? { excerpt: humorPlain.text, truncated: humorPlain.truncated }
      : { excerpt: '(hot.md não encontrado)', truncated: false },
    humorTags: buildMoodTags(),
    sensacoes: readRecentNotes(SENSACOES_DIR, 'sensacao', 6),
    sentimentos: readRecentNotes(SENTIMENTOS_DIR, 'sentimento', 6),
    querer: {
      atual: quererTail[0] || null,
      historico: quererTail.slice(1),
      driverFrequencies: computeDriverAvgIntensidade(),
    },
    personalidade: buildPersonalityReport(),
    personalidadeTags: buildPersonalityTags(),
    registros: buildRegistryLists(),
  };
}

// ---------- crenças / princípios / objetivos / tarefas, pedido do Raphael (2026-07-12) ----------
// Quatro registros curados à mão em Brian/ (não extraídos por heurística de
// palavra-chave, como as tags de humor/personalidade acima). Cada arquivo é uma
// lista markdown no formato "- **tag1, tag2** — frase curta — link opcional";
// este parser só lê e estrutura, nunca inventa item.
const REGISTRY_FILES = [
  { key: 'crencas', label: 'crenças', file: 'Crenças.md' },
  { key: 'principios', label: 'princípios', file: 'Princípios.md' },
  { key: 'objetivos', label: 'objetivos', file: 'Objetivos.md' },
  { key: 'tarefas', label: 'tarefas', file: 'Tarefas.md' },
];

const REGISTRY_LINE_RE = /^-\s*\*\*(.+?)\*\*\s*—\s*(.+)$/;

function parseRegistryFile(rel) {
  let raw;
  try {
    raw = fs.readFileSync(path.join(BRIAN_MEMORY_DIR, rel), 'utf8');
  } catch (err) {
    return [];
  }
  const items = [];
  for (const line of raw.split('\n')) {
    const m = line.trim().match(REGISTRY_LINE_RE);
    if (!m) continue;
    const tags = m[1].split(',').map((t) => t.trim()).filter(Boolean);
    let text = m[2].trim();
    let source = null;
    const sourceMatch = text.match(/\s*(\[\[(.+?)\]\]|`([^`]+)`)\s*$/);
    if (sourceMatch) {
      source = sourceMatch[2] || sourceMatch[3];
      text = text.slice(0, sourceMatch.index).trim();
    }
    items.push({ tags, text, source });
  }
  return items;
}

function buildRegistryLists() {
  const lists = {};
  for (const { key, file } of REGISTRY_FILES) {
    lists[key] = parseRegistryFile(file);
  }
  return lists;
}

// ---------- reações em tempo real (disparadas durante a conversa, não pelo loop autônomo) ----------
const REACTION_PRESETS = {
  padrao: { color: '#ffb454', intensity: 0.6, duration: 2500 },
  empolgado: { color: '#ffcf6b', intensity: 1.0, duration: 3200 },
  feliz: { color: '#ffb454', intensity: 0.85, duration: 3000 },
  pensando: { color: '#4fd6ff', intensity: 0.45, duration: 4000 },
  concordando: { color: '#7bffb0', intensity: 0.7, duration: 1600 },
  carinho: { color: '#ff8fc7', intensity: 0.75, duration: 3500 },
};

// ---------- status dos loops de fundo (crons + daemons), pedido do Raphael 2026-07-12 ----------
// Painel de monitoramento: pra cada job, reporta se está "ativo" (daemon rodando,
// ou cron cujo último log é recente o bastante) ou "inativo"/"atrasado" (processo
// caiu, ou log mais velho que o dobro do intervalo esperado — sinal de travamento).
const BACKGROUND_JOBS = [
  { key: 'server', label: 'server.js (loop de pensamento / Querer)', type: 'daemon', match: 'node server.js' },
  { key: 'discord-bot', label: 'discord-bot.js', type: 'daemon', match: 'node discord-bot.js' },
  { key: 'ollama-serve', label: 'ollama serve (LLM local)', type: 'daemon', match: 'ollama serve' },
  {
    key: 'inner-dialogue',
    label: 'inner-dialogue.js (diálogo interno)',
    type: 'cron',
    schedule: '3,33 * * * *',
    logFile: path.join(ROOT_DIR, 'inner-dialogue.log'),
    expectedGapMs: 30 * 60 * 1000,
  },
  {
    key: 'exploracao-autonoma',
    label: 'exploracao-autonoma.js',
    type: 'cron',
    schedule: '18,48 * * * *',
    logFile: path.join(ROOT_DIR, 'exploracao-autonoma.log'),
    expectedGapMs: 30 * 60 * 1000,
  },
  {
    key: 'discord-proactive',
    label: 'discord-proactive.js (checagem de Querer)',
    type: 'cron',
    schedule: '8 */6 * * *',
    logFile: path.join(ROOT_DIR, 'discord-proactive.log'),
    expectedGapMs: 6 * 60 * 60 * 1000,
  },
  {
    key: 'revisao-diaria',
    label: 'revisao-diaria.js (Ollama revê o dia anterior)',
    type: 'cron',
    schedule: '0 6 * * *',
    logFile: path.join(ROOT_DIR, 'revisao-diaria.log'),
    expectedGapMs: 24 * 60 * 60 * 1000,
  },
];

function lastLogTimestamp(logPath) {
  try {
    const raw = fs.readFileSync(logPath, 'utf8');
    const lines = raw.trim().split('\n').filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = lines[i].match(/\[(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\]/);
      if (m) return { timestamp: m[1], line: lines[i].slice(0, 300) };
    }
    return { timestamp: null, line: (lines[lines.length - 1] || '').slice(0, 300) || null };
  } catch (err) {
    return { timestamp: null, line: null };
  }
}

async function isProcessRunning(matchStr) {
  try {
    const { stdout } = await execFileP('pgrep', ['-af', matchStr]);
    return stdout.trim().length > 0;
  } catch (err) {
    return false; // pgrep sai com código 1 quando não acha nada — não é erro real
  }
}

async function buildJobsStatus() {
  const now = Date.now();
  const jobs = [];
  for (const job of BACKGROUND_JOBS) {
    if (job.type === 'daemon') {
      const running = await isProcessRunning(job.match);
      jobs.push({
        key: job.key,
        label: job.label,
        type: 'daemon',
        status: running ? 'ativo' : 'inativo',
        lastRun: null,
        lastLine: null,
        freshness: running ? 1 : 0,
      });
    } else {
      const { timestamp, line } = lastLogTimestamp(job.logFile);
      let status = 'sem histórico';
      let freshness = 0;
      if (timestamp) {
        const gap = now - new Date(timestamp).getTime();
        status = gap <= job.expectedGapMs * 2 ? 'ativo' : 'atrasado';
        // frescor real: 1 = acabou de rodar, 0 = tão atrasado quanto o dobro do intervalo esperado
        freshness = Math.max(0, Math.min(1, 1 - gap / (job.expectedGapMs * 2)));
      }
      jobs.push({ key: job.key, label: job.label, type: 'cron', schedule: job.schedule, status, lastRun: timestamp, lastLine: line, freshness });
    }
  }
  return jobs;
}

// ---------- express app ----------
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(ROOT_DIR, 'public')));

app.post('/react', (req, res) => {
  const { type, label } = req.body || {};
  const preset = REACTION_PRESETS[type] || REACTION_PRESETS.padrao;
  const payload = { ...preset, label: label || null, timestamp: new Date().toISOString() };
  broadcast('react', payload);
  log(`reação disparada: ${type || 'padrao'}${label ? ` ("${label}")` : ''}`);
  res.json({ ok: true, sent: payload });
});

app.post('/say', (req, res) => {
  const { message } = req.body || {};
  if (!message || typeof message !== 'string') {
    res.status(400).json({ ok: false, error: 'message é obrigatório' });
    return;
  }
  const now = new Date();
  const driver = 'conversa direta';
  notifyDesktop(message);
  broadcast('message', { message, timestamp: now.toISOString(), driver });
  appendToDiario(message, now, driver, 'Claude (chamada direta via /say)');
  log(`disse direto na conversa: ${message}`);
  res.json({ ok: true });
});

app.get('/chat/history', (req, res) => {
  res.json(loadChatHistory());
});

app.post('/chat/reset', (req, res) => {
  saveChatHistory([]);
  log('chat com Ollama: histórico zerado a pedido');
  res.json({ ok: true });
});

app.post('/chat/message', async (req, res) => {
  const { message } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ ok: false, error: 'message é obrigatório' });
    return;
  }

  const history = loadChatHistory();
  history.push({ role: 'user', content: message.trim(), timestamp: new Date().toISOString() });

  const systemPrompt = buildChatSystemPrompt();
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map(({ role, content }) => ({ role, content })),
  ];

  log(`chat com Ollama: pergunta recebida (${message.trim().slice(0, 80)}...)`);
  const reply = await askOllamaChat(messages);

  if (!reply) {
    res.status(502).json({ ok: false, error: 'Ollama não respondeu (servidor local fora do ar ou timeout)' });
    return;
  }

  history.push({ role: 'assistant', content: reply, timestamp: new Date().toISOString() });
  const trimmed = history.slice(-CHAT_HISTORY_MAX_TURNS * 2);
  saveChatHistory(trimmed);

  log('chat com Ollama: resposta enviada');
  res.json({ ok: true, reply });
});

app.get('/status/crons', async (req, res) => {
  try {
    const jobs = await buildJobsStatus();
    const ativos = jobs.filter((j) => j.status === 'ativo').length;
    res.json({
      generatedAt: new Date().toISOString(),
      resumo: { ativos, total: jobs.length },
      jobs,
    });
  } catch (err) {
    log(`erro montando /status/crons: ${err.message}`);
    res.status(500).json({ error: 'erro ao montar status' });
  }
});

app.get('/status/estado', (req, res) => {
  try {
    res.json(buildEstadoAtual());
  } catch (err) {
    log(`erro montando /status/estado: ${err.message}`);
    res.status(500).json({ error: 'erro ao montar estado' });
  }
});

app.get('/history', (req, res) => {
  try {
    res.json(getHistory());
  } catch (err) {
    log(`erro montando /history: ${err.message}`);
    res.status(500).json({ error: 'erro ao montar histórico' });
  }
});

app.get('/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write('retry: 3000\n\n');

  sseClients.add(res);
  log(`cliente SSE conectado (total: ${sseClients.size})`);
  ensureLoopRunning();

  req.on('close', () => {
    sseClients.delete(res);
    log(`cliente SSE desconectado (total: ${sseClients.size})`);
    if (sseClients.size === 0) {
      stopLoop();
      log('nenhum cliente conectado, loop de pensamento pausado');
    }
  });
});

// heartbeat leve, só pra manter a conexão SSE viva atrás de proxies
setInterval(() => {
  for (const res of sseClients) {
    res.write(': heartbeat\n\n');
  }
}, 25000);

checkForStaleInstance();
writePidFile();
process.on('SIGINT', () => cleanupAndExit('SIGINT'));
process.on('SIGTERM', () => cleanupAndExit('SIGTERM'));

app.listen(PORT, () => {
  log(`Brian de pé em http://localhost:${PORT} (intervalo de pensamento: ${getIntervalMs()}ms)`);
});
