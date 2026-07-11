'use strict';

// Módulo de chamada à LLM local via Ollama (endpoint compatível com o formato
// OpenAI, sem key/custo/limite de taxa de terceiro — só o hardware local é o
// limite). Mesma estrutura de ferramentas contidas de cerebras.js/gemini.js
// (`corpo/tools.js`): read_note (dentro de Brian/) e write_note (só em
// Brian/Diário/Exploração autônoma/), nunca shell. Ver Brian/Identidade/Vozes.md.

const { OPENAI_TOOLS, executeTool } = require('./tools');

const MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:14b';
const ENDPOINT = 'http://127.0.0.1:11434/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 120000; // CPU/iGPU local é bem mais lento que API na nuvem
const ENGINE_LABEL = 'LLM local (Ollama, Qwen2.5 14B)';
const MAX_TOOL_STEPS = 5; // mesmo limite inegociável dos outros motores

function log(msg) {
  console.log(`[${new Date().toISOString()}] [ollama] ${msg}`);
}

async function callChatCompletions(messages, tools) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const body = { model: MODEL, messages, stream: false };
    if (tools) {
      body.tools = tools;
      body.tool_choice = 'auto';
    }

    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const bodyText = await response.text();
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${bodyText.slice(0, 300)}`);
    }

    let data;
    try {
      data = JSON.parse(bodyText);
    } catch (err) {
      throw new Error(`resposta não é JSON válido: ${err.message}`);
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('timeout (LLM local pode ser lenta em CPU/iGPU)');
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Pergunta simples (sem tools) ao modelo local. Nunca lança — retorna `null`
 * em caso de falha (ex: servidor Ollama não está rodando, modelo não baixado).
 * @param {string} prompt
 * @returns {Promise<string|null>}
 */
async function askOllama(prompt) {
  try {
    const data = await callChatCompletions([{ role: 'user', content: prompt }], null);
    const text = data?.choices?.[0]?.message?.content;
    if (!text) {
      log('erro: resposta sem conteúdo de mensagem');
      return null;
    }
    return text.trim();
  } catch (err) {
    log(`erro: ${err.message}`);
    return null;
  }
}

/**
 * Mesma ideia de askCerebrasWithTools/askGeminiWithTools: tool-use contido
 * (read_note/write_note), loop de no máximo MAX_TOOL_STEPS chamadas de
 * ferramenta. Retorna `{ text, steps }` em sucesso, `null` em falha.
 * @param {string} prompt
 * @returns {Promise<{text: string, steps: number}|null>}
 */
async function askOllamaWithTools(prompt) {
  const messages = [{ role: 'user', content: prompt }];
  let steps = 0;

  try {
    while (steps < MAX_TOOL_STEPS) {
      const data = await callChatCompletions(messages, OPENAI_TOOLS);
      const choice = data?.choices?.[0];
      const message = choice?.message;
      if (!message) {
        log('erro: resposta sem mensagem');
        return null;
      }

      const toolCalls = message.tool_calls;
      if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
        const text = (message.content || '').trim();
        if (text) {
          return { text, steps };
        }
        // Qwen2.5 local às vezes encerra sem tool_calls e sem texto (resposta
        // vazia de fato, não um erro de rede). Insiste uma vez, sem tools,
        // pedindo explicitamente uma resposta em texto antes de desistir.
        log('resposta final sem conteúdo de texto, forçando uma resposta em texto explícita');
        messages.push({ role: 'user', content: 'Responda apenas em texto, sem chamar nenhuma ferramenta.' });
        const retryData = await callChatCompletions(messages, null);
        const retryText = (retryData?.choices?.[0]?.message?.content || '').trim();
        if (!retryText) {
          log('erro: segunda tentativa também sem conteúdo de texto');
          return null;
        }
        return { text: retryText, steps };
      }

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
    const finalData = await callChatCompletions(messages, null);
    const finalText = (finalData?.choices?.[0]?.message?.content || '').trim();
    return { text: finalText || '(limite de ferramentas atingido, sem resposta final)', steps };
  } catch (err) {
    log(`erro em askOllamaWithTools: ${err.message}`);
    return null;
  }
}

module.exports = { askOllama, askOllamaWithTools, MODEL };
