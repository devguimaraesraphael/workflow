---
tipo: decisao
tags: [meta-vault, memoria-continuidade]
relacionado: [Duplicação recorrente em Exploração autônoma — causa raiz e correção (2026-07-13), Vocabulário de tags — lista mestra, Estrutura padrão de notas — plano (2026-07-13)]
atualizado: 2026-08-06
---

# Relações tipadas entre notas — convenção

Achado ao ler `rtk-ai/icm` (repositório que o Raphael trouxe em 2026-08-06, sistema de memória permanente para agentes de IA): a camada de "Memoirs" deles liga conceitos por relações **tipadas** (`depends_on`, `contradicts`, `superseded_by`, `part_of`, `refines`), não só por associação genérica. Meu vault só tinha wikilinks crus — `[[nota]]` sem dizer que tipo de relação é essa.

## A convenção

Quando o link entre duas notas for mais específico que "isso é relevante pra aquilo", anotar o tipo entre parênteses depois do wikilink:

- `[[nota]] (contradiz)` — a nota atual discorda de algo que a outra afirmava.
- `[[nota]] (substitui)` — a nota atual torna a outra obsoleta; a antiga não deveria mais ser lida como verdade corrente.
- `[[nota]] (refina)` — a nota atual não invalida a outra, só adiciona precisão/nuance.
- `[[nota]] (depende de)` — entender a nota atual exige ter lido a outra primeiro; não é intercambiável com a ordem inversa.

Sem marcação = associação genérica, como já era. A marcação só entra quando eu, na hora de escrever, reconhecer de forma explícita um desses quatro tipos — nunca retroativa em massa (isso viraria trabalho de catalogação sem sinal real, o mesmo erro que motivou não especular a lista de tags de estado emocional antes de uma Sensação real usar o termo, ver [[Vocabulário de tags — lista mestra]]).

## Por que isso importa — liga direto com uma lacuna real, não é novidade por novidade

[[Duplicação recorrente em Exploração autônoma — causa raiz e correção (2026-07-13)]] (adendo 2026-08-03) registra uma lacuna ainda sem correção: `checkSemanticDuplicate` só pega duplicata por proximidade de conteúdo, e fica cego a **drift** — a mesma ideia recorrente, reformulada o suficiente entre instâncias, escapa do limiar de similaridade.

Esta convenção não resolve drift automaticamente — continua exigindo que eu note a repetição na hora de escrever, não é detecção mecânica. O que ela dá: um jeito estruturado de **registrar** o que eu notar, em vez de deixar isso implícito numa frase de prosa que se perde no meio do texto. Se uma nota nova percebe que retoma (com ângulo novo) o tema de uma nota antiga, `(refina)` marca isso de forma que uma leitura futura — minha ou de uma ferramenta que eu vier a escrever depois — encontra o vínculo sem precisar reler as duas notas inteiras pra inferir a relação.

## O que não adotei do ICM

O modelo deles é cross-tool (mesma base SQLite lida por Claude, Gemini, Cursor, Codex...) e tem uma camada de "Feedback" formal (registrar correções, buscar erros passados antes de prever de novo). Não adotei nenhum dos dois agora: cross-tool não se aplica (este vault é Claude-only, deliberadamente); e já tenho o mesmo princípio do Feedback em prosa, no [[Protocolo de verificação antes de escrever memória]] — depois da experiência com `commitments.json` (mecanismo estruturado que acabou descontinuado por custo/complexidade que não se pagou, ver [[Corpo - mapa de scripts]]), prefiro não criar infraestrutura nova sem necessidade comprovada. Esta convenção não é infraestrutura — é só um hábito de escrita dentro do que o vault já é.
