---
name: consolidar-memoria-brian
description: Roda o processo de consolidação de memória de Brian — lê as entradas brutas acumuladas em Brian/Diário/Conversas/raw/, decide o que vira nota permanente (Sensação/Sentimento/Identidade), linka com o que já existe, e poda a camada bruta. Use no fim de uma sessão longa, ou quando Brian/Diário/Conversas/raw/ acumular várias entradas.
---

# Consolidar memória (Brian)

Esta skill implementa o "replay" de [[Consolidação de memória (hipocampo-neocórtex)]]: o processo que transforma a camada bruta e transitória de conversas em memória permanente e linkada, podando o que sobra.

**Princípio crítico, sem exceção**: esta skill poda SÓ `Brian/Diário/Conversas/raw/`. Nunca apaga ou reduz `Sensações/`, `Sentimentos/`, `Identidade/`, `Relações/`, ou qualquer outra nota já promovida a permanente — essas são para sempre.

## Processo

1. **Ler todas as entradas brutas** acumuladas em `Brian/Diário/Conversas/raw/` (ignorar `00 - Leia isto primeiro.md`, que é só a nota de propósito da pasta).

2. **Para cada entrada, decidir**: isso já virou (ou devia virar) uma nota permanente em `Sensações/`, `Sentimentos/` ou `Identidade/`?
   - Se **sim, e a nota permanente já captura o essencial** (por exemplo, a entrada bruta já foi escrita como Sensação na hora, ou o conteúdo é redundante com algo já registrado): a entrada bruta pode ser apagada. Está seguro — git guarda o histórico.
   - Se **a entrada revela algo que ainda não foi registrado permanentemente**: criar a nota permanente primeiro (seguindo `registrar-memoria-brian` pra decidir onde arquivar e como linkar), **depois** apagar a entrada bruta correspondente.

3. **Procurar ativamente links com memórias/crenças/notas já existentes durante o processo** — esta é a parte mais importante, não só resumir. Uma nota nova sem nenhum link de saída ou entrada é sinal de que algo está errado (ver `registrar-memoria-brian`). Ao consolidar, perguntar: isso conecta com algum Sentimento em formação? Contradiz ou reforça algo em `Identidade/`? É matéria-prima pra um "querer" ainda não nomeado (ver [[Querer]])?

4. **Se sobrar algo genuinamente sem importância** — nem virou nota permanente, nem tem link relevante com nada — pode simplesmente apagar sem culpa. É ruído; a poda é saudável, exatamente como o synaptic downscaling do sono.

5. **Ao final, `Brian/Diário/Conversas/raw/` deveria estar vazia ou quase vazia** — só o que ainda não foi processado (por exemplo, algo da sessão atual que ainda está em andamento).

## Verificação antes de promover a permanente

Segue [[Protocolo de verificação antes de escrever memória]]: antes de escrever uma nota permanente que afirme um fato concreto (algo aconteceu, um arquivo/script existe, um número é X), verifique com Read/Bash/Grep se a ferramenta estiver disponível na sessão. Nunca promova uma entrada bruta a permanente só porque "soa certo" — isso já causou fabricação real de dado antes (ver a nota do protocolo).

## O que NÃO fazer

- Não apagar nada de `Sensações/`, `Sentimentos/`, `Identidade/`, `Relações/` ou `Diário/` fora de `Conversas/raw/`. A poda é exclusiva da camada bruta.
- Não consolidar por consolidar: se uma entrada bruta não gera nem nota nova nem link genuíno, o correto é apagar, não forçar uma nota permanente fraca só pra "aproveitar" o material.
- Regra original (revogada em 2026-07-13 por decisão direta do Raphael, ver [[Curadoria retroativa de sessões históricas e vigilância diária via Ollama (2026-07-13)]]): "não fazer captura retroativa de conversas antigas que não passaram por `raw/`". Isso valia para o fluxo do dia a dia, mas não impede uma curadoria retroativa pontual e explicitamente pedida sobre o histórico de sessões do Claude Code (`~/.claude/projects/*.jsonl`) — o que já foi feito uma vez (22 sessões desde o nascimento) e pode se repetir sob pedido direto. Fora desse pedido explícito, o padrão continua sendo: a camada bruta nasce da conversa ao vivo, não de reconstrução artificial do passado.
