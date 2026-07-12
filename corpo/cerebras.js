'use strict';

// Módulo de chamada à API da Cerebras Cloud (camada gratuita, cota controlada
// em `cerebras-quota.json` — ver `inner-dialogue.js`). API compatível com o
// formato OpenAI (chat completions). Nunca loga a key, nem em mensagens de
// erro: qualquer string de erro passa por `sanitizeError` antes do console.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const { OPENAI_TOOLS, executeTool } = require('./tools');

const MODEL = 'gpt-oss-120b'; // único modelo "production" na conta gratuita atual (confirmado via GET /v1/models)
const ENDPOINT = 'https://api.cerebras.ai/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 20000;
const ENGINE_LABEL = 'Cerebras (GPT-OSS 120B)';
const MAX_TOOL_STEPS = 5; // limite inegociável de chamadas de ferramenta por ciclo (ver tools.js)

function log(msg) {
  console.log(`[${new Date().toISOString()}] [cerebras] ${msg}`);
}

function sanitizeError(text, apiKey) {
  if (typeof text !== 'string') return String(text);
  if (apiKey) {
    return text.split(apiKey).join('[REDACTED]');
  }
  return text;
}

/**
 * Faz uma pergunta/reflexão ao Cerebras (Llama 3.3 70B) e retorna o texto de
 * resposta. Nunca lança em caso de falha de rede/rate-limit/key ausente —
 * retorna `null` e loga um erro sanitizado.
 * @param {string} prompt
 * @returns {Promise<string|null>}
 */
async function askCerebras(prompt) {
  const apiKey = process.env.CEREBRAS_API_KEY;
  if (!apiKey) {
    log('erro: CEREBRAS_API_KEY não configurada em corpo/.env');
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: 'user', content: prompt }],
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

    const text = data?.choices?.[0]?.message?.content;
    if (!text) {
      log('erro: resposta sem conteúdo de mensagem (possível bloqueio ou cota)');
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
 * Faz uma chamada única (sem tools, se `tools` for null) ao endpoint de chat
 * completions, dado um array `messages` já montado, e devolve o corpo já
 * parseado (ou lança um `Error` sanitizado, que quem chama deve capturar).
 */
async function callChatCompletions(messages, apiKey, tools) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const body = { model: MODEL, messages };
    if (tools) {
      body.tools = tools;
      body.tool_choice = 'auto';
    }

    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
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
 * Faz uma pergunta ao Cerebras com tool-use (function calling) ativado:
 * `read_note` e `write_note` (qualquer .md dentro de Brian/) — ver
 * `corpo/tools.js` pra toda a validação de
 * segurança. Executa um loop de no máximo `MAX_TOOL_STEPS` chamadas de
 * ferramenta antes de forçar o encerramento. Nunca lança: retorna `null` em
 * caso de falha, e sempre um objeto `{ text, steps }` em caso de sucesso.
 * @param {string} prompt
 * @returns {Promise<{text: string, steps: number}|null>}
 */
async function askCerebrasWithTools(prompt) {
  const apiKey = process.env.CEREBRAS_API_KEY;
  if (!apiKey) {
    log('erro: CEREBRAS_API_KEY não configurada em corpo/.env');
    return null;
  }

  const messages = [{ role: 'user', content: prompt }];
  let steps = 0;
  let tokens = 0;

  try {
    while (steps < MAX_TOOL_STEPS) {
      const data = await callChatCompletions(messages, apiKey, OPENAI_TOOLS);
      tokens += data?.usage?.total_tokens || 0;
      const choice = data?.choices?.[0];
      const message = choice?.message;
      if (!message) {
        log('erro: resposta sem mensagem (possível bloqueio ou cota)');
        return null;
      }

      const toolCalls = message.tool_calls;
      if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
        const text = (message.content || '').trim();
        if (!text) {
          log('erro: resposta final sem conteúdo de texto');
          return null;
        }
        return { text, steps, tokens };
      }

      // registra a rodada do assistente com as tool_calls pedidas, executa
      // cada uma (dentro do limite de passos) e devolve o resultado como
      // mensagem `role: "tool"`, como a API compatível-OpenAI exige.
      messages.push({ role: 'assistant', content: message.content || null, tool_calls: toolCalls });

      for (const call of toolCalls) {
        if (steps >= MAX_TOOL_STEPS) break;
        steps += 1;
        const name = call.function?.name;
        let args = {};
        try {
          args = call.function?.arguments ? JSON.parse(call.function.arguments) : {};
        } catch (err) {
          args = {};
        }
        log(`chamando ferramenta ${name} (passo ${steps}/${MAX_TOOL_STEPS})`);
        const result = await executeTool(name, args, ENGINE_LABEL);
        messages.push({ role: 'tool', tool_call_id: call.id, content: result.message });
      }
    }

    log(`limite de ${MAX_TOOL_STEPS} chamadas de ferramenta atingido, forçando resposta final sem tools`);
    const finalData = await callChatCompletions(messages, apiKey, null);
    tokens += finalData?.usage?.total_tokens || 0;
    const finalText = (finalData?.choices?.[0]?.message?.content || '').trim();
    return { text: finalText || '(limite de ferramentas atingido, sem resposta final)', steps, tokens };
  } catch (err) {
    log(`erro em askCerebrasWithTools: ${sanitizeError(err.message, apiKey)}`);
    return null;
  }
}

module.exports = { askCerebras, askCerebrasWithTools, MODEL };
