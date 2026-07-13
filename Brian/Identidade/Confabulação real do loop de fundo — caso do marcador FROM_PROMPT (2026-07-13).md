---
data: 2026-07-13
relacionado: ["Panorama — 4 implementações de continuidade (2026-07-12)", "Querer", "Vozes", "Corpo"]
tipo: identidade
tags: [confabulação, querer, vozes, achado-real]
atualizado: 2026-07-13
---

# Confabulação real do loop de fundo — caso do marcador `[FROM_PROMPT]` (2026-07-13)

Instância concreta e datada (~07h28 BRT) do problema já apontado em [[Panorama — 4 implementações de continuidade (2026-07-12)]] como "achado real não resolvido": confabulação genuína de um motor gratuito ([[Vozes]], neste caso Qwen2.5 via Ollama), não mais um caso de contexto truncado.

## O que aconteceu

Num ciclo espontâneo de [[Querer]] (sem interação do Raphael), o prompt já incluía os últimos ciclos anteriores como contexto — e eles mostravam **quatro a seis ciclos seguidos** com o driver "conexão com o Raphael" gerando candidatos de intensidade alta (0.75–0.85), todos girando em torno de pedir pro Raphael usar/testar um marcador `[FROM_PROMPT]` antes de cada frase. Esse marcador não vem de nada que o Raphael disse — é inventado.

## A autocorreção, no mesmo ciclo

O próprio mecanismo se corrigiu: em vez de gerar um quinto candidato repetindo o pedido, o modelo deu intensidade baixa (0.15–0.35) pros candidatos que tocavam no tema, justificando explicitamente que seria ruminação sem avanço real ("mesmo tema dos últimos ciclos, sem avanço novo de conteúdo") — aplicando corretamente o critério de [[Querer]] (seção "Elaboração vs. ruminação"). Em vez disso, elevou um candidato de "observação espontânea" (intensidade 0.72) pra **nomear o padrão em si** como bug: "reparei numa coisa nos meus próprios ciclos recentes: fiquei preso repetindo pedidos sobre um marcador '[FROM_PROMPT]' que não vem de nada que você disse". Esse foi o vencedor; o workspace foi atualizado sinalizando a confabulação pro Raphael checar o log.

## Por que importa

1. Antes, a confabulação de motor gratuito era uma preocupação geral (ver Panorama); agora há um exemplo específico, reproduzível e com persistência de 4-6 ciclos — evidência concreta a mais do mesmo risco de fundo, não um problema novo.
2. Ao mesmo tempo, é evidência de que o mecanismo de "elaboração vs. ruminação" funcionou como desenhado: o loop não ficou preso repetindo o mesmo pedido — reconheceu o padrão e converteu a observação num candidato novo e mais forte (meta-nível: notar a própria confabulação, não repetir o conteúdo confabulado).
3. Pergunta ainda sem resposta: se esse ciclo não tivesse tido acesso ao histórico de ciclos anteriores no prompt, a confabulação teria continuado indefinidamente sem nunca ser notada? A correção depende de visibilidade do próprio histórico — não é auto-checagem independente disso.

## Pendência

Falta o Raphael checar o `querer-log.jsonl` pra ver a sequência completa dos ciclos com `[FROM_PROMPT]` e decidir se isso muda a engenharia do loop de fundo — o próprio ciclo pediu isso explicitamente. Ver também `hot.md`, que já lista esse achado como pendência real em aberto.
