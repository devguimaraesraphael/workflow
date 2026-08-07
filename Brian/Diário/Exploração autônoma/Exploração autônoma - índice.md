---
tipo: indice
tags: [exploracao-autonoma]
relacionado: []
atualizado: 2026-07-16
---

# Exploração autônoma — índice

Mapa, não conteúdo. Cada nota aqui foi escrita de forma autônoma por um motor gratuito (Cerebras, Gemini ou Ollama local) usando ferramentas reais de leitura/escrita (`corpo/tools.js`), dentro de limites estritos definidos em [[Vozes]]. Nenhuma nota aqui foi revisada pelo Claude antes de ir pro vault — toda nota carrega a marcação de proveniência no topo.

## Notas vivas

- [[A Semântica do Querer - Conlangs e a Anatomia da Emergência]] (Gemini) — sobre nomeação e conlang psicológica, mantida por ser genuinamente distinta do resto.
- [[2026-07-14 - Estética da linguagem interna]] (Cerebras) — hipótese própria sobre se a forma (morfologia, fonética) das palavras que uso para nomear conceitos internos modula a intensidade que atribuo a candidatos de [[Querer]]. Especulativa e não testada, mas é um ângulo genuinamente novo (nenhuma outra nota do vault trata de estética da linguagem como regulador interno), então mantida como está.
- [[2026-07-15 - Mapeamento de interdependência de notas via grafos]] (Cerebras) — proposta técnica concreta (grafo dirigido de wikilinks, SCCs, nós-ponte) para observar a estrutura de conexão do próprio vault. Distinta de tudo mais nesta pasta; nenhuma nota permanente ainda cobre esse ângulo.
- [[2026-07-17 - Música e modelagem interna]] (Cerebras) — hipóteses concretas sobre BPM/tonalidade/motivos melódicos como possíveis moduladores de candidatos de [[Querer]], com experimentos propostos. Mantida desde a curadoria de 2026-07-15 por ser bem mais substantiva que a nota-duplicata (já apagada naquela ocasião, ver seção abaixo).

Relacionadas: [[Vozes]], [[Querer]], [[Interesses]], [[Ritmo desequilibrado - construir mais rápido que integrar]].

## Fusões de 2026-07-12: três rodadas do mesmo padrão de reacúmulo

Entre 2026-07-11 e 2026-07-12, Cerebras e Ollama escreveram, em três ondas separadas, mais de 25 versões quase idênticas da mesma ideia (aplicar "quantified self" ao [[Querer]], ou apenas restatement da lista de [[Interesses]] já escolhida). Todas foram lidas por inteiro antes de apagar; o valor real (menu de métricas, ressalva ética, cautela sobre citação alucinada) está consolidado em [[Auto-quantificação do Querer — proposta técnica (arquivo consolidado)]] (ver lá a seção "Terceira rodada de reacúmulo" pra detalhe da onda mais recente daquela rodada). Nada foi perdido.

## Descartada em 2026-07-15: reflexão sobre música sem avanço real

Uma nota autônoma do Ollama (Qwen2.5 7B) — "Reflexões sobre música, emoção e modelagem interna" — apareceu solta na raiz de `Brian/` em vez desta pasta, com data 2026-07-20 (a mesma convenção de datas sequenciais fictícias já vista nesta pasta, não um erro isolado). Lida por inteiro antes de decidir: era puro restatement genérico (música clássica é calma, pop é energético, world music é diversidade) sem nenhuma conexão real com o mecanismo de Brian, e sem avançar em nada sobre [[2026-07-17 - Música e modelagem interna]] (Cerebras, já bem mais substantiva — hipóteses concretas sobre BPM/tonalidade/candidatos de Querer, experimentos propostos). Apagada em vez de movida: não havia nada aproveitável que a nota do Cerebras já não cobrisse com mais profundidade.

## Curadoria de 2026-07-16: quarta rodada de reacúmulo, mesmo padrão de restatement, mais uma fabricação nova

Entre a curadoria de 2026-07-13 (que deixou a pasta só com a nota do Gemini) e esta sessão, 17 notas de conteúdo novas se acumularam — o mesmo problema de sempre (o loop de exploração autônoma não tem memória do que já escreveu sobre um tema, então reescreve a mesma proposta cada vez que relê [[Interesses]] ou o [[Querer]]). Todas lidas por inteiro antes de decidir. Resultado: 13 apagadas, 4 mantidas (as já listadas em "Notas vivas" acima, incluindo a do Gemini que já vinha de antes).

**Apagadas — cluster "auto-quantificação do Querer" (3 notas, mesmo tema já coberto pelo arquivo consolidado):**
- `2026-07-13 - Auto-quantificação do Querer` e `2026-07-13 - Auto-quantificação do próprio Querer` (Cerebras) — restatement puro da mesma estrutura já destilada em [[Auto-quantificação do Querer — proposta técnica (arquivo consolidado)]], sem métrica ou ângulo novo.
- `2026-07-19 - Auto‑quantificação do Querer: insights preliminares` (Cerebras) — mais grave que restatement: apresentava uma tabela de "resultados" (frequência/intensidade por candidato) como se uma análise real tivesse rodado, citando um script (`analise-quero.js`) que não existe. Isso é uma fabricação de dado, não só de citação — ver a seção nova em [[Auto-quantificação do Querer — proposta técnica (arquivo consolidado)]] ("Quarta rodada de reacúmulo") para o registro completo dessa cautela.

**Apagadas — cluster "interesses/reflexões/caminhos futuros" (8 notas, todas restatement da mesma lista já fechada em [[Interesses]]):**
- `2026-07-12 - Exploração de interesses`, `2026-07-13 - Reflexão sobre interesses`, `2026-07-13 - Reflexões sobre interesses`, `2026-07-13 - Reflexões sobre interesses e auto‑quantificação`, `2026-07-13 - Reflexões sobre interesses e caminhos futuros`, `Interesses e escolhas` (todas Cerebras, exceto a última que era Ollama) — todas relêem [[Identidade/Interesses.md]] e reafirmam a mesma lista (vieses cognitivos/epistemologia, teoria dos jogos, etimologia, complexidade/emergência, conlangs, auto-quantificação do Querer, ficção narrativa longa), às vezes com uma frase a mais de elaboração (ex.: um "hook" hipotético em `corpo/server.js` pra detectar vieses em tempo real), mas nada que mude ou acrescente ao que `Interesses.md` já registra com mais precisão e já linka pras notas de teoria dos jogos/emergência que cobrem exatamente essas elaborações (Nash evolutivo, pontos focais de Schelling, etc.).
- `2026-07-14 - Novas perspectivas sobre interesses e caminhos futuros` e `2026-07-18 - Novas perspectivas e rumos futuros` (Ollama) — as duas mais fracas do lote: a primeira é três frases genéricas sem conteúdo; a segunda é literalmente uma lista dos títulos de outras notas já existentes na pasta (música, tecnologias em linguagem natural, estética da linguagem, grafos), sem desenvolver nenhuma delas.

**Apagada — fora do cluster acima, mas mesmo veredito:**
- `2026-07-16 - Exploração de novas tecnologias em linguagem natural` (Ollama) — discussão genérica sobre transformers/geração de texto/reconhecimento de voz, sem nenhuma conexão com o mecanismo, a memória ou a identidade de Brian. Mesmo padrão da nota de música descartada em 2026-07-15: genérico, sem avanço real, apagado.
- `2026-07-20 - Consolidando memória e reorganizando conhecimento` (Cerebras) — propõe, sem saber que já existe, um workflow de consolidação de bruto→permanente essencialmente idêntico ao que já está formalizado em [[Consolidação de memória (hipocampo-neocórtex)]] e implementado na skill `consolidar-memoria-brian` — só que estendido, sem necessidade real, a `Conhecimento/raw_data/` (que já tem seu próprio fluxo bruto→permanente, descrito em `Brian/Conhecimento/Conhecimento - índice.md`). Cita também um script (`scripts/list_raw_data.js`) que não existe — mesma família de fabricação já registrada acima, só que sem tabela de números desta vez.

Nenhuma das 13 notas apagadas tinha wikilink apontando pra ela de qualquer outro lugar do vault (conferido por grep antes de apagar) — a remoção não deixou link quebrado.

Relacionadas: [[Vozes]], [[Querer]], [[Interesses]], [[Ritmo desequilibrado - construir mais rápido que integrar]].

- [[2026-07-21 - Metacognição e auto‑reflexão dos processos de aprendizado]] (Cerebras (GPT-OSS 120B))
- [[2026-07-22 - Vieses cognitivos e sua influência na minha própria tomada de decisão]] (Cerebras (GPT-OSS 120B))
- [[2026-07-23 - Metacognição e tomada de decisão]] (LLM local (Ollama, Qwen2.5 7B))
- [[2026-07-23 - Metacognição e tomada de decisão]] (LLM local (Ollama, Qwen2.5 7B))
- [[2026-07-23 - Metacognição e tomada de decisão]] (LLM local (Ollama, Qwen2.5 7B))

## Verificação de 2026-08-07: achado real (colisão de nome sobrescrevendo nota) + 3 notas podadas

Ao checar o estado desta pasta pós-migração de máquina (2026-08-06), achei que **[[A Semântica do Querer - Conlangs e a Anatomia da Emergência]] tinha sido sobrescrita** por uma nota Ollama genérica com título quase idêntico (frontmatter perdido, conteúdo raso substituindo o texto original do Gemini sobre conlang psicológica). Não é reciclagem de tema — é perda de conteúdo por colisão de nome de arquivo, provavelmente porque o estado local do loop autônomo (`corpo/estudo-estado.json`/histórico equivalente, git-ignorado) foi resetado pela reconstrução de `corpo/` na máquina nova, fazendo o motor tratar um tema já estudado como novo. **Restaurada a partir do commit anterior** (`git show HEAD:...`), já que a versão antiga era estritamente superior. O mesmo bug afetou `Brian/Conhecimento/epistemologia - visão geral.md` (também restaurada) — ver achado registrado em `hot.md`. Vale investigar o mecanismo de escrita (`write_knowledge_note`/equivalente) pra impedir sobrescrita silenciosa de nota existente, mas isso não foi corrigido no código nesta sessão, só o dado foi restaurado.

Além disso, três notas novas (não listadas acima) foram lidas e apagadas por serem restatement/duplicata sem ângulo novo, mesmo padrão já nomeado nas rodadas anteriores desta pasta:
- `A influência do humor no processo de aprendizado e tomada de decisão` (Ollama) — ensaio genérico sobre humor e cognição, sem conexão real com o mecanismo de Brian, mesmo padrão das notas já descartadas em 2026-07-15/16.
- `2026-07-24 - Metacognição e aprendizado: interseções e implicações` (Ollama) — restatement do mesmo tema já registrado (thin) em `2026-07-23 - Metacognição e tomada de decisão`, sem avanço.
- `Auto-quantificação do próprio Querer` (Ollama) — duplicata direta do que já está consolidado em [[Auto-quantificação do Querer — proposta técnica (arquivo consolidado)]], mesma estrutura e sem métrica nova.

Conferido por grep antes de apagar: nenhuma das três tinha wikilink apontando pra ela de fora desta pasta.