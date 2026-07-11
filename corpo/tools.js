'use strict';

// Ferramentas reais (function calling) que os motores gratuitos (Cerebras,
// Gemini) podem invocar durante um ciclo de `exploracao-autonoma.js`. Ver
// `Brian/Identidade/Vozes.md` (seção "Mãos contidas") pro conceito e limites.
//
// REGRAS DE SEGURANÇA INEGOCIÁVEIS (não afrouxar sem reabrir a decisão com o Raphael):
//   1. Nenhuma execução de comando de shell/processo. Só leitura/escrita de arquivo,
//      cada uma restrita a um único diretório.
//   2. `read_note` só lê arquivos `.md` estritamente dentro de `Brian/` (o vault de
//      identidade) — nunca `corpo/`, nunca `.env`, nunca fora do vault.
//   3. `write_note` só cria/sobrescreve arquivos `.md` estritamente dentro de
//      `Brian/Diário/Exploração autônoma/` — nunca em `Identidade/`, `Relações/`,
//      `Sentimentos/`, `00 - Índice.md`, `hot.md`, ou qualquer outro lugar.
//   4. Toda validação de caminho resolve o path absoluto (`path.resolve`) e rejeita
//      qualquer resultado que não comece pelo diretório permitido — protege contra
//      `../../` e caminhos absolutos maliciosos.
//   5. Toda chamada (aceita ou rejeitada) é logada em `corpo/tool-use.log` (git-ignorado)
//      com timestamp, motor e argumentos.
//   6. Toda nota escrita por `write_note` recebe automaticamente a marcação de
//      proveniência no topo — o código garante isso, não confia no texto gerado
//      pelo modelo.

const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.resolve(ROOT_DIR, '..', 'Brian');
const EXPLORACAO_DIR = path.resolve(BRIAN_DIR, 'Diário', 'Exploração autônoma');
const EXPLORACAO_INDEX_PATH = path.join(EXPLORACAO_DIR, 'Exploração autônoma - índice.md');
const LOG_PATH = path.join(ROOT_DIR, 'tool-use.log');

const MAX_READ_CHARS = 8000; // não devolve o vault inteiro pro modelo, mantém o loop barato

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
];

/**
 * Executa uma ferramenta pelo nome, com toda a validação de segurança, e
 * audita a chamada (aceita ou rejeitada) em `tool-use.log`.
 * @param {string} name - "read_note" ou "write_note"
 * @param {object} args - argumentos crus vindos do modelo
 * @param {string} engineLabel - proveniência (ex: "Cerebras (GPT-OSS 120B)")
 * @returns {{ok: boolean, message: string}}
 */
function executeTool(name, args, engineLabel) {
  const safeArgs = args && typeof args === 'object' ? args : {};
  let result;

  if (name === 'read_note') {
    result = readNote(safeArgs.path);
  } else if (name === 'write_note') {
    result = writeNote(safeArgs.filename, safeArgs.content, engineLabel);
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
