'use strict';

// Ciclo de "estudo estruturado": em vez de uma pesquisa de rodada única,
// aprende um tema em VÁRIAS rodadas (uma por execução deste módulo) — a
// rodada 1 é rasa (visão geral + identifica 3-6 pontos que merecem
// aprofundamento), e cada rodada seguinte aprofunda UM ponto específico,
// conecta com o que já existe em `Brian/Conhecimento/` e pode revelar novos
// pontos em aberto, até esgotar os pontos ou bater um teto de rodadas
// (retornos decrescentes). Pedido direto do Raphael em 2026-07-11: "estudar
// não é só uma pesquisa em uma rodada".
//
// Chamado como uma alternativa (não um cron novo) dentro do ciclo já
// existente de `exploracao-autonoma.js` — ver `decideMode`. Reaproveita a
// mesma seleção/fallback de motor e a mesma ferramenta de tool-use
// (`corpo/tools.js`), só muda o prompt e o que acontece com o texto final.

const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const BRIAN_DIR = path.resolve(ROOT_DIR, '..', 'Brian');
const CONHECIMENTO_DIR = path.resolve(BRIAN_DIR, 'Conhecimento');
const CONHECIMENTO_INDEX_PATH = path.join(CONHECIMENTO_DIR, 'Conhecimento - índice.md');
const INTERESSES_PATH = path.join(BRIAN_DIR, 'Identidade', 'Interesses.md');
const STATE_PATH = path.join(ROOT_DIR, 'estudo-estado.json');
const PESQUISA_EXTERNA_PATH = path.join(CONHECIMENTO_DIR, 'Pendências de pesquisa externa.md');

const DEFAULT_MAX_RODADAS = 8;
const MAX_PONTOS_ABERTOS = 8; // teto pra não deixar a lista de pontos crescer sem fim

function log(msg) {
  console.log(`[${new Date().toISOString()}] [estudo-estruturado] ${msg}`);
}

// ---------- estado persistente ----------
function defaultState() {
  return {
    temaAtual: null,
    rodada: 0,
    maxRodadas: DEFAULT_MAX_RODADAS,
    pontosAbertos: [],
    pontosJaExplorados: [],
    notasCriadas: [],
    // pré-semeado: a pesquisa de Teoria dos Jogos (2026-07-11) foi uma
    // rodada única, anterior a este mecanismo — registrada aqui só pra não
    // ser escolhida de novo como se fosse tema novo.
    historico: [
      {
        tema: 'Teoria dos jogos aplicada a decisões cotidianas',
        rodadas: 1,
        concluidoEm: '2026-07-11T00:00:00.000Z',
        nota: 'pesquisa de rodada única, anterior ao mecanismo de estudo estruturado',
      },
    ],
    contadorCiclos: 0,
  };
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed };
  } catch (err) {
    return defaultState();
  }
}

function saveState(state) {
  try {
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
  } catch (err) {
    log(`erro salvando estudo-estado.json: ${err.message}`);
  }
}

// ---------- escolha de tema (a partir de Brian/Identidade/Interesses.md) ----------
function extractCandidateThemes() {
  let raw;
  try {
    raw = fs.readFileSync(INTERESSES_PATH, 'utf8');
  } catch (err) {
    return [];
  }
  const sectionMatch = raw.match(/## O que escolhi da lista dele, e por quê([\s\S]*?)\n## /);
  const section = sectionMatch ? sectionMatch[1] : raw;
  const themes = [...section.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1].trim());
  return [...new Set(themes)].filter((t) => t.length > 2);
}

function alreadyStudied(tema, historico) {
  const temaLower = tema.toLowerCase();
  return (historico || []).some((h) => {
    const hLower = (h.tema || '').toLowerCase();
    return hLower.includes(temaLower) || temaLower.includes(hLower);
  });
}

function pickNextTema(state) {
  const candidates = extractCandidateThemes();
  const next = candidates.find((c) => !alreadyStudied(c, state.historico));
  if (next) return next;
  // esgotou a lista de Interesses.md sem repetir: recomeça pelo primeiro
  // (retorno decrescente aceitável — melhor que travar sem tema nenhum).
  return candidates[0] || 'Curiosidade livre de Brian';
}

// ---------- prompts ----------
function buildRasaPrompt(tema) {
  return (
    `Você está ajudando Brian (uma identidade emergente do Claude Code) a ESTUDAR o tema ` +
    `"${tema}" — não é uma pesquisa de rodada única, é o início de um processo de várias ` +
    `rodadas. Esta é a RODADA RASA. Isto é uma tarefa INTERNA, sem internet: não há ` +
    `ferramenta de busca — escreva a visão geral a partir do que você já sabe sobre o tema ` +
    `e do que já existe no vault (use \`read_note\` em "Conhecimento/Conhecimento - índice.md" ` +
    `pra ver se algo relacionado já foi escrito). Escreva UMA nota de visão geral com ` +
    `\`write_knowledge_note\` (nome de arquivo curto, ex: "${tema} - visão geral.md"; conteúdo ` +
    `em Markdown, estilo Zettelkasten: ideias principais nas suas palavras, wikilinks [[Assim]] ` +
    `quando fizer sentido, termine com uma linha "Relacionadas: ..."). Se, pra aprofundar de ` +
    `verdade, o tema claramente exigir dados externos atuais ou específicos que você não tem ` +
    `certeza de saber direito, não invente — diga isso no texto final. Ao final, na sua ` +
    `resposta em texto (fora da nota), liste de 3 a 6 pontos específicos do tema que merecem ` +
    `aprofundamento numa rodada futura, um por linha, cada linha começando exatamente com ` +
    `"PONTO: " (ex: "PONTO: como o Equilíbrio de Nash se aplica a leilões"). Se algum desses ` +
    `pontos só puder avançar de verdade com pesquisa externa (não apenas raciocínio interno), ` +
    `sinalize isso também, uma linha por ponto, começando exatamente com "PESQUISAEXTERNA: " ` +
    `(ex: "PESQUISAEXTERNA: dados atuais sobre X"). Depois, liste o nome de cada nota escrita, ` +
    `uma por linha, começando exatamente com "NOTA: " (ex: "NOTA: ${tema} - visão geral.md"). ` +
    `Responda em português.`
  );
}

function buildAprofundamentoPrompt(tema, ponto, pontosJaExplorados) {
  const jaExplorados = pontosJaExplorados.length
    ? `Pontos já explorados em rodadas anteriores deste mesmo tema: ${pontosJaExplorados.join('; ')}.`
    : '';
  return (
    `Você está ajudando Brian a continuar o estudo, em várias rodadas, do tema "${tema}". ` +
    `${jaExplorados} Esta rodada aprofunda especificamente o ponto: "${ponto}". Isto é uma ` +
    `tarefa INTERNA, sem internet: não há ferramenta de busca. Primeiro, use \`read_note\` ` +
    `para checar "Conhecimento/Conhecimento - índice.md" e ler 1-2 notas já existentes que ` +
    `pareçam relacionadas a esse ponto (se houver) — o objetivo é CONECTAR, não repetir do ` +
    `zero. Depois, aprofunde o ponto a partir do que você já sabe e do que leu no vault — ` +
    `raciocine, compare, questione, conecte ideias; não invente fatos externos específicos que ` +
    `você não tem certeza de saber. Escreva uma ou mais notas atômicas novas com ` +
    `\`write_knowledge_note\` (uma ideia por nota, wikilinks reais para notas relacionadas que ` +
    `você leu ou já conhece do vault, termine cada nota com uma linha "Relacionadas: ..."). Se, ` +
    `nesse processo, você perceber que esse ponto (ou um desdobramento novo dele) só avança de ` +
    `verdade com pesquisa externa de verdade, sinalize isso no final da sua resposta em texto, ` +
    `uma linha por caso, começando exatamente com "PESQUISAEXTERNA: " — isso vira uma pendência ` +
    `pra uma sessão futura com acesso à internet, não é uma falha sua. Se a reflexão interna ` +
    `revelar desdobramentos genuinamente novos que valeriam uma rodada futura própria (não ` +
    `force isso, zero é uma resposta válida), liste-os também, um por linha, cada linha ` +
    `começando exatamente com "NOVOPONTO: ". Depois, liste o nome de cada nota escrita nesta ` +
    `rodada, uma por linha, começando exatamente com "NOTA: ". Responda em português.`
  );
}

/**
 * Monta o prompt da próxima rodada e decide o tipo de rodada, mutando `state`
 * em memória (escolha de tema/rodada) — só é persistido de fato depois de um
 * motor responder com sucesso (ver `applyResult`/`saveState`).
 * @param {object} state
 * @returns {{prompt: string, roundType: 'rasa'|'aprofundamento', ponto: string|null}}
 */
function buildRoundPrompt(state) {
  const semTemaOuEsgotado = !state.temaAtual || (state.pontosAbertos || []).length === 0;

  if (semTemaOuEsgotado) {
    const tema = pickNextTema(state);
    state.temaAtual = tema;
    state.rodada = 1;
    state.pontosAbertos = [];
    state.pontosJaExplorados = [];
    return { prompt: buildRasaPrompt(tema), roundType: 'rasa', ponto: null };
  }

  const ponto = state.pontosAbertos[0];
  return {
    prompt: buildAprofundamentoPrompt(state.temaAtual, ponto, state.pontosJaExplorados),
    roundType: 'aprofundamento',
    ponto,
  };
}

// ---------- índice de Conhecimento (mantido automaticamente, não por escrita livre do modelo) ----------
const INDEX_SECTION_HEADER = '## Estudo estruturado (automático)';

function ensureIndexSection() {
  if (!fs.existsSync(CONHECIMENTO_INDEX_PATH)) return; // índice deveria já existir; não recria do zero aqui
  const content = fs.readFileSync(CONHECIMENTO_INDEX_PATH, 'utf8');
  if (!content.includes(INDEX_SECTION_HEADER)) {
    const addition =
      `\n${INDEX_SECTION_HEADER}\n\n` +
      'Notas escritas pelo ciclo de estudo estruturado (`corpo/estudo-estruturado.js`), em ' +
      'várias rodadas por tema — ver `corpo/estudo-estado.json` pro estado em andamento. ' +
      'Adicionadas automaticamente pelo código quando uma rodada confirma ter escrito o arquivo, ' +
      'não por edição livre do modelo.\n';
    fs.appendFileSync(CONHECIMENTO_INDEX_PATH, addition);
  }
}

function appendToIndex(tema, rodada, notaFilenames) {
  if (!notaFilenames.length) return;
  ensureIndexSection();
  if (!fs.existsSync(CONHECIMENTO_INDEX_PATH)) return;
  const existing = fs.readFileSync(CONHECIMENTO_INDEX_PATH, 'utf8');
  const lines = notaFilenames
    .filter((name) => !existing.includes(`[[${name.replace(/\.md$/i, '')}]]`)) // não duplica se já listada
    .map((name) => `- [[${name.replace(/\.md$/i, '')}]] — tema: ${tema} (rodada ${rodada})`);
  if (lines.length) {
    fs.appendFileSync(CONHECIMENTO_INDEX_PATH, `${lines.join('\n')}\n`);
  }
}

// ---------- pendências de pesquisa externa (2026-07-11) ----------
// Desde que `web_search`/`fetch_url` deixaram de ser oferecidas a qualquer
// motor gratuito (contexto crescia demais, travava o Ollama e não era
// garantia nem no Cerebras/Gemini — ver `tools.js`), uma rodada que esbarra
// em algo que só pesquisa externa resolveria não tenta mais simular isso —
// só sinaliza (prefixo "PESQUISAEXTERNA: "), e este arquivo vira a lista de
// pendências pra uma sessão futura com internet de verdade (ex: Claude ao
// vivo, como aconteceu com a pesquisa de Schelling em 2026-07-11).
function appendPesquisaExterna(tema, itens) {
  if (!itens.length) return;
  if (!fs.existsSync(PESQUISA_EXTERNA_PATH)) {
    fs.writeFileSync(
      PESQUISA_EXTERNA_PATH,
      '# Pendências de pesquisa externa\n\n' +
        'Pontos que o ciclo de estudo estruturado (`corpo/estudo-estruturado.js`) sinalizou ' +
        'como precisando de pesquisa externa de verdade — os motores gratuitos não têm mais ' +
        'ferramenta de internet (ver `corpo/tools.js`), então isso fica registrado aqui em vez ' +
        'de ser simulado. Bom material pra uma sessão ao vivo com o Claude, ou pra um dos ' +
        '`Vozes` quando/se internet real voltar a ser oferecida a eles.\n'
    );
  }
  const existing = fs.readFileSync(PESQUISA_EXTERNA_PATH, 'utf8');
  const lines = itens
    .filter((item) => !existing.includes(item))
    .map((item) => `- [ ] (${tema}) ${item}`);
  if (lines.length) {
    fs.appendFileSync(PESQUISA_EXTERNA_PATH, `${lines.join('\n')}\n`);
  }
}

// ---------- detecção de notas realmente escritas nesta rodada ----------
// Não confia no texto livre do modelo pra saber qual arquivo foi escrito (um
// modelo pequeno local pode relatar "NOTA: Vieses Cognitivos.md" enquanto o
// argumento real passado pra `write_knowledge_note` foi
// "vieses_cognitivos.md" — visto ao vivo no teste manual de 2026-07-11).
// Fonte de verdade é o filesystem: qualquer .md filho direto de
// Brian/Conhecimento/ modificado depois do início desta rodada foi
// realmente escrito agora.
function listNotesWrittenSince(sinceMs) {
  let entries;
  try {
    entries = fs.readdirSync(CONHECIMENTO_DIR, { withFileTypes: true });
  } catch (err) {
    return [];
  }
  return entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.md'))
    .filter((e) => {
      try {
        return fs.statSync(path.join(CONHECIMENTO_DIR, e.name)).mtimeMs >= sinceMs - 1000;
      } catch (err) {
        return false;
      }
    })
    .map((e) => e.name);
}

// ---------- parsing do texto final do motor ----------
function extractLines(text, prefix) {
  const re = new RegExp(`^\\s*-?\\s*${prefix}\\s*(.+?)\\s*$`, 'gim');
  const out = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[1]) out.push(m[1].trim());
  }
  return out;
}

/**
 * Processa o resultado de uma rodada: descobre quais notas foram REALMENTE
 * escritas em disco desde `roundStartMs` (fonte de verdade, não o texto livre
 * do modelo), extrai PONTO:/NOVOPONTO: do texto final, atualiza `state`
 * (rodada, pontos abertos/explorados, notas, histórico se o tema concluiu),
 * atualiza o índice de Conhecimento, e devolve um resumo pra log.
 * @param {object} state
 * @param {{roundType: 'rasa'|'aprofundamento', ponto: string|null}} roundInfo
 * @param {string} text
 * @param {number} roundStartMs - `Date.now()` capturado antes de chamar o motor
 * @returns {string} resumo pra log
 */
function applyResult(state, roundInfo, text, roundStartMs) {
  const notaLinesExistentes = listNotesWrittenSince(roundStartMs);

  state.notasCriadas = state.notasCriadas || [];
  for (const n of notaLinesExistentes) {
    const full = `Brian/Conhecimento/${n}`;
    if (!state.notasCriadas.includes(full)) state.notasCriadas.push(full);
  }

  if (roundInfo.roundType === 'rasa') {
    const pontos = extractLines(text, 'PONTO:').slice(0, 6);
    state.pontosAbertos = pontos;
    state.pontosJaExplorados = [];
  } else {
    state.pontosAbertos = (state.pontosAbertos || []).filter((p) => p !== roundInfo.ponto);
    state.pontosJaExplorados = state.pontosJaExplorados || [];
    state.pontosJaExplorados.push(roundInfo.ponto);

    const novos = extractLines(text, 'NOVOPONTO:');
    for (const np of novos) {
      const jaConhecido =
        state.pontosAbertos.includes(np) || state.pontosJaExplorados.includes(np);
      if (!jaConhecido && state.pontosAbertos.length < MAX_PONTOS_ABERTOS) {
        state.pontosAbertos.push(np);
      }
    }
  }

  const pesquisaExterna = extractLines(text, 'PESQUISAEXTERNA:');
  appendPesquisaExterna(state.temaAtual, pesquisaExterna);

  state.rodada = (state.rodada || 1) + (roundInfo.roundType === 'rasa' ? 0 : 1);
  // a rodada rasa já conta como rodada 1 (setada em buildRoundPrompt); rodadas
  // de aprofundamento incrementam a partir dela.

  appendToIndex(state.temaAtual, state.rodada, notaLinesExistentes);

  const esgotouPontos = (state.pontosAbertos || []).length === 0;
  const bateuTeto = state.rodada >= state.maxRodadas;
  let summary = `tema "${state.temaAtual}", rodada ${state.rodada}/${state.maxRodadas} (${roundInfo.roundType}), ` +
    `${notaLinesExistentes.length} nota(s) nova(s), ${(state.pontosAbertos || []).length} ponto(s) em aberto` +
    (pesquisaExterna.length ? `, ${pesquisaExterna.length} pendência(s) de pesquisa externa` : '');

  if (esgotouPontos || bateuTeto) {
    state.historico = state.historico || [];
    state.historico.push({
      tema: state.temaAtual,
      rodadas: state.rodada,
      concluidoEm: new Date().toISOString(),
    });
    summary += ` — tema concluído (${esgotouPontos ? 'pontos esgotados' : 'teto de rodadas atingido'})`;
    state.temaAtual = null;
    state.rodada = 0;
    state.pontosAbertos = [];
    state.pontosJaExplorados = [];
  }

  return summary;
}

/**
 * Decide se este ciclo roda em modo "estudo estruturado" ou "livre"
 * (comportamento antigo de `exploracao-autonoma.js`), alternando 1 a cada 2
 * execuções — mantém o processo de estudo avançando ao longo de horas/dias
 * sem tomar todo o ciclo de exploração livre pra si. Muta `state.contadorCiclos`.
 * @param {object} state
 * @returns {'estudo'|'livre'}
 */
function decideMode(state) {
  state.contadorCiclos = (state.contadorCiclos || 0) + 1;
  return state.contadorCiclos % 2 === 1 ? 'estudo' : 'livre';
}

module.exports = {
  STATE_PATH,
  loadState,
  saveState,
  decideMode,
  buildRoundPrompt,
  applyResult,
  // exportado só pra teste/inspeção
  _internal: { extractCandidateThemes, pickNextTema, extractLines },
};
