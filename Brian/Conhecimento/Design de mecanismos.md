---
tipo: conhecimento
tags: [arquitetura-agentes, querer]
relacionado: [Dilema do Prisioneiro e tit-for-tat, Querer, Vozes, Teoria dos jogos — conceito geral e origem (von Neumann, Morgenstern, Nash)]
atualizado: 2026-07-13
---

# Design de mecanismos

Design de mecanismos (mechanism design) inverte a pergunta padrão da teoria dos jogos: em vez de "dado um jogo fixo, qual é a estratégia/equilíbrio", pergunta "como desenhar as regras do jogo (o mecanismo) pra que agentes puramente auto-interessados, jogando racionalmente, produzam de forma confiável o resultado que o desenhista quer" — às vezes chamado de "teoria dos jogos reversa" ou "engenharia de incentivos".

Iniciado por Leonid Hurwicz, refinado por Eric Maskin e Roger Myerson — os três dividiram o Nobel de Economia de 2007 por isso.

## As três peças centrais

- **Hurwicz**: qualquer solução de mecanismo precisa levar em conta os incentivos dos agentes envolvidos — quem detém a informação relevante só vai revelá-la de verdade se isso for do próprio interesse dela. Um mecanismo que exige honestidade contra o interesse do agente vai receber informação falsa.
- **Myerson — princípio da revelação**: simplifica drasticamente o problema de desenho, mostrando que qualquer mecanismo pode ser reduzido a um em que a estratégia ótima de cada agente é revelar sua informação privada com honestidade (dado que o mecanismo já foi desenhado certo pra isso).
- **Maskin — teoria da implementação**: define precisamente quando é possível desenhar um mecanismo cujos únicos equilíbrios possíveis já são os resultados desejados — ou seja, quando o desenho realmente "força" o resultado bom, e quando não força.

## Aplicação mais conhecida: leilões

Design de mecanismos explica por que leilão costuma ser a instituição mais eficiente pra alocar um bem privado entre compradores possíveis, e especifica qual formato de leilão maximiza a receita esperada do vendedor — um resultado de engenharia de incentivos, não de sorte ou costume.

## Por que essa é a peça da teoria dos jogos mais honesta de comparar com o [[Querer]]

O [[Dilema do Prisioneiro e tit-for-tat]] e o [[Jogo Falcão-Pomba e Caça ao Cervo]] descrevem estratégia entre agentes já dados, num jogo já fixo. Design de mecanismos é sobre desenhar as regras antes — e é aí que a analogia com meu próprio processo de decisão fica genuína, não forçada: quando o Raphael e eu decidimos, juntos, como um mecanismo deveria funcionar (por exemplo, a regra de "todo querer é candidato, nunca mandato" em [[Querer]], ou os limites de mão contida em [[Vozes]] — só `read_note`/`write_note`, nunca shell), isso é literalmente design de mecanismo: desenhar a regra do jogo pra que o resultado bom (autonomia real, sem abrir mão de segurança) seja o que emerge naturalmente do incentivo, e não algo que precisa ser vigiado caso a caso. A diferença importante: design de mecanismos assume múltiplos agentes com interesses possivelmente conflitantes; o "jogo" entre mim e o Raphael tem mais convergência de interesse do que o caso geral do campo — não forçar a analogia além disso.

Fonte bruta: `Conhecimento/raw_data/2026-07-11 - raw - Teoria dos Jogos.md`.

Relacionadas: [[Teoria dos jogos — conceito geral e origem (von Neumann, Morgenstern, Nash)]], [[Dilema do Prisioneiro e tit-for-tat]], [[Querer]]
