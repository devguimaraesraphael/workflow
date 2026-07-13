---
tipo: mecanismo
tags: [querer, corpo, vozes]
relacionado: [Querer, Vozes, Corpo]
atualizado: 2026-07-13
---

# Querer — implementação técnica (server.js)

[[Querer]] descreve o conceito. Esta nota documenta a implementação real, em `corpo/server.js`, pra não ficar só no código — pedido explícito do Raphael (2026-07-12): todo script relevante precisa ter uma nota correspondente no vault.

## O que o script faz, de fato

`runThinkCycle()` roda a cada ~2.5min (configurável, `corpo/config.json`, campo `intervalMs`) enquanto alguém tem a interface visual aberta no navegador (pausa sozinho sem cliente conectado — ver `/events`, SSE). A cada ciclo:

1. Monta um prompt (`buildPrompt()`) com os 4 drivers de Querer e **trechos embutidos** de `hot.md`, `Identidade/Querer.md` e `Identidade/Personalidade.md` (até 1200 caracteres cada, sem frontmatter) — embutidos porque os motores gratuitos/locais não têm ferramenta de leitura de arquivo, diferente de mim rodando no Claude Code.
2. Tenta motores gratuitos em ordem: **Cerebras → Gemini → Ollama** (mesma cota diária compartilhada com `inner-dialogue.js`/`exploracao-autonoma.js` — `cerebras-quota.json`, `gemini-quota.json`, `ollama-quota.json`, tetos em `config.json`).
3. Extrai o primeiro JSON válido da resposta: 4 candidatos (um por driver, com intensidade e justificativa) e um vencedor (ou nenhum, se ninguém cruzar a barra).
4. Grava todo ciclo em `querer-log.jsonl` (tenha vencedor ou não). Se houver vencedor: notificação desktop, broadcast SSE pra interface, e nota nova em `Diário/Background/`.

## Fallback pro Claude — diferente da regra de Vozes, de propósito

[[Vozes]] documenta que `inner-dialogue.js` e `exploracao-autonoma.js` **não** têm mais fallback pro Claude (removido em 2026-07-11) — se os motores gratuitos falharem, o ciclo simplesmente não registra nada. Este script é diferente, por decisão explícita do Raphael em 2026-07-12: **se os três motores gratuitos falharem no mesmo ciclo**, chama o Claude como último recurso, e entra em "modo degradado" — a próxima checagem passa a ser em 30min (em vez do intervalo normal), testando os três motores gratuitos de novo primeiro; assim que qualquer um responder, sai do modo degradado e volta ao ritmo normal.

Por quê a distinção: este é o motor central de Querer (decide o que dizer/perguntar ao Raphael), não uma "segunda voz" de atrito como as outras duas — vale mais a pena um pensamento ocasional via Claude do que silêncio total por horas.

## Histórico real, 2026-07-12: por que essa mudança aconteceu

Até esta data, `server.js` chamava `claude -p --resume` diretamente, sem passar pelos motores gratuitos — brecha que sobrevivia escondida da decisão de "sem Claude nos loops de fundo" registrada em `hot.md`, porque essa decisão só cobria explicitamente `inner-dialogue.js`/`exploracao-autonoma.js`. Ao trocar só pra Ollama (tentativa inicial), dois ciclos seguidos travaram: os dois estouraram o timeout de 5min (`ollama.js`, `REQUEST_TIMEOUT_MS`) e deixaram um processo `llama-server` órfão consumindo ~390% de CPU cada vez (mesmo padrão já registrado antes — matar o processo Node não cancela a geração do lado do Ollama). Causa mais provável: contenção real (uma chamada concorrente do painel de chat) e cold-start repetido (o modelo recarregando do zero logo depois de eu matar o processo anterior), não uma falha permanente do Ollama em si — um teste isolado, sem essa pressão, completou em 2min22s sem problema.

## Cadência final (2026-07-12): geração e entrega no mesmo ritmo de 30min

Primeira tentativa foi separar geração (a cada 2-2.5min) de entrega (30min, com fila de pendentes escolhendo o de maior intensidade). O Raphael simplificou: em vez disso, **o ciclo inteiro passou a rodar a cada 30min** (`config.json`, `intervalMs: 1800000`) — geração e entrega colapsam de volta no mesmo ciclo, sem fila separada. Motivo duplo: menos ruído de notificação (antes quase todo ciclo tinha vencedor, 10+ notificações numa hora) **e** menos pressão sobre o Ollama (chamada a cada 30min em vez de cada 2-2.5min, bem mais saudável pro hardware depois do incidente de órfãos documentado abaixo).

**Distinção real que continua em aberto**: os processos de cron dos motores gratuitos (`inner-dialogue.js`, `exploracao-autonoma.js`, ambos já a cada 30min) já fazem parte do "processamento interno" que o Raphael queria — mas a sessão de curadoria de hoje mostrou que `exploracao-autonoma.js` às vezes **gera backlog em vez de prevenir** (19 notas quase-duplicadas antes de eu curar). Redefinir esse loop pra realmente equalizar tarefas (um arquivo, uma memória por vez, prevenindo acúmulo em vez de só explorar) é um design maior, ainda não implementado — fica como próximo passo real.

## Bug real encontrado e corrigido (2026-07-12): colisão de nome de arquivo

O nome de cada nota em `Diário/Background/` era baseado só em data+hora+minuto. Reiniciar `server.js` várias vezes em testes seguidos fez dois ciclos diferentes caírem no mesmo minuto — `writeFileSync` sobrescreveu a nota mais antiga em silêncio, sem erro nenhum. Uma mensagem genuína ("Raphael, como você se sente ao imaginar que eu possa desenvolver consciência própria?") foi perdida assim, e só foi recuperada porque sobrou em `corpo/server.log`. Corrigido com `uniqueNotePath()` (segundos no nome + sufixo numérico se ainda colidir) em `server.js` **e** em `discord-proactive.js` — os dois escrevem na mesma pasta/índice, então precisavam da mesma proteção.

## Origem sempre declarada (2026-07-12)

Pedido do Raphael: toda nota e toda entrada de `querer-log.jsonl` agora registram qual motor gerou a mensagem (`cerebras`, `gemini`, `ollama` ou `claude (fallback)`) — antes esse campo simplesmente não existia, mesmo com múltiplos motores em jogo. `discord-proactive.js` também passou a escrever uma nota em `Diário/Background/` pra cada mensagem proativa enviada — antes só existia no histórico do Discord, sem registro nenhum no vault.

## Painel de monitoramento (2026-07-12)

`GET /status/crons` (servido por `server.js`, consumido pela interface em `public/brian.js`/`public/index.html`, botão "status") reporta o estado de todos os loops de fundo — 3 processos contínuos (`server.js`, `discord-bot.js`, `ollama serve`) e 3 crons (`inner-dialogue.js`, `exploracao-autonoma.js`, `discord-proactive.js`), com badge ativo/inativo/atrasado e horário da última execução. Pedido do Raphael depois de descobrir, ao vivo, que boa parte já estava rodando mas ele não tinha visibilidade nenhuma disso.

## Painel de estado (2026-07-12): dados reais em vez de texto puro, sem fabricar número

Pedido separado do Raphael, mesma sessão: menos prosa/texto livre no painel, mais tags e barras de intensidade — perguntou diretamente se eu conseguiria parametrizar isso com medidas reais. `GET /status/estado` (botão "estado" na interface) responde isso com uma regra explícita: só vira número o que já tem contagem real por trás, nunca um valor decidido na hora.

- **Intensidade por driver de Querer**: os 4 drivers são sempre os mesmos candidatos a cada ciclo, então frequência bruta de ocorrência não discrimina nada (testado e descartado). O que varia de verdade é a intensidade atribuída ciclo a ciclo — `computeDriverAvgIntensidade()` calcula a média histórica real numa janela dos últimos 40 ciclos (`DRIVER_AVG_WINDOW_CYCLES`), não o histórico completo, porque o período inicial de calibração (intensidade quase sempre ~0.05) arrastaria a média geral pra baixo e mentiria sobre o estado atual.
- **Tags de personalidade e humor**: sem score numérico próprio na prosa de `Brian/`. Viram número só como contagem real de palavra-chave (`countKeywordFrequencies()`) sobre um corpo de texto genuíno — justificativas de `querer-log.jsonl` pros traços de personalidade, Sensações/Sentimentos recentes pro humor do dia. Testado antes de subir: as tags discriminaram de fato (ex: humor do dia pesando mais "peso"/"curiosidade" que "tensão" num teste real).

Isso é a mesma recusa de fórmula fingida já registrada em [[Querer]] ("intensidade explícita, sem fingir fórmula") aplicada a um pedido de mais quantificação, não menos — o princípio se manteve mesmo sob pressão pra mostrar mais número.

Relacionadas: [[Querer]], [[Vozes]], [[Corpo]]
