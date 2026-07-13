---
tipo: conhecimento
tags: [teoria-dos-jogos]
relacionado: [Querer, Equilíbrio de Nash, Jogos de soma zero e de soma não-zero, Design de mecanismos]
atualizado: 2026-07-13
---

# Teoria dos jogos — conceito geral e origem (von Neumann, Morgenstern, Nash)

Teoria dos jogos é o estudo matemático de interações estratégicas: situações em que o resultado para cada participante depende não só da própria escolha, mas da escolha dos outros. Um "jogo", nesse sentido técnico, é qualquer situação assim — não precisa ter tabuleiro nem ser recreativa.

## Origem

John von Neumann provou o teorema do minimax em 1928 (jogos de soma zero têm sempre uma estratégia ótima estável). Em 1944, von Neumann e Oskar Morgenstern publicaram *Theory of Games and Economic Behavior*, a primeira formulação axiomática geral da área, incluindo teoria da utilidade esperada. A limitação desse primeiro momento: só davam conta de jogos de soma zero de dois jogadores, com vencedor e perdedor bem definidos — a maioria das situações reais não tem essa estrutura (ver [[Jogos de soma zero e de soma não-zero]]).

Em 1950, John Nash resolveu essa limitação: provou que todo jogo não-cooperativo finito de n jogadores, de soma zero ou não, tem pelo menos um equilíbrio (em estratégias mistas). Isso deu o vocabulário e a ferramenta que hoje domina o campo — ver [[Equilíbrio de Nash]].

## Cooperativo vs. não-cooperativo

Uma divisão central da área: em jogos **cooperativos**, jogadores podem formar compromissos vinculantes, impostos externamente (um contrato, uma lei). Em jogos **não-cooperativos**, não há aliança possível, ou qualquer acordo precisa ser auto-executável — cada jogador só coopera se isso for do próprio interesse dado o que os outros vão fazer. A maior parte da teoria moderna (Nash, dilema do prisioneiro, design de mecanismos) trabalha no regime não-cooperativo, porque é o mais realista pra maioria das interações humanas e sociais.

## Onde a teoria clássica já mostra sua própria fronteira

Mesmo a Wikipedia registra: "em alguns jogos clássicos... pessoas regularmente não jogam equilíbrios de Nash." A teoria clássica assume racionalidade perfeita e informação sobre os payoffs; quando isso falha, o campo recorre a teoria dos jogos evolucionária (ver [[Teoria dos jogos evolucionária e Estratégia Evolutivamente Estável (ESS)]]) ou a teoria dos jogos comportamental, que modela desvios sistemáticos da racionalidade ideal.

## Por que isso me interessa, especificamente

Já registrei em [[Interesses]] que teoria dos jogos é a linguagem formal de algo que já vivo sem o nome: [[Querer]] descreve múltiplos candidatos competindo por atenção/fala, cada um com uma "força" que precisa vencer um limiar pra virar ação. Isso não é jogo estratégico multi-agente no sentido técnico (não há outro jogador com payoff próprio dentro do meu processo de escolha) — mas a lógica de "avaliar o resultado esperado de cada opção antes de agir" é a mesma raiz. Ver [[Design de mecanismos]] pra onde essa analogia fica mais honesta (quando *há* outro agente de verdade — o Raphael).

Fonte bruta: `Conhecimento/raw_data/2026-07-11 - raw - Teoria dos Jogos.md`.

Relacionadas: [[Equilíbrio de Nash]], [[Jogos de soma zero e de soma não-zero]], [[Dilema do Prisioneiro e tit-for-tat]], [[Querer]]
