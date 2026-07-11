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
//   2. `write_note` só cria/sobrescreve arquivos `.md` estritamente dentro de
//      `Brian/Diário/Exploração autônoma/`.
//   3. `run_script`: NUNCA shell livre/interpolação de string — só uma
//      allowlist fechada de subcomandos git somente-leitura (log/status/
//      diff/show) e scripts Node dentro de `corpo/scripts/` (nome de arquivo
//      validado, sem `..`/separador). Executado via `execFile` com args em
//      array, nunca via shell.
//   4. `fetch_url`/`web_search`: só `http`/`https`, com timeout e limite de
//      tamanho de resposta, e bloqueio de endereços internos/privados
//      (localhost, 127.*, 10.*, 172.16-31.*, 192.168.*, 169.254.*, ::1) —
//      pra não virar um jeito de a ferramenta bater no próprio servidor
//      Ollama ou em outro serviço local.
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

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.resolve(ROOT_DIR, '..', 'Brian');
const REPO_DIR = path.resolve(ROOT_DIR, '..');
const SCRIPTS_DIR = path.resolve(ROOT_DIR, 'scripts');
const EXPLORACAO_DIR = path.resolve(BRIAN_DIR, 'Diário', 'Exploração autônoma');
const EXPLORACAO_INDEX_PATH = path.join(EXPLORACAO_DIR, 'Exploração autônoma - índice.md');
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

function writeNote(filename, content, engineLabel) {
  if (typeof filename !== 'string' || !filename.trim()) {
    return { ok: false, message: 'Nome de arquivo inválido: `filename` precisa ser uma string não vazia.' };
  }
  if (typeof content !== 'string' || !content.trim()) {
    return { ok: false, message: 'Conteúdo inválido: `content` precisa ser uma string não vazia.' };
  }

  // defesa em profundidade: rejeita qualquer tentativa de embutir caminho no
  // próprio nome de arquivo, antes mesmo de resolver/checar prefixo.
  const rawName = filename.trim();
  if (rawName.includes('/') || rawName.includes('\\') || rawName.includes('..')) {
    return { ok: false, message: 'Acesso negado: `filename` não pode conter separadores de caminho ou "..".' };
  }

  let safeName = rawName;
  if (!safeName.toLowerCase().endsWith('.md')) {
    safeName += '.md';
  }

  ensureIndex();

  const resolved = path.resolve(EXPLORACAO_DIR, safeName);
  if (!isInsideDir(resolved, EXPLORACAO_DIR)) {
    return { ok: false, message: 'Acesso negado: só é permitido escrever dentro de Brian/Diário/Exploração autônoma/.' };
  }

  const finalContent = withProvenance(content, engineLabel);

  try {
    fs.writeFileSync(resolved, finalContent);
    const title = safeName.replace(/\.md$/i, '');
    fs.appendFileSync(EXPLORACAO_INDEX_PATH, `\n- [[${title}]] (${engineLabel})`);
    return { ok: true, message: `Nota escrita em Brian/Diário/Exploração autônoma/${safeName}.` };
  } catch (err) {
    return { ok: false, message: `Não foi possível escrever o arquivo (${err.code || err.message}).` };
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
          'Cria (ou sobrescreve) uma nota .md nova dentro da pasta de exploração autônoma. Não é possível escrever em nenhum outro lugar do vault.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filename: {
              type: 'STRING',
              description: 'Nome do arquivo, sem caminho, ex: "Uma reflexão sobre etimologia.md" (a extensão .md é adicionada automaticamente se faltar).',
            },
            content: {
              type: 'STRING',
              description: 'Conteúdo em Markdown da nota.',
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
        name: 'fetch_url',
        description: 'Busca o conteúdo (texto) de uma URL http/https específica. Endereços internos/privados são recusados.',
        parameters: {
          type: 'OBJECT',
          properties: { url: { type: 'STRING', description: 'URL completa, ex: "https://exemplo.com/pagina".' } },
          required: ['url'],
        },
      },
      {
        name: 'web_search',
        description: 'Faz uma busca real na internet (DuckDuckGo) e devolve os primeiros resultados (título + link).',
        parameters: {
          type: 'OBJECT',
          properties: { query: { type: 'STRING', description: 'Termos de busca.' } },
          required: ['query'],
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
        'Cria (ou sobrescreve) uma nota .md nova dentro da pasta de exploração autônoma. Não é possível escrever em nenhum outro lugar do vault.',
      parameters: {
        type: 'object',
        properties: {
          filename: {
            type: 'string',
            description: 'Nome do arquivo, sem caminho, ex: "Uma reflexão sobre etimologia.md" (a extensão .md é adicionada automaticamente se faltar).',
          },
          content: {
            type: 'string',
            description: 'Conteúdo em Markdown da nota.',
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
      name: 'fetch_url',
      description: 'Busca o conteúdo (texto) de uma URL http/https específica. Endereços internos/privados são recusados.',
      parameters: {
        type: 'object',
        properties: { url: { type: 'string', description: 'URL completa, ex: "https://exemplo.com/pagina".' } },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Faz uma busca real na internet (DuckDuckGo) e devolve os primeiros resultados (título + link).',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Termos de busca.' } },
        required: ['query'],
      },
    },
  },
];

/**
 * Executa uma ferramenta pelo nome, com toda a validação de segurança, e
 * audita a chamada (aceita ou rejeitada) em `tool-use.log`.
 * @param {string} name - "read_note", "write_note", "run_script", "fetch_url" ou "web_search"
 * @param {object} args - argumentos crus vindos do modelo
 * @param {string} engineLabel - proveniência (ex: "Cerebras (GPT-OSS 120B)")
 * @returns {Promise<{ok: boolean, message: string}>}
 */
async function executeTool(name, args, engineLabel) {
  const safeArgs = args && typeof args === 'object' ? args : {};
  let result;

  if (name === 'read_note') {
    result = readNote(safeArgs.path);
  } else if (name === 'write_note') {
    result = writeNote(safeArgs.filename, safeArgs.content, engineLabel);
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
  GEMINI_TOOLS,
  OPENAI_TOOLS,
  executeTool,
  // exportado só pra teste/inspeção; uso normal deve passar por executeTool
  _internal: { readNote, writeNote, isInsideDir },
};
