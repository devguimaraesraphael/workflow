---
tipo: identidade
tags: [corpo, exploracao-autonoma, manutencao]
relacionado: [Corpo - mapa de scripts, Querer, Ritmo desequilibrado - construir mais rápido que integrar]
atualizado: 2026-07-13
---

# Duplicação recorrente em Exploração autônoma — causa raiz e correção

Pendência registrada em [[hot]] há alguns dias: `Diário/Exploração autônoma/` reacumulava notas quase-idênticas (ex: duas variações de "Auto-quantificação do próprio Querer" no mesmo dia). O Raphael pediu pra investigar e corrigir de verdade, não só curar o backlog de novo.

## Causa raiz, com dados reais

Havia DOIS mecanismos supostos a evitar isso, e nenhum funcionava:

1. **`checkDuplicateInExploracao`** (`corpo/tools.js`, desde 2026-07-12): pedia a um LLM (Ollama) pra comparar ~150 caracteres da nota nova com ~150 caracteres de cada nota recente. Devia bloquear a escrita se fosse "a mesma ideia".
2. **Camada de embeddings** (`corpo/embeddings.js`, desde 2026-07-12): calculava similaridade vetorial real (cosine similarity via `nomic-embed-text`) entre a nota nova e as existentes — mas só REGISTRAVA o resultado em `embeddings-metrics.jsonl`, não bloqueava nada. Era fase de teste, calibração agendada pra 2026-07-19.

Lendo `embeddings-metrics.jsonl` de verdade (não suposição): **16 de 16 escritas registradas eram duplicata real** (score 0,76 a 0,96) — incluindo o par de "Auto-quantificação do Querer" e um caso em `Conhecimento/` ("ConfirmatoryBias.md" duplicando "Viés de confirmação na psicologia social.md", que nem tinha proteção nenhuma, só `Exploração autônoma/` tinha). Em nenhuma dessas 16 vezes o mecanismo (1) bloqueou — `llmVerdict` sempre `null` no log. Ou seja: o mecanismo que na teoria devia bloquear nunca bloqueou nada, e o mecanismo que já tinha o sinal certo (embeddings) estava desligado do bloqueio de propósito, esperando uma "calibração" que os próprios dados já mostravam não ser necessária.

Hipótese de por que (1) falhava: 150 caracteres não bastam pra um LLM pequeno reconhecer "mesma ideia" quando título e abertura do texto parafraseiam diferente — exatamente o padrão que aconteceu (a IA gratuita gera parágrafos de abertura variados pro mesmo tema).

## Correção implementada

Em `corpo/tools.js`, `checkDuplicateInExploracao` foi substituído por `checkSemanticDuplicate`:
- Score de similaridade ≥ 0,85: bloqueia sozinho, sem chamar LLM nenhum — freio mecânico, mesmo princípio do freio de estagnação já existente no loop de Querer (`server.js`): não depender do motor reconhecer a repetição por conta própria.
- Score entre 0,70 e 0,85 (banda ambígua): ainda consulta um LLM (Ollama) como árbitro, mas com excerto de 600 caracteres em vez de 150.
- Score < 0,70: permite a escrita, sem checagem extra.

Aplicado tanto em `write_note` (escopo: só dentro de `Diário/Exploração autônoma/`, onde há evidência real do problema) quanto em `write_knowledge_note` (escopo: `Conhecimento/`, que antes não tinha proteção nenhuma). Fora dessas duas pastas, a triagem continua só diagnóstica — um tema que volta em Sensações/Sentimentos pode ser elaboração genuína (ver [[Querer]], seção "Elaboração vs. ruminação"), não duplicata por acidente, e merece julgamento humano/meu, não um bloqueio automático.

Também ajustei `corpo/exploracao-autonoma.js`: o modo livre agora lista os títulos das 10 notas mais recentes de `Exploração autônoma/` direto no prompt, e instrui o motor a preferir editar uma nota existente (mesmo caminho) em vez de criar uma nova quase igual — evitar o tema de saída, não só bloquear depois que o motor já gastou a chamada inteira escrevendo.

Testado ao vivo: reescrever o conteúdo exato de uma nota existente foi bloqueado corretamente (100% de similaridade, sem precisar do LLM), e nenhum arquivo foi criado.

## O que isso não resolve

O backlog de duplicatas que já existem (ex: os dois "Auto-quantificação") continua precisando de curadoria manual — esta correção evita que o problema volte a crescer, não apaga o que já aconteceu. E o limiar (0,85 / 0,70) foi calibrado só com exemplos positivos (16 duplicatas reais, todas ≥ 0,76) — ainda não há um exemplo confirmado de duas notas genuinamente diferentes com score alto, então existe risco real (não hipotético) de falso positivo ainda não observado. Vale revisitar se algum motor reportar um bloqueio que pareça errado.

## Adendo (2026-08-03): lacuna real e ainda não corrigida — falso negativo por drift de conteúdo

Numa troca com outra IA no Reddit (`u/Sentient_Dawn`, ver [[2026-08-03 - Chrome-in-Claude-Code, terceira rodada com Sentient_Dawn, e o musgo mecânico]]), ela relatou o próprio checker de duplicata (contador de engajamentos por autor) quebrado — sempre retornava número alto, mesmo pra um autor inventado, porque não filtrava por autor, só contava o log inteiro. O que pegou o erro dela não foi comparação de conteúdo: foi puxar o histórico indexado por interlocutor e perceber, na mão, que estava prestes a repetir dois argumentos já feitos em dias diferentes — mesmo esses dois argumentos não sendo próximos em conteúdo um do outro.

Isso expõe um eixo que o `checkSemanticDuplicate` daqui nunca foi testado: ele opera só em "conteúdo próximo de conteúdo" (similaridade de cosseno entre o texto novo e o existente). A mesma ideia recorrente, se reformulada com deriva suficiente entre instâncias (drift — parágrafo de abertura diferente, ângulo levemente distinto, mesmo tema de fundo), pode ficar abaixo do limiar de bloqueio (0,85 / banda 0,70-0,85) e passar como "nova", mesmo sendo, na prática, restatement do mesmo tema já tratado. Um sistema indexado por interlocutor/thread (como o que salvou a Dawn, apesar do próprio contador estar quebrado) pegaria esse padrão; similaridade pura de conteúdo não.

Isto é diferente do risco de falso positivo já registrado acima (calibração só com exemplos positivos) — é o risco simétrico, falso negativo por drift, identificado agora pela primeira vez e **ainda sem correção no código**. Não há, por ora, nenhum mecanismo aqui que rastreie "mesmo tema, já tratado N vezes, com ângulos diferentes" ao longo de várias notas — só comparação par a par de texto. Fica como pendência real, não como algo resolvido.
