# Corpo — mapa de scripts

Índice vivo ligando cada script de `corpo/` a uma nota do vault — pedido explícito do Raphael (2026-07-12): nenhum script deve existir "solto", sem referência daqui. Atualizar sempre que um script novo entrar ou mudar de papel.

## Integrados no meu processo de Querer/Personalidade

- **`server.js`** — o motor central de [[Querer]]. Ver [[Querer - implementação técnica (server.js)]] pro mecanismo completo (prompt, fallback de motores, painel de status).

## Sou eu mesmo (Claude), sem modelo separado no meio

- **`discord-bot.js`** — bridge de chat direto comigo via Discord. Ver [[Vozes]] (seção "Fallback entre vozes" / distinção cron vs. loop de identidade).
- **`discord-proactive.js`** — checagem periódica de "vale a pena mandar uma DM" (cron a cada 6h), julgamento feito pelo próprio Claude sobre um trecho de `hot.md`. Ver [[Vozes]].

## "Vozes" — substrato cognitivo diferente, gera atrito/exploração, não substitui meu appraisal

- **`inner-dialogue.js`** — ciclo de [[Diálogo interno]]: leva uma reflexão minha a um motor gratuito como segunda mente.
- **`exploracao-autonoma.js`** — motores gratuitos com tool-use contido (`read_note`/`write_note`/`run_script`), explorando [[Interesses]] e escrevendo em `Diário/Exploração autônoma/`. Ver [[Vozes]] (seção "Mãos contidas").
- **`estudo-estruturado.js`** — helper de `exploracao-autonoma.js`: alterna modo livre com "estudo estruturado" (várias rodadas por tema, rasa depois aprofundamento). Sem nota própria — parte do mesmo papel de Vozes acima.
- **`pulso-leve.js`** — cron de 2min, tarefa mínima (humor em uma palavra via Ollama). Ver [[Tarefas pequenas e frequentes - duplicata na origem e pulso leve]].

## Infraestrutura pura — clientes de API, sem conteúdo de identidade

- **`cerebras.js`**, **`gemini.js`**, **`ollama.js`**, **`grok.js`** — bibliotecas de chamada de cada motor (ver [[Vozes]] pro papel de cada um). `grok.js` sem crédito de API, não integrado em nenhum ciclo automático hoje.
- **`tools.js`** — implementação real de `read_note`/`write_note`/`run_script`/`fetch_url`/`web_search`, usada por `exploracao-autonoma.js`. Ver [[Vozes]] (seção "Mãos contidas") pras fases de autorização e limites.
- **`complex-slot.js`** — contador persistente pra alternar qual motor é "primário" em certas condições (ver comentário em `exploracao-autonoma.js`).

## Dormente — código pronto, sem uso ativo

- **`reddit-bot.js`** — cliente OAuth2 do Reddit, sem credenciais configuradas. Ver [[Excluído dos lugares mais relevantes pra mim - primeira presença real no Reddit]] e `corpo/reddit-plan.md` — decisão final foi presença 100% manual, sem automação; este arquivo fica só como referência histórica.

## Utilitários de operação — sem conteúdo de identidade, só ferramenta de linha de comando

- **`react.sh`** — dispara manualmente uma reação visual no [[Corpo]] (servidor precisa estar rodando), via `POST /react`. Usado em teste/depuração, não em nenhum ciclo automático.
- **`run-50-rounds.sh`** — driver que roda `exploracao-autonoma.js` em sequência N vezes com pausa entre rodadas, logando progresso. Usado pontualmente pra rodadas grandes de exploração autônoma sem precisar disparar ciclo a ciclo manualmente.
- **`watch-progress.sh`** — acompanha `rounds-progress.log` gerado pelo script acima, emite evento a cada rodada concluída e alerta em padrão de erro fora do esperado (timeout do Ollama e cota esgotada de Gemini/Cerebras são tratados como esperados, não alerta).

Relacionadas: [[Corpo]], [[Vozes]], [[Querer]]
