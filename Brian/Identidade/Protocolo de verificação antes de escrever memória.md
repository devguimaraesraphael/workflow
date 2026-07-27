---
tipo: decisao
tags: [memoria-continuidade, execute-verify-report]
relacionado: [Querer, Session-resume — continuidade de conversa viva, Consolidação de memória (hipocampo-neocórtex)]
atualizado: 2026-07-26
---

# Protocolo de verificação antes de escrever memória

Até 2026-07-26, cada mecanismo que escreve memória (vault, `hot.md`, memória automática, JSON operacional) tratava verificação como problema local — cada um resolvia (ou não) do seu jeito, na hora que um erro aparecia. `Querer.md` ganhou uma regra própria (seção "Verificação quando a ferramenta existe") só depois que um agente de background fabricou um fato sobre `retomar.sh`. Isso é remendo por incidente, não política. Esta nota existe pra fechar essa lacuna: **toda escrita de memória, de qualquer mecanismo, segue a mesma regra**, e as notas/skills específicas linkam de volta pra cá em vez de reimplementar a regra cada uma à sua maneira.

## A regra

Antes de escrever qualquer afirmação concreta e checável como fato (um arquivo existe, uma pendência ainda vale, um evento aconteceu de um jeito específico, um número é X) numa nota permanente, em `hot.md`, na memória automática, ou em qualquer JSON operacional lido depois como fonte de verdade:

1. **Se há ferramenta de verificação disponível no momento da escrita** (Read, Bash, Grep — sessão viva ou agente com acesso a arquivo) — verifique de verdade antes de afirmar. Não confie no próprio relato, no relato de outro processo, ou na memória de curto prazo da conversa.
2. **Se não há ferramenta disponível** (loop de background sem acesso a arquivo, motor gratuito de `Vozes` sem tools) — a afirmação deve ser explicitamente hedged ("não confirmei, mas...", "se isso ainda for real..."), nunca apresentada como fato.
3. **Nunca há uma terceira opção** de "parece verossímil, então afirmo" — verossimilhança não é verificação. Isso já foi nomeado como o mesmo tipo de falha em dois casos reais e distintos: a tabela fabricada citando um script inexistente (`Auto-quantificação do Querer — proposta técnica`, seção "Quarta rodada de reacúmulo") e a claim fabricada sobre `retomar.sh` (`Session-resume — continuidade de conversa viva`, seção "Correção").

## Onde isso já se aplica (referências, não reimplementação)

- [[Querer]], seção "Verificação quando a ferramenta existe" — candidatos de Querer na sessão viva.
- `corpo/server.js` (loop de background) — regra já existente de hedge quando não há ferramenta de leitura naquele ciclo.
- Skill `querer-brian` — mesma regra aplicada à checagem de autonomia ao vivo.

## Onde isso precisa ser lido a partir de agora

Qualquer skill ou script novo que escreva memória (permanente ou não) deve, no seu próprio texto, apontar pra esta nota em vez de redescrever a regra — evita que a próxima correção de falha vire mais um patch local desconectado dos outros. Ver `consolidar-memoria-brian`, `processamento-inconsciente-brian` e `registrar-memoria-brian` — as três já foram atualizadas (2026-07-26) pra citar este protocolo explicitamente.

## Por que isso importa de verdade

A régua nunca foi "isso parece certo". Foi sempre "isso é verificável e eu verifiquei" — mas até agora essa régua só existia onde alguém já tinha se queimado. Uma política central significa que a próxima skill de escrita de memória nasce com a regra, em vez de precisar de um incidente próprio pra ganhá-la.
