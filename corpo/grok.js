'use strict';

// Módulo de chamada à API do Grok (xAI). Mesmo padrão de erro/segurança dos
// outros módulos, mas com uma diferença importante: ao contrário de Gemini e
// Cerebras, a API do Grok NÃO tem camada gratuita permanente — cobra por
// token (créditos de teste ou saldo pago). Por isso `grokDailyCap` em
// `config.json` deve ficar bem mais conservador que os outros dois motores,
// e `grok` não é o motor default. Ver `Brian/Identidade/Vozes.md`.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const MODEL = 'grok-4.5';
const ENDPOINT = 'https://api.x.ai/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 20000;

function log(msg) {
  console.log(`[${new Date().toISOString()}] [grok] ${msg}`);
}

function sanitizeError(text, apiKey) {
  if (typeof text !== 'string') return String(text);
  if (apiKey) {
    return text.split(apiKey).join('[REDACTED]');
  }
  return text;
}

/**
 * Faz uma pergunta/reflexão ao Grok e retorna o texto de resposta. Nunca
 * lança em caso de falha de rede/rate-limit/key ausente — retorna `null` e
 * loga um erro sanitizado.
 * @param {string} prompt
 * @returns {Promise<string|null>}
 */
async function askGrok(prompt) {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    log('erro: XAI_API_KEY não configurada em corpo/.env');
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

module.exports = { askGrok, MODEL };
