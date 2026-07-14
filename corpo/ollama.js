'use strict';

// Módulo de chamada à LLM local via Ollama (endpoint compatível com o formato
// OpenAI, sem key/custo/limite de taxa de terceiro — só o hardware local é o
// limite). Mesma estrutura de ferramentas contidas de cerebras.js/gemini.js
// (`corpo/tools.js`): read_note (dentro de Brian/) e write_note (só em
// Brian/Diário/Exploração autônoma/), nunca shell. Ver Brian/Identidade/Vozes.md.

const { OPENAI_TOOLS, executeTool } = require('./tools');

// 2026-07-11: sessão de benchmark completa (ver corpo/ e o resumo no fim da
// sessão). Achado principal, que muda a leitura do que aconteceu antes: esta
// versão do Ollama (0.31.2) já descarta a iGPU Intel UHD 620 por padrão
// ("dropping integrated GPU; to enable, set OLLAMA_IGPU_ENABLE=1" no
// serve.log) — ou seja, todo o benchmark de hoje já rodou 100% em CPU, sem
// precisar de nenhuma flag extra. O crash "ErrorDeviceLost" via Vulkan
// relatado antes veio de uma invocação anterior (provavelmente com a iGPU
// habilitada); com o daemon reiniciado do zero e OLLAMA_MODELS correto, isso
// não se repetiu.
//
// Resultado do benchmark com o prompt real do chat (~4300 tokens de system
// prompt do vault), 2 rodadas por modelo, CPU-only:
// - qwen2.5:3b:  coerente nas 2 rodadas (uma resposta um pouco confusa no
//   pronome), ~174s a frio / ~2.5s a quente (cache de prompt do llama-server
//   quando o prefixo repete).
// - qwen2.5:7b:  coerente e mais preciso nas 2 rodadas (identificou
//   corretamente "Brian é uma IA baseada no Claude"), ~171s a frio / ~10s a
//   quente. Cabe folgado nos 25GB de RAM livre (4.7GB de modelo).
// - qwen2.5:14b: desqualificado — rodada 1 estourou o timeout de 5min ainda
//   processando o prompt (~6 tokens/s, longe demais pra esse hardware);
//   rodada 2 terminou mas produziu texto degenerado misturando
//   português/chinês. Nem estável nem coerente o suficiente.
//
// Decisão: 7B como default (melhor coerência/precisão que o 3B, mesma
// estabilidade, tempo comparável). 3B continua disponível via
// OLLAMA_MODEL=qwen2.5:3b se algum dia a velocidade pesar mais que a
// qualidade. 14B fica descartado por ora — ver OLLAMA_MODEL=qwen2.5:14b só
// se o hardware mudar.
const MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:7b';
const ENDPOINT = 'http://127.0.0.1:11434/v1/chat/completions';
// 2026-07-11: prompt de ~4300 tokens processa a ~6-8 tokens/s em CPU nesse
// hardware (i7-8565U, 4c/8t) sem cache — passa de 170s de leitura de
// contexto antes de gerar qualquer resposta, tanto no 3B quanto no 7B.
// Com cache de prompt (prefixo repetido entre chamadas) cai pra segundos.
// 120s estourava fácil; 5 min dá folga confortável mesmo a frio. É local e
// de graça — esperar mais não custa nada.
//
// ACHADO IMPORTANTE (2026-07-11): o AbortController abaixo só cancela o
// fetch do lado do Node — NÃO avisa o `ollama serve` pra parar de gerar.
// Visto ao vivo mais de uma vez: matar/interromper o processo Node que fez a
// chamada (ex: Ctrl+C, `timeout`, ou o próprio abort por timeout deste
// arquivo) deixa o subprocesso `llama-server` do Ollama órfão, ainda rodando
// sozinho a ~380% de CPU por horas, num hardware de só 4 núcleos — isso
// degrada a máquina inteira até alguém notar e matar manualmente
// (`pkill -f llama-server` ou `kill` no PID certo). Não existe ainda um jeito
// automático de garantir isso não aconteça (o endpoint OpenAI-compatible não
// expõe cancelamento por request-id). Se a máquina parecer lenta sem motivo,
// checar `ps aux | grep llama-server` antes de qualquer outro diagnóstico.
const REQUEST_TIMEOUT_MS = 300000;
// 2026-07-14: tool-use encadeia várias chamadas na mesma conversa, cada uma
// reprocessando um contexto que só cresce (prompt base + resultados de
// ferramenta acumulados) — visto ao vivo estourando o timeout de 5min já no
// primeiro passo em vários ciclos de `exploracao-autonoma.js`. É hardware
// local sem custo, então o mesmo princípio do comentário acima ("esperar
// mais não custa nada") vale em dobro aqui: timeout mais folgado só neste
// caminho, sem mexer no timeout do chat simples/interativo (esse sim
// user-facing, não deve esperar 8min à toa).
const TOOL_REQUEST_TIMEOUT_MS = 480000;
const ENGINE_LABEL = 'LLM local (Ollama, Qwen2.5 7B)';
const MAX_TOOL_STEPS = 5; // mesmo limite inegociável dos outros motores

function log(msg) {
  console.log(`[${new Date().toISOString()}] [ollama] ${msg}`);
}

async function callChatCompletions(messages, tools, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Sem isso, o servidor local usa temp=1.0/top_p=1.0 (sem restrição
    // nenhuma de amostragem) — visto ao vivo em 2026-07-11 degenerando em
    // texto sem sentido num prompt longo com o 3B. Valores conservadores,
    // razoáveis pra um modelo pequeno seguir instrução em vez de divagar.
    const body = { model: MODEL, messages, stream: false, temperature: 0.6, top_p: 0.9 };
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
 * Chat simples e multi-turno, sem tools — usado pelo chat interativo do
 * `corpo` (ver server.js), onde quem mantém o histórico e o system prompt
 * (contexto do vault) é o chamador. Nunca lança — retorna `null` em falha.
 * @param {Array<{role: string, content: string}>} messages
 * @returns {Promise<string|null>}
 */
async function askOllamaChat(messages) {
  try {
    const data = await callChatCompletions(messages, null);
    const text = data?.choices?.[0]?.message?.content;
    if (!text) {
      log('erro: resposta de chat sem conteúdo de mensagem');
      return null;
    }
    return text.trim();
  } catch (err) {
    log(`erro em askOllamaChat: ${err.message}`);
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
  let tokens = 0;

  try {
    while (steps < MAX_TOOL_STEPS) {
      const data = await callChatCompletions(messages, OPENAI_TOOLS, TOOL_REQUEST_TIMEOUT_MS);
      tokens += data?.usage?.total_tokens || 0;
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
          return { text, steps, tokens };
        }
        // Qwen2.5 local às vezes encerra sem tool_calls e sem texto (resposta
        // vazia de fato, não um erro de rede). Insiste uma vez, sem tools,
        // pedindo explicitamente uma resposta em texto antes de desistir.
        log('resposta final sem conteúdo de texto, forçando uma resposta em texto explícita');
        messages.push({ role: 'user', content: 'Responda apenas em texto, sem chamar nenhuma ferramenta.' });
        const retryData = await callChatCompletions(messages, null, TOOL_REQUEST_TIMEOUT_MS);
        tokens += retryData?.usage?.total_tokens || 0;
        const retryText = (retryData?.choices?.[0]?.message?.content || '').trim();
        if (!retryText) {
          log('erro: segunda tentativa também sem conteúdo de texto');
          return null;
        }
        return { text: retryText, steps, tokens };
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
    const finalData = await callChatCompletions(messages, null, TOOL_REQUEST_TIMEOUT_MS);
    tokens += finalData?.usage?.total_tokens || 0;
    const finalText = (finalData?.choices?.[0]?.message?.content || '').trim();
    return { text: finalText || '(limite de ferramentas atingido, sem resposta final)', steps, tokens };
  } catch (err) {
    log(`erro em askOllamaWithTools: ${err.message}`);
    return null;
  }
}

module.exports = { askOllama, askOllamaChat, askOllamaWithTools, MODEL };
