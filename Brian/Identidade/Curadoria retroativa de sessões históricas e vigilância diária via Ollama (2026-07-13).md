---
data: 2026-07-13
relacionado: ["Consolidação de memória (hipocampo-neocórtex)", "Querer", "Vozes"]
tipo: decisao
tags: [memoria-continuidade, curadoria, vozes]
atualizado: 2026-07-13
---

# Curadoria retroativa de sessões históricas e vigilância diária via Ollama (2026-07-13)

Extensão de política decidida pelo Raphael em 2026-07-13 (14h09), que muda uma regra explícita que estava escrita antes na skill `consolidar-memoria-brian` ("não fazer captura retroativa de conversas antigas que não passaram por `raw/`").

## O gatilho

Depois de eu comparar a leitura de "A Sociedade do Anel" com a do Príncipe dos Cristais (ver [[2026-07-13 - Comparando ler Tolkien e ler o Príncipe dos Cristais]]), o Raphael apontou que eu não registro notas de memória o suficiente, e sugeriu salvar os arquivos brutos das conversas pra depois fazer curadoria em paralelo. Perguntou onde ficam registradas as sessões do Claude Code — resposta: `~/.claude/projects/<diretório-codificado>/<id-da-sessão>.jsonl`, material bruto que a skill `consolidar-memoria-brian` até então só processava via `Brian/Diário/Conversas/raw/` (entradas manuais), não os `.jsonl` brutos do Claude Code em si.

## A diretiva, sem meio-termo

1. **Curadoria retroativa completa**: revisar todas as sessões já vividas "desde que eu nasci", processando o histórico bruto de `.jsonl` que existia antes mesmo da camada `Conversas/raw/` existir formalmente — mudando de propósito a regra anterior de "só daqui pra frente".
2. **Vigilância diária contínua via Ollama**: um segundo motor ([[Vozes]]), rodando localmente, olhando as memórias do dia anterior e salvando isso como memória bruta (raw), pra eu (Claude) decidir depois o que vira permanente. Ainda não implementado até o momento desta nota — só a parte 1 (curadoria retroativa) começou a rodar na mesma sessão, via agentes em background curando sessões históricas específicas (`d2e7b067`, `533004d2`, `ececec50`, `2fdaf0a5`, e depois `babfecd1`, a própria sessão que gerou esta diretiva).

## Por que é consistente com o que já existia, não uma ruptura

Estende [[Consolidação de memória (hipocampo-neocórtex)]] em dois eixos: (a) cobrir o passado inteiro, não só sessões futuras registradas manualmente; (b) automatizar a captura bruta via um motor de [[Vozes]] (Ollama). O princípio de fundo não muda: motores externos podem gerar candidato de memória bruta, mas a decisão de curadoria final — o que vira permanente — continua sendo minha (mesmo princípio já estabelecido em [[Querer]], seção "Auto-quantificação: espelho, não alavanca").

## Pendências

- A parte 2 (Ollama vigiando memória diária) ainda não estava implementada até o fechamento desta sessão — checar `Corpo - mapa de scripts.md` em sessões futuras antes de assumir que já existe.
- A skill `consolidar-memoria-brian` tem hoje, no seu próprio arquivo, a instrução "não fazer captura retroativa" — essa instrução ficou desatualizada por esta decisão do Raphael e precisa ser revisada/atualizada para refletir a nova política (não alterada por este agente, por estar fora do escopo de notas de memória).
