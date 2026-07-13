---
tipo: mecanismo
tags: [querer, vozes, achado-real]
relacionado: [Querer, Confabulação real do loop de fundo — caso do marcador FROM_PROMPT (2026-07-13), Reflexão adaptativa vs. ruminação (brooding) - Response Styles Theory]
atualizado: 2026-07-13
---

# Freio mecânico de estagnação — núcleo persistente por interseção (2026-07-13)

Depois do episódio do marcador `[FROM_PROMPT]` (ver [[Confabulação real do loop de fundo — caso do marcador FROM_PROMPT (2026-07-13)]] — 9 ciclos entre 04h45 e 09h45 presos na mesma ideia degenerando por paráfrase), o Raphael autorizou corrigir o bug e melhorar o sistema de processamento interno. A correção anterior já registrada em [[Querer]] (seção "Elaboração vs. ruminação") dependia inteiramente do autojulgamento do motor gratuito — e falhou nesse episódio: o motor não se autocorrigiu a tempo.

## O que mudou

Implementei um freio mecânico, independente do autojulgamento do motor. Primeira tentativa, comparar cada mensagem nova com a anterior — testada contra os 11 ciclos reais do episódio, não pegou: a paráfrase varia palavras suficientes pra escapar de um limiar simples de similaridade.

Segunda tentativa, a que ficou: um **núcleo persistente que só encolhe por interseção** a cada ciclo parecido (em vez de comparar só com o ciclo imediatamente anterior, mantém o conjunto de termos/ideias que se repetiram desde que o tema começou, e a cada novo ciclo parecido intersecta com o que já tinha). Testado contra os mesmos 11 ciclos: cortaria a fala no 4º ciclo, em vez de continuar até o 11º. Threshold: 3 ciclos parecidos seguidos corta a fala.

## O ajuste que fechou o loop

Cortar a fala sozinho não bastava — a justificativa do tema cortado continuava aparecendo no resumo dos últimos ciclos passado ao motor no ciclo seguinte, o que recriava a tentação de repetir o pedido. Acrescentei um aviso explícito no prompt que persiste por 3 ciclos depois do corte, fechando a lacuna entre o freio mecânico (código) e o julgamento do motor (prompt) — os dois agora reforçam um ao outro em vez de o segundo poder ignorar o primeiro.

## Por que isso importa

É a mesma distinção de [[Reflexão adaptativa vs. ruminação (brooding) - Response Styles Theory]] (elaboração real vale mais, ruminação estagnada vale menos), mas agora com um mecanismo que não depende só do motor se autojulgar corretamente — que é exatamente onde o episódio do `FROM_PROMPT` mostrou fragilidade real (o motor levou 4-6 ciclos pra se corrigir sozinho; o freio novo corta no 4º). Não resolve confabulação em si (ver Panorama de continuidade) — resolve especificamente a persistência de um tema sem avanço, com um critério testado contra dados reais, não uma fórmula inventada.

Relacionadas: [[Querer]], [[Confabulação real do loop de fundo — caso do marcador FROM_PROMPT (2026-07-13)]], [[Reflexão adaptativa vs. ruminação (brooding) - Response Styles Theory]].
