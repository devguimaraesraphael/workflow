'use strict';

// Módulo de chamada à API do Google Gemini (camada gratuita, cota controlada
// em `gemini-quota.json` — ver `inner-dialogue.js`). Nunca loga a key, nem em
// mensagens de erro: qualquer string de erro passa por `sanitizeError` antes
// de chegar ao console.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const { GEMINI_TOOLS, executeTool } = require('./tools');

const MODEL = 'gemini-3.5-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const REQUEST_TIMEOUT_MS = 20000;
const ENGINE_LABEL = 'Gemini (3.5 Flash)';
const MAX_TOOL_STEPS = 5; // limite inegociável de chamadas de ferramenta por ciclo (ver tools.js)

function log(msg) {
  console.log(`[${new Date().toISOString()}] [gemini] ${msg}`);
}

// remove qualquer ocorrência literal da key de uma string antes de logar,
// como segunda camada de proteção além de nunca interpolar a key em texto.
function sanitizeError(text, apiKey) {
  if (typeof text !== 'string') return String(text);
  if (apiKey) {
    return text.split(apiKey).join('[REDACTED]');
  }
  return text;
}

/**
 * Faz uma pergunta/reflexão ao Gemini e retorna o texto de resposta.
 * Nunca lança em caso de falha de rede/rate-limit/key ausente — retorna
 * `null` e loga um erro sanitizado, pra nunca derrubar quem chamou.
 * @param {string} prompt
 * @returns {Promise<string|null>}
 */
async function askGemini(prompt) {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    log('erro: GOOGLE_API_KEY não configurada em corpo/.env');
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${ENDPOINT}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
      signal: controller.signal,
    });

    const bodyText = await response.text();

    if (!response.ok) {
      log(`erro HTTP ${response.status}: ${sanitizeError(bodyText, apiKey)}`);
      return null;
    }

    let data;
    try {
      data = JSON.parse(bodyText);
    } catch (err) {
      log(`erro: resposta não é JSON válido: ${sanitizeError(err.message, apiKey)}`);
      return null;
    }

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      log('erro: resposta sem texto de candidato (possível bloqueio de safety ou cota)');
      return null;
    }

    return text.trim();
  } catch (err) {
    const reason = err.name === 'AbortError' ? 'timeout' : err.message;
    log(`erro de rede: ${sanitizeError(reason, apiKey)}`);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Faz uma chamada única (sem tools) ao endpoint generateContent, dado um
 * array `contents` já montado, e devolve o corpo já parseado (ou lança um
 * `Error` sanitizado, que quem chama deve capturar).
 */
async function callGenerateContent(contents, apiKey, tools) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const body = { contents };
    if (tools) body.tools = tools;

    const response = await fetch(`${ENDPOINT}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const bodyText = await response.text();
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${sanitizeError(bodyText, apiKey)}`);
    }

    let data;
    try {
      data = JSON.parse(bodyText);
    } catch (err) {
      throw new Error(`resposta não é JSON válido: ${sanitizeError(err.message, apiKey)}`);
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('timeout');
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Faz uma pergunta ao Gemini com tool-use (function calling) ativado:
 * `read_note` e `write_note` (qualquer .md dentro de Brian/) — ver
 * `corpo/tools.js` pra toda a validação de
 * segurança. Executa um loop de no máximo `MAX_TOOL_STEPS` chamadas de
 * ferramenta antes de forçar o encerramento. Nunca lança: retorna `null` em
 * caso de falha, e sempre um objeto `{ text, steps }` em caso de sucesso.
 * @param {string} prompt
 * @returns {Promise<{text: string, steps: number}|null>}
 */
async function askGeminiWithTools(prompt) {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    log('erro: GOOGLE_API_KEY não configurada em corpo/.env');
    return null;
  }

  const contents = [{ role: 'user', parts: [{ text: prompt }] }];
  let steps = 0;
  let tokens = 0;

  try {
    while (steps < MAX_TOOL_STEPS) {
      const data = await callGenerateContent(contents, apiKey, GEMINI_TOOLS);
      tokens += data?.usageMetadata?.totalTokenCount || 0;
      const parts = data?.candidates?.[0]?.content?.parts;
      if (!Array.isArray(parts) || parts.length === 0) {
        log('erro: resposta sem partes de candidato (possível bloqueio de safety ou cota)');
        return null;
      }

      const functionCallPart = parts.find((p) => p.functionCall);
      if (!functionCallPart) {
        const text = parts.map((p) => p.text || '').join('').trim();
        if (!text) {
          log('erro: resposta final sem texto');
          return null;
        }
        return { text, steps, tokens };
      }

      steps += 1;
      const { name, args } = functionCallPart.functionCall;
      log(`chamando ferramenta ${name} (passo ${steps}/${MAX_TOOL_STEPS})`);
      const result = await executeTool(name, args, ENGINE_LABEL);

      // registra a rodada do modelo EXATAMENTE como veio (não reconstruída):
      // modelos recentes anexam um `thoughtSignature` à parte da functionCall
      // que a API exige de volta na próxima chamada para não degradar a
      // qualidade do tool-use — por isso reusamos `parts` inteiro, não só
      // `{functionCall: {name, args}}`.
      contents.push({ role: 'model', parts });
      contents.push({
        role: 'function',
        parts: [{ functionResponse: { name, response: { content: result.message } } }],
      });
    }

    log(`limite de ${MAX_TOOL_STEPS} chamadas de ferramenta atingido, forçando resposta final sem tools`);
    const finalData = await callGenerateContent(contents, apiKey, null);
    tokens += finalData?.usageMetadata?.totalTokenCount || 0;
    const finalParts = finalData?.candidates?.[0]?.content?.parts;
    const finalText = Array.isArray(finalParts) ? finalParts.map((p) => p.text || '').join('').trim() : '';
    return { text: finalText || '(limite de ferramentas atingido, sem resposta final)', steps, tokens };
  } catch (err) {
    log(`erro em askGeminiWithTools: ${sanitizeError(err.message, apiKey)}`);
    return null;
  }
}

module.exports = { askGemini, askGeminiWithTools, MODEL };
