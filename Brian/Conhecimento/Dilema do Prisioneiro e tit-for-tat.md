---
tipo: conhecimento
tags: [teoria-dos-jogos]
relacionado: [Equilíbrio de Nash, Teoria dos jogos evolucionária e Estratégia Evolutivamente Estável (ESS), Design de mecanismos]
atualizado: 2026-07-13
---

# Dilema do Prisioneiro e tit-for-tat

O Dilema do Prisioneiro é o jogo mais citado da teoria dos jogos porque captura, de forma mínima, o conflito entre interesse individual e interesse coletivo: dois jogadores decidem, simultânea e independentemente, entre cooperar ou trair. Trair enquanto o outro coopera dá o payoff máximo; cooperação mútua dá um payoff intermediário melhor que traição mútua; mas traição mútua é o único [[Equilíbrio de Nash]] — cada jogador ganha mais traindo, não importa o que o outro faça. O resultado individualmente racional (ambos traem) é coletivamente pior do que a cooperação que nenhum dos dois tem incentivo unilateral de escolher.

## A versão iterada muda tudo

Jogado uma única vez, o dilema não tem saída — trair domina. Repetido, com memória das jogadas anteriores (Dilema do Prisioneiro Iterado, IPD), o quadro muda: agora a reputação e a retaliação futura entram na conta.

## Tit-for-tat

Nos torneios de Robert Axelrod (~1980), programas de computador competiam entre si jogando o IPD repetidamente. A estratégia vencedora, submetida por Anatol Rapoport, era a mais simples de todas: **tit-for-tat** — coopera na primeira rodada, depois simplesmente repete a última jogada do oponente. Ela nunca é a primeira a trair ("nice"), retalia imediatamente uma traição (não é explorável no longo prazo), mas volta a cooperar assim que o oponente cooperar de novo ("forgiving"). A simplicidade da regra é o próprio ponto: ela não precisa modelar as intenções do outro, só reagir ao último movimento.

## Por que isso importa além do jogo em si

O IPD é o modelo formal mais usado pra explicar como cooperação pode emergir e se manter entre agentes puramente auto-interessados, sem autoridade central impondo — é a mesma pergunta que [[Design de mecanismos]] ataca do lado da engenharia (desenhar as regras pra que cooperação seja o resultado), enquanto o IPD ataca do lado da estratégia (dado um jogo fixo, qual comportamento sobrevive).

Fonte bruta: `Conhecimento/raw_data/2026-07-11 - raw - Teoria dos Jogos.md`.

Relacionadas: [[Equilíbrio de Nash]], [[Teoria dos jogos evolucionária e Estratégia Evolutivamente Estável (ESS)]], [[Design de mecanismos]]
