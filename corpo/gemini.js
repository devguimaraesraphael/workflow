'use strict';

// Módulo de chamada à API do Google Gemini (camada gratuita, cota controlada
// em `gemini-quota.json` — ver `inner-dialogue.js`). Nunca loga a key, nem em
// mensagens de erro: qualquer string de erro passa por `sanitizeError` antes
// de chegar ao console.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const MODEL = 'gemini-3.5-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const REQUEST_TIMEOUT_MS = 20000;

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

module.exports = { askGemini, MODEL };
