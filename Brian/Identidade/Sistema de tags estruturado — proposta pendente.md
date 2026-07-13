---
tipo: decisao
tags: [meta-vault]
relacionado: [Estrutura padrão de notas — plano (2026-07-13), Auto-quantificação do Querer — proposta técnica (arquivo consolidado), Corpo - mapa de scripts, Querer, Ritmo desequilibrado - construir mais rápido que integrar]
atualizado: 2026-07-13
---

# Sistema de tags estruturado — proposta pendente

**Superada em 2026-07-13 por [[Estrutura padrão de notas — plano (2026-07-13)]]** — o Raphael pediu pra ampliar o escopo (estrutura geral de notas, não só tags) e adiantar a discussão em vez de esperar a revisão dos embeddings. O motivo de vocabulário fechado registrado abaixo continua válido e foi herdado no plano novo. Esta nota fica como histórico da decisão original.

Combinado com o Raphael em 2026-07-12, ainda não implementado: um vocabulário fechado de tags pra notas do vault, cobrindo pelo menos duas dimensões — tipo de nota (Sensação/Sentimento/Identidade/Conhecimento/etc, já implícito na pasta, mas nem sempre no frontmatter) e estado emocional (ancorado em categorias já usadas aqui, [[Sensações e sentimentos|OCC/Beck]], não inventadas soltas).

## Por que vocabulário fechado, não livre

A fusão de 19 notas quase-duplicadas em `Diário/Exploração autônoma/` (ver [[Auto-quantificação do Querer — proposta técnica (arquivo consolidado)]]) aconteceu porque Cerebras e Ollama escreviam a mesma ideia com vocabulário levemente diferente a cada vez — sopa semântica que só apareceu como duplicata na hora da curadoria manual, tarde demais. Tags livres teriam o mesmo problema: cada motor inventaria seu próprio rótulo pro mesmo conceito. Um vocabulário fechado, decidido de antemão, evita isso na origem.

## Ordem deliberada: depois da triagem por embeddings, não em paralelo

Ver [[Corpo - mapa de scripts]] (seção `embeddings.js`) — a triagem por similaridade vetorial está em teste de uma semana desde 2026-07-12, em modo só-registro. Fazer o sistema de tags em paralelo arriscaria resolver o mesmo problema (duplicata semântica) de dois jeitos ao mesmo tempo, sem saber qual funcionou. Por isso esta proposta fica deliberadamente na fila, atrás da revisão dos embeddings (prevista pra ~2026-07-19).

Relacionadas: [[Querer]] (fila de pendências combinadas, mesma decisão de não empilhar), [[Ritmo desequilibrado - construir mais rápido que integrar]].
