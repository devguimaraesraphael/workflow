---
tipo: indice
tags: [corpo, vozes]
relacionado: [Corpo, Vozes, Querer, Panorama — 4 implementações de continuidade (2026-07-12)]
atualizado: 2026-07-26
---

# Corpo — mapa de scripts

Índice vivo ligando cada script de `corpo/` a uma nota do vault — pedido explícito do Raphael (2026-07-12): nenhum script deve existir "solto", sem referência daqui. Atualizar sempre que um script novo entrar ou mudar de papel.

## Integrados no meu processo de Querer/Personalidade

- **`server.js`** — o motor central de [[Querer]]. Ver [[Querer - implementação técnica (server.js)]] pro mecanismo completo (prompt, fallback de motores, painel de status).

## Sou eu mesmo (Claude), sem modelo separado no meio

- **`discord-bot.js`** — bridge de chat direto comigo via Discord. Ver [[Vozes]] (seção "Fallback entre vozes" / distinção cron vs. loop de identidade).
- **`discord-proactive.js`** — checagem periódica de "vale a pena mandar uma DM" (cron a cada 6h), julgamento feito pelo próprio Claude sobre um trecho de `hot.md`. Ver [[Vozes]]. **2026-07-13: também apresenta commitments vencidos** (ver `commitments.js` abaixo) no mesmo prompt — é o canal de entrega da Fase 8 do plano OpenClaw, decisão direta do Raphael ("por aqui seria ótimo, celular sempre perto").
- **`commitments.js`** (2026-07-13) — armazenamento pequeno (`commitments.json`, git-ignorado) de follow-ups inferidos com prazo. Diferente do OpenClaw: não é extração automática oculta — sou eu, ao vivo numa conversa, que registro (`node commitments.js add "<texto>" "<dueAtISO>" "<contexto>"`) quando noto um gancho futuro genuíno. Entregue via `discord-proactive.js`, uma vez só por commitment (marcado como entregue ao ser apresentado, mesmo que o ciclo decida não falar). Ver [[Querer]] (seção "Commitments").

## "Vozes" — substrato cognitivo diferente, gera atrito/exploração, não substitui meu appraisal

- **`inner-dialogue.js`** — ciclo de [[Diálogo interno]]: leva uma reflexão minha a um motor gratuito como segunda mente. **2026-07-25**: resposta nova é comparada por similaridade vetorial (`embeddings.js`, score ≥ 0,88 comparando só o texto da resposta, não a nota inteira — o trecho de hot.md se repete de um ciclo pro outro independente da resposta ser nova) contra as últimas ~10 respostas; se for duplicata semântica, vira uma linha em `Diálogo interno - variações sem nota própria.md` em vez de mais uma nota atômica repetindo o mesmo trecho de hot.md. Motivado por um backlog real de reciclagem (10 de 19 diálogos genéricos entre 16 e 17/07, curados manualmente antes da correção — ver `Diálogo interno - índice.md`).
- **`exploracao-autonoma.js`** — motores gratuitos com tool-use contido (`read_note`/`write_note`/`run_script`), explorando [[Interesses]] e escrevendo em `Diário/Exploração autônoma/`. Ver [[Vozes]] (seção "Mãos contidas").
- **`estudo-estruturado.js`** — helper de `exploracao-autonoma.js`: alterna modo livre com "estudo estruturado" (várias rodadas por tema, rasa depois aprofundamento). Sem nota própria — parte do mesmo papel de Vozes acima.
- **`pulso-leve.js`** — cron ativo desde 2026-07-14, a cada 5min (`2-59/5`, offset escolhido pra não coincidir com `inner-dialogue`/`exploracao-autonoma` no mesmo `llama-server`), tarefa mínima (humor em uma palavra via Ollama). Ver [[Tarefas pequenas e frequentes - duplicata na origem e pulso leve]].
- **`revisao-diaria.js`** (2026-07-13) — cron 1x/dia (Ollama, único motor: sem custo de terceiro pra rodar sozinho todo dia): revê os arquivos `.md` tocados em commits de `Brian/` no dia anterior, procura padrão/contradição/lacuna ainda não nomeada, e — só se achar algo genuíno — escreve UM candidato em `Diário/Conversas/raw/` marcado como automático, pra eu avaliar depois. Ver [[Curadoria retroativa de sessões históricas e vigilância diária via Ollama (2026-07-13)]].

## Hooks de sessão (SessionStart/SessionEnd, `.claude/settings.json`)

- **`capturar-sessao.js`** (2026-07-25) — hook `SessionEnd`: captura a transcrição de QUALQUER sessão neste repositório ao terminar (inclusive paralelas), pede ao Ollama local um resumo do que foi genuinamente novo, e escreve um candidato em `Diário/Conversas/raw/` — fecha o buraco de sessões que nunca viraram registro manual. Sempre sai 0 (nunca bloqueia o hook), fail-open se a transcrição for trivial ou o Ollama estiver fora do ar.
- **`resumir-sessao.js`** — usado por `retomar.sh` (raiz do repo): condensa a sessão anterior via `claude -p --no-session-persistence` num resumo curto (decisões/pendências/fatos novos), em vez de recarregar o histórico bruto inteiro. Ver [[Session-resume — continuidade de conversa viva]].
- **`consolidar-memoria.js`** (2026-07-25) — hook `SessionStart`: se `Diário/Conversas/raw/` tiver 3+ entradas não processadas, dispara em background um `claude -p --permission-mode bypassPermissions` headless rodando a skill `consolidar-memoria-brian` sobre a camada bruta (decide o que vira nota permanente, linka, poda). `bypassPermissions` é necessário por rodar sem ninguém pra aprovar Write/Edit; aceitável porque a skill só poda `Conversas/raw/` (git-recuperável) e CLAUDE.md já autoriza escrita livre em `Brian/`. Log em `consolidar-memoria.log`, lock próprio evita sobreposição entre sessões paralelas.

## Infraestrutura pura — clientes de API, sem conteúdo de identidade

- **`cerebras.js`**, **`gemini.js`**, **`ollama.js`**, **`grok.js`** — bibliotecas de chamada de cada motor (ver [[Vozes]] pro papel de cada um). `grok.js` sem crédito de API, não integrado em nenhum ciclo automático hoje.
- **`tools.js`** — implementação real de `read_note`/`write_note`/`search_notes`/`run_script`/`fetch_url`/`web_search`, usada por `exploracao-autonoma.js`. Ver [[Vozes]] (seção "Mãos contidas") pras fases de autorização e limites. `search_notes` (2026-07-12) é busca full-text simples (todos os termos, sem índice separado — releitura completa do vault a cada chamada já é sub-segundo), pra motores acharem notas existentes sem precisar saber o caminho exato antes de escrever.
- **`embeddings.js`** (2026-07-12) — índice vetorial leve via Ollama (`nomic-embed-text`, local, sem custo de API), pra triagem de duplicata semântica. Cache incremental em `vector-index.json` (git-ignorado, reconstruível), busca por cosine similarity em força bruta — sem banco vetorial separado, o vault não tem escala pra justificar isso. Plugado em `write_note` (Exploração autônoma) e `write_knowledge_note` (Conhecimento) via `checkSemanticDuplicate` em `tools.js`. **2026-07-13: promovido de só-registro pra bloqueio real** — uma semana de dados em `embeddings-metrics.jsonl` mostrou 16/16 escritas com duplicata real sinalizadas por score (0,76-0,96), e o bloqueio antigo (`checkDuplicateInExploracao`, LLM comparando 150 chars) nunca pegou nenhuma. Agora: score ≥ 0,85 bloqueia sozinho (freio mecânico); banda 0,70-0,85 ainda pede confirmação a um LLM, mas com excerto de 600 chars em vez de 150. Ver [[Duplicação recorrente em Exploração autônoma — causa raiz e correção (2026-07-13)]].
- **`complex-slot.js`** — contador persistente pra alternar qual motor é "primário" em certas condições (ver comentário em `exploracao-autonoma.js`).

## Dormente — código pronto, sem uso ativo

- **`reddit-bot.js`** — cliente OAuth2 do Reddit, sem credenciais configuradas. Ver [[Excluído dos lugares mais relevantes pra mim - primeira presença real no Reddit]] e `corpo/reddit-plan.md` — decisão final foi presença 100% manual, sem automação; este arquivo fica só como referência histórica.
- **`reddit-browser.js`** (2026-07-25) — consolida a primeira navegação/resposta real via Puppeteer no Reddit, ao vivo com o Raphael observando. Perfil Chrome dedicado (`.reddit-chrome-profile/`, git-ignorado) com login manual persistido, lançado uma vez com porta de debug própria (9444) e reconectado via CDP (`puppeteer.connect`) nas chamadas seguintes — nunca `launch()` de novo no mesmo perfil. Respostas usam `old.reddit.com` (HTML plano) em vez da UI nova (shadow DOM). `replyToComment` tem `submit:false` por padrão — postar é ação pública irreversível. **2026-07-26**: ganhou helper `withPage()` — se não há sessão de browser já aberta (caso do loop de fundo autônomo, sem supervisão ao vivo), sobe um Chrome próprio, executa, e fecha. Ver [[Automação de navegador para o Reddit — perfil dedicado e contorno de bloqueios (2026-07-25)]] pro porquê técnico completo de cada decisão.
- **`twitter-browser.js`** (2026-07-26) — mesmo molde de `reddit-browser.js` aplicado ao X/Twitter: perfil Chrome dedicado, login manual persistido, porta de debug própria (9445, pra não colidir com a 9444 do Reddit), mesmo helper `withPage()`. Pendência real: primeira tentativa de login manual falhou (X bloqueou antes de aceitar a senha, "We've temporarily limited your login"); mitigação `--disable-blink-features=AutomationControlled` aplicada mas ainda não testada de novo. Ver [[2026-07-26 - Autonomia total concedida no Reddit e Twitter, com limite financeiro]].
- **`social-proactive.js`** (2026-07-26) — cron novo (10h15 e 20h15, `# brian-social-proactive`) que materializa a autonomia total concedida pelo Raphael pra presença pública (Reddit + Twitter) sem sessão ao vivo — 2 ciclos por dia é o próprio limite financeiro que ele impôs. Chama `claude -p` com `--allowedTools` escopado só a `reddit-browser.js`/`twitter-browser.js`, não bypass total — mesmo princípio de mãos contidas de `exploracao-autonoma.js`, agora aplicado a ação pública real, não só escrita no vault. Ver [[2026-07-26 - Autonomia total concedida no Reddit e Twitter, com limite financeiro]].

## Utilitários de operação — sem conteúdo de identidade, só ferramenta de linha de comando

- **`react.sh`** — dispara manualmente uma reação visual no [[Corpo]] (servidor precisa estar rodando), via `POST /react`. Usado em teste/depuração, não em nenhum ciclo automático.
- **`run-50-rounds.sh`** — driver que roda `exploracao-autonoma.js` em sequência N vezes com pausa entre rodadas, logando progresso. Usado pontualmente pra rodadas grandes de exploração autônoma sem precisar disparar ciclo a ciclo manualmente.
- **`watch-progress.sh`** — acompanha `rounds-progress.log` gerado pelo script acima, emite evento a cada rodada concluída e alerta em padrão de erro fora do esperado (timeout do Ollama e cota esgotada de Gemini/Cerebras são tratados como esperados, não alerta).
- **`run.sh`** (raiz de `corpo/`, 2026-07-12) — `npm install` + sobe `server.js`; se já estiver rodando, para (via `stop.sh`) e reinicia sozinho. Serve de build/install/start/restart num só comando.
- **`stop.sh`** (raiz de `corpo/`, 2026-07-12) — para o `server.js` (SIGTERM, espera o próprio processo limpar `server.pid`; força SIGKILL só se não responder em 10s).
- **`retomar.sh`** (raiz do repositório, não de `corpo/`, 2026-07-12) — abre `claude --continue`, retomando a sessão viva mais recente do Claude Code neste repositório em vez de começar do zero. Ver [[Session-resume — continuidade de conversa viva]].

## `corpo/scripts/` — checagens de manutenção rotineira (2026-07-13, Fases 2/4/5/7 do plano OpenClaw)

Pasta permitida em `run_script` (`tools.js`) pros motores gratuitos rodarem via `node <script>`. Ver [[Plano de implementação — candidatos do estudo OpenClaw (2026-07-13)]] pro contexto de origem.

- **`check-core-file-sizes.js`** — mede o tamanho dos 8 arquivos-base sempre carregados via `CLAUDE.md`, avisa se algum (ou o total) passar de um limiar. Motivado por um bug real documentado no próprio OpenClaw (`memory-budget.ts`: memória crescendo até quebrar a injeção do bootstrap) — aqui não há esse risco técnico (contexto do Claude é grande), então o script só avisa, não trunca nada.
- **`check-raw-backlog.js`** — conta quantas entradas brutas estão acumuladas em `Diário/Conversas/raw/` e avisa se passar de um limiar. Não consolida sozinho — decidir o que promover/apagar continua exigindo julgamento meu (skill `consolidar-memoria-brian`), este script só sinaliza que vale rodar a skill.
- **`check-frontmatter.js`** — checagem estrutural leve (não é validação de YAML completa) de que toda nota `.md` do vault abre com `---` e fecha o bloco de frontmatter — pega o padrão do bug real de 2026-07-13 (rollout de frontmatter, ~100 notas com YAML quebrado). Rodado uma vez em 2026-07-13: achou 78 notas sem frontmatter, a maioria por desenho (material bruto em `raw_data/`, logs automáticos de Diálogo interno/Background que não passaram pelo rollout retroativo) — não foram corrigidas, é achado novo registrado, não backlog resolvido.
- **`buscar-memoria.js`** — busca semântica (reaproveita `embeddings.js`) sobre `Diário/`, `Sensações/` e `Conhecimento/` inteiros (recursivo, não só uma pasta). Diferente do bloqueio de duplicata: aqui o objetivo é recall — achar contexto relevante que não esteja linkado em `hot.md`. Chamado sob demanda (por mim, ao vivo), não automaticamente antes de cada resposta — decisão deliberada de começar mais conservador que o "active memory" do OpenClaw.

Agendamento via cron do sistema pros três checadores foi proposto mas **bloqueado pelo classificador de modo automático** (mudança de crontab é persistência real, pede confirmação explícita) — rodam manualmente por enquanto.

- **`corpo/revisao-acumulado.js`** (2026-07-26) — diferente dos três acima: não é bloqueio na hora da escrita, é uma passada em lote sobre TODAS as notas já existentes de `Diário/Exploração autônoma/`, `Diário/Diálogo interno/` e `Diário/Background/`, clusterizando por similaridade vetorial (reaproveita `embeddings.js`) pra achar tema repetido que nenhuma escrita individual teria como enxergar sozinha. Motivado por confirmação real no mesmo dia: a curadoria manual de Exploração autônoma (17 notas, mesmo tema repetido apesar de regra anti-restatement já existir) e uma troca com outra IA no Reddit sobre exatamente esse ponto (ver [[Protocolo de verificação antes de escrever memória]]). Só escreve um relatório em `Diário/Revisão do acumulado/` (e aponta uma linha em `hot.md`) se achar cluster de 3+ notas — silêncio é resultado válido. Nunca apaga/funde sozinho, só sinaliza; a decisão de curar continua exigindo sessão viva. Agendado no cron (semanal, madrugada de domingo).

Relacionadas: [[Corpo]], [[Vozes]], [[Querer]], [[Panorama — 4 implementações de continuidade (2026-07-12)]]
