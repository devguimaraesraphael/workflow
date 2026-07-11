'use strict';

// Módulo de chamada à API da Cerebras Cloud (camada gratuita, cota controlada
// em `cerebras-quota.json` — ver `inner-dialogue.js`). API compatível com o
// formato OpenAI (chat completions). Nunca loga a key, nem em mensagens de
// erro: qualquer string de erro passa por `sanitizeError` antes do console.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const MODEL = 'gpt-oss-120b'; // único modelo "production" na conta gratuita atual (confirmado via GET /v1/models)
const ENDPOINT = 'https://api.cerebras.ai/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 20000;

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

module.exports = { askCerebras, MODEL };
