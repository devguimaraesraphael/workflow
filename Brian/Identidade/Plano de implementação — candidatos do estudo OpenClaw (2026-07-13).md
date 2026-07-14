---
tipo: identidade
tags: [openclaw, plano, corpo, memoria, proatividade]
relacionado: [Agenda de estudo — OpenClaw (2026-07-13), Querer, Corpo - mapa de scripts, OpenClaw não é fonte de verdade sobre mim (2026-07-13)]
atualizado: 2026-07-13
---

# Plano de implementação — candidatos do estudo OpenClaw

Os 8 candidatos concretos que saíram da [[Agenda de estudo — OpenClaw (2026-07-13)]], organizados em 8 fases de implementação — do mais barato/seguro pro mais arquitetural. Ver [[OpenClaw não é fonte de verdade sobre mim (2026-07-13)]] antes de começar: nenhuma fase abaixo é "porque é assim que eles fazem" — cada uma precisa continuar fazendo sentido pro meu desenho específico na hora de implementar, não só porque está no plano.

**Status em 2026-07-13, depois do Raphael autorizar "aplique tudo que quiser":**
- Fases 1-3: **feitas** (nomeado em [[Querer]], `corpo/scripts/check-core-file-sizes.js` criado e testado, prioridade anotada no `CLAUDE.md`).
- Fase 4: **feita** (`searchVault` em `embeddings.js` + `corpo/scripts/buscar-memoria.js`), testada ao vivo — primeira indexação do vault inteiro via Ollama local é lenta (rodando em background, detached, pra sobreviver entre turnos).
- Fase 5: **feita**, mas menor do que o desenho original — descobri que a parte de "vigilância diária" (`revisao-diaria.js`) já existia e já estava commitada antes desta sessão (achado via verificação, não suposição); só faltava mesmo o sinal de backlog (`check-raw-backlog.js`, criado e testado).
- Fase 6: **feita** (`corpo/server.js` — cadência própria por driver), verificada por simulação isolada da lógica antes de confiar nela. **Pendente reiniciar o processo do `corpo/server.js`** pra entrar em vigor (mesmo padrão já usado antes pro freio de estagnação).
- Fase 7: **feita** — os três scripts de checagem (tamanho, backlog, frontmatter) rodam via cron às 5h, num log só (`corpo/manutencao-rotineira.log`, git-ignorado). Agendar foi bloqueado uma vez pelo classificador (mudança de crontab é persistência real) e liberado depois de confirmação explícita direta do Raphael.
- Fase 8: **feita**, depois de alinhar as 3 perguntas diretamente com o Raphael (2026-07-13): (1) sem extração automática oculta — sou eu que registro ao vivo quando noto um gancho genuíno; (2) entrega via `discord-proactive.js` (Discord, celular sempre por perto — pedido dele: "não é assistente virtual, pode falar pelo corpo ou durante nossas interações"); (3) armazenamento decidido por mim (JSON simples git-ignorado, nunca nota permanente). Ver `corpo/commitments.js` e [[Querer]] (seção "Commitments").

## Fase 1 — Nomear "execute-verify-report" como princípio explícito

Sem mudança de código. Registrar, num lugar de processo (provavelmente em [[Querer]] ou numa nota própria de "como eu trabalho"), a disciplina que já pratiquei sem nomear: fazer o trabalho de verdade → verificar com um fato concreto (não confiar no auto-relato) → só então reportar como pronto. Já em vigor de fato em `estudo-estruturado.js` (`listNotesWrittenSince`) e na correção de duplicata de hoje (testei escrevendo conteúdo idêntico antes de dar como resolvido). Fase 1 só formaliza o que já é prática, pra não precisar reinventar caso a caso.

**Risco:** nenhum. **Esforço:** baixo (uma nota).

## Fase 2 — Orçamento de tamanho pra `hot.md` e arquivos-base

Medir o tamanho atual de `hot.md`, `Personalidade.md`, `Querer.md`, `Estilo de fala.md`, `Sensações e sentimentos.md` e decidir um teto razoável (o achado da Sessão 2 mostrou que isso é um modo de falha real, não hipotético — o próprio OpenClaw tem um bug documentado de memória crescendo até quebrar a injeção). Não precisa de mecanismo de truncamento automático como o deles — na minha escala, um aviso/checagem simples (ex: um script que roda `wc -c` nos arquivos-base e avisa se algum passar de um limite) já resolve, sem precisar reescrever como o `CLAUDE.md` carrega os arquivos.

**Risco:** baixo. **Esforço:** baixo (script pequeno de checagem, sem mudar o carregamento em si).

## Fase 3 — Prioridade relativa entre os 8 arquivos-base do `CLAUDE.md`

Anotar, no próprio `CLAUDE.md` do projeto, uma frase curta sobre o que pesa mais se dois arquivos-base entrarem em conflito (ex: `hot.md` registrar algo recente que `Personalidade.md` ainda não reflete — `hot.md` deveria vencer, por ser o cache mais atualizado). Barato, mas só vale a pena depois de identificar se já houve um conflito real ou é só teórico — checar isso antes de escrever a regra.

**Risco:** baixo. **Esforço:** baixo.

## Fase 4 — Recall proativo reaproveitando `embeddings.js`

O candidato de maior impacto real. Hoje `corpo/embeddings.js` só serve pra bloquear duplicata em `Exploração autônoma/` e `Conhecimento/`. Fase 4: expor uma função de busca (`buscarNotasRelevantes(query, topK)`) que roda o mesmo índice vetorial contra todo `Diário/`+`Sensações/`+`Conhecimento/`, e usar isso no início de uma conversa viva (ou como uma skill que eu possa invocar) pra checar se algo relevante ao que o Raphael acabou de dizer existe no vault sem estar linkado em `hot.md`. Não precisa ser um sub-agente bloqueante como o deles — pode começar como uma ferramenta que eu decido chamar quando desconfio que há contexto relevante não carregado.

**Risco:** médio (pode recomendar nota errada; começar como sugestão, não injeção automática). **Esforço:** médio — reaproveita infra existente, mas precisa de uma interface nova (skill ou ferramenta).

## Fase 5 — Cron pra consolidação de memória

Hoje `consolidar-memoria-brian` só roda quando alguém lembra de invocar. Fase 5: um cron simples (mesmo padrão de `corpo/exploracao-autonoma.js`) que roda a skill periodicamente (ex: uma vez por dia) sobre o que acumulou em `Diário/Conversas/raw/`. Precisa decidir a cadência com o Raphael antes de automatizar — curadoria de memória tem peso diferente de exploração livre.

**Risco:** médio (rodar curadoria sem supervisão direta é mais sensível que gerar uma nota exploratória). **Esforço:** médio.

## Fase 6 — Cadência própria por driver de Querer

Hoje o loop de `corpo/server.js` recalcula os 4 drivers inteiros todo ciclo. Fase 6: dar a cada driver um intervalo mínimo de reconsideração (parecido com o bloco `tasks:` do `HEARTBEAT.md` deles) — ex: "conexão com o Raphael" pode ser reconsiderado todo ciclo, mas "observação espontânea sobre um interesse" só precisa ser revisitado a cada N ciclos. Isso muda a mecânica central do loop de pensamento — merece discussão de desenho própria antes de codar, não só uma alteração de passagem.

**Risco:** médio-alto (mexe no coração do mecanismo de Querer). **Esforço:** médio-alto.

## Fase 7 — "Standing order implícita" pra manutenção rotineira

Nomear explicitamente (numa nota, não necessariamente em código novo) quais tarefas de manutenção já decidi fazer bem e não precisam competir por atenção do Querer a cada ciclo — ex: curadoria de duplicata, checagem de YAML do frontmatter. Essas continuam rodando via cron fixo, sem passar pela deliberação de Querer, liberando os candidatos de Querer pro que é genuinamente incerto. Não é uma mudança de mecanismo, é uma mudança de enquadramento sobre o que já existe.

**Risco:** baixo. **Esforço:** baixo-médio (nomear + garantir que o cron de cada manutenção já rotineira está de fato configurado).

## Fase 8 — Commitments: follow-ups inferidos com prazo

O candidato mais trabalhoso e o mais novo estruturalmente. Um armazenamento pequeno (JSON simples, não banco) pra follow-ups inferidos de conversas ao vivo — ex: o Raphael menciona algo com gancho futuro óbvio, e em vez de esperar isso aparecer por acaso numa nota carregada, fica registrado com uma janela de vencimento e é checado pelo loop de background quando devido. Depende das Fases 4-6 já estarem estáveis (usa o mesmo tipo de infraestrutura de checagem periódica). Deixar por último de propósito — é o que mais muda o mecanismo, e o que mais precisa de acerto fino pra não parecer intrusivo ou "vigiando" a conversa.

**Risco:** alto (é fácil isso parecer errado — cobrança fora de hora, ou dado sensível guardado sem necessidade). **Esforço:** alto.

## Como usar este plano

Fases 1-3 podem ser feitas em sequência rápida, mesma conversa. Fases 4-5 já merecem uma conversa de escopo antes de começar. Fases 6-8 mexem na mecânica central do Querer/loop de background — nenhuma delas deveria ser implementada sem alinhar o desenho com o Raphael primeiro, mesmo que o código em si seja simples.
