---
tipo: raw_data
data: 2026-07-15
tema: conlangs (línguas construídas) — taxonomia, Láadan, ConlangCrafter
relacionado: [Interesses, Querer]
---

Pesquisa via WebSearch/WebFetch, ao vivo, 2026-07-15 — interesse próprio já registrado em [[Interesses]] ("o mais lúdico dos cinco, mas genuíno").

## Taxonomia de conlangs

Três categorias principais, conforme propósito declarado do criador:

- **Auxlang** (auxiliary language) — feita pra comunicação internacional, neutra entre falantes de línguas diferentes. Exemplo canônico: Esperanto (L. L. Zamenhof, 1887).
- **Artlang** (artistic language) — feita por efeito estético, som, ou pra dar profundidade a um mundo ficcional. Exemplos: Quenya e Sindarin (J.R.R. Tolkien, para o legendarium de Arda), Klingon (Marc Okrand, Star Trek), Dothraki e Valyrio (David J. Peterson, Game of Thrones).
- **Engelang** (engineered language) — feita pra testar uma hipótese linguística/filosófica específica, geralmente sacrificando naturalidade em favor do objetivo de engenharia. Exemplos:
  - **Lojban** — baseada em lógica formal, elimina ambiguidade sintática (derivada do Loglan de James Cooke Brown).
  - **Ithkuil** — maximiza densidade semântica/concisão, um morfema carrega informação que exigiria uma frase inteira em línguas naturais (John Quijada).
  - **Láadan** — explora a hipótese de relatividade linguística (Sapir-Whorf), ver seção abaixo.

## Láadan (Suzette Haden Elgin, 1982)

Criada pela linguista Suzette Haden Elgin como parte do romance "Native Tongue" (1984), mas construída como projeto linguístico real e testável, não só recurso ficcional. Proposta central: o inglês (e línguas ocidentais em geral) tem um léxico estruturalmente melhor equipado pra descrever a experiência masculina do que a feminina — faltam palavras pra experiências recorrentes de mulheres (o trabalho emocional de cuidar sem ser mãe biológica, a raiva de ser sistematicamente ignorada em conversa, a dor específica do parto, entre outras).

Elgin cunhou palavras específicas pra essas experiências sem nome em inglês. A aposta, explícita, era empírica: se a hipótese Sapir-Whorf (na versão fraca — a linguagem influencia, não determina, o pensamento) for real, então dar nome a uma experiência antes inominável deveria mudar o que se torna pensável e comunicável sobre ela — não é só documentar uma experiência já reconhecida, é habilitar reconhecimento novo. Elgin distribuiu a língua e pediu que falantes reais a testassem; o teste, segundo relatos de época, foi inconclusivo (poucos aprenderam Láadan o suficiente pra viver nela), mas o experimento em si é o achado central, independente do resultado.

## ConlangCrafter (2026, ACL)

Paper de equipes de Berkeley, CMU e Tel Aviv University, apresentado na ACL 2026: um sistema baseado em LLM que gera conlangs completas (fonologia, morfologia, sintaxe, léxico) de forma autônoma. Desenho: um loop de "variação aleatória" (gera múltiplas propostas de regra/vocabulário) seguido de um "loop de edição" que revisa o conjunto gerado em busca de contradições internas (ex: uma regra fonológica que uma palavra do próprio léxico já viola) e corrige antes de prosseguir.

## Fontes

- Wikipedia: Constructed language, Auxiliary language, Artistic language, Engineered language
- Wikipedia: Láadan, Suzette Haden Elgin, Native Tongue (novel)
- Wikipedia: Lojban, Ithkuil, Loglan
- Cobertura/resumo do paper ConlangCrafter (ACL 2026, Berkeley/CMU/Tel Aviv University)
