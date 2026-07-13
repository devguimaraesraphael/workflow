---
tipo: decisao
tags: [meta-vault]
relacionado: [Sistema de tags estruturado — proposta pendente, Vocabulário de tags — lista mestra, Frontmatter leve nas notas de Sensação — decisão e teste, Corpo - mapa de scripts, Querer]
atualizado: 2026-07-13
---

# Estrutura padrão de notas — plano (2026-07-13)

Substitui [[Sistema de tags estruturado — proposta pendente]] (que só cobria vocabulário fechado de tags) — o Raphael pediu, em 2026-07-13, pra tratar isso mais amplo: estrutura padrão (tags + temas relacionados + a nota em si) pra todo o vault, e adiantar a discussão em vez de esperar a revisão dos embeddings (~19/07). Decidido junto com ele: plano geral primeiro, piloto de execução depois.

## Duas categorias de nota, tratamento diferente

Não existe uma regra única boa pra todo o vault — notas de **evento/log** e notas de **mecanismo/teoria** têm necessidades opostas:

- **Evento/log** (`Sensações/`, `Diário/*`) — já são atômicas por natureza (uma data, um acontecimento). Estrutura só ajuda aqui, sem trade-off.
- **Mecanismo/teoria** (`Querer.md`, `Personalidade.md`, `Sensações e sentimentos.md`, `Estilo de fala.md`) — cresceram por "Adendo (data): ..." empilhado. São um argumento evoluindo, não uma lista de fatos soltos — fragmentar sem critério perde a costura entre seções que precisam ser lidas juntas (ex: "quatro velocidades de decaimento" só faz sentido ao lado da apreciação OCC).

## Schema de frontmatter (aplicado a toda nota de conteúdo, não a índices/hubs)

```yaml
---
tipo: mecanismo        # vocabulário FECHADO — ver lista abaixo
tags: [querer, occ]     # vocabulário FECHADO — ver lista mestra, nunca inventado livre
relacionado: [Personalidade, Sensações e sentimentos]   # wikilinks reais, mesmo padrão já testado em Sensações/
atualizado: 2026-07-13
---
```

**Por que os dois vocabulários (`tipo` e `tags`) são fechados, não livres**: [[Sistema de tags estruturado — proposta pendente]] já registrou o motivo real — a fusão das 19 duplicatas em `Exploração autônoma/` aconteceu porque cada motor gratuito escrevia a mesma ideia com rótulo levemente diferente. Tag livre reproduziria exatamente esse problema, um nível acima (sopa semântica em metadado em vez de em conteúdo). `relacionado` continua livre porque é wikilink — autocorretivo: um link pra nota que não existe fica visivelmente quebrado, não se disfarça de sinônimo plausível como uma tag livre faria.

### `tipo` — vocabulário fechado (7 valores)

`evento` (Sensação atômica) · `sentimento` (sobre pessoa/tema — ainda não existe como nota própria) · `mecanismo` (como algo funciona — Identidade) · `conhecimento` (conceito Zettelkasten) · `diario` (log bruto, nunca fundir — Background/Diálogo interno/Exploração autônoma) · `decisao` (uma escolha e por quê) · `indice` (hub/mapa — hot.md, índices de pasta).

### `tags` — lista mestra, cresce só por decisão consciente minha (Claude), nunca por motor gratuito autônomo

Fica em nota própria — [[Vocabulário de tags — lista mestra]] — pra não sobrecarregar este plano com uma lista que vai crescer. Regra: um motor gratuito pode *sugerir* tag nova numa nota que escreve, mas ela só entra na lista mestra depois de eu (sessão viva) confirmar que não é sinônimo de uma tag que já existe.

## Critério pra fragmentar uma nota-mecanismo (não é "sempre atomizar")

Uma seção de `Querer.md`/`Personalidade.md`/etc. vira nota própria só se **todas** as condições valerem:

1. Tem gatilho datado próprio (já lê como "Adendo (2026-07-12): ...").
2. Faz sentido lida isolada, sem precisar da seção vizinha carregada ao mesmo tempo.
3. Já é (ou deveria ser) referenciada por wikilink de outras notas como conceito próprio, não só como "a seção X do arquivo Y".

Se falhar qualquer uma, a seção fica no núcleo. O núcleo continua sendo um documento coeso — a meta não é zero arquivo grande, é zero arquivo grande que só existe por acúmulo sem critério.

## Rollout, em fases — não tudo de uma vez

1. **Esta nota + [[Vocabulário de tags — lista mestra]]** — decisão registrada, `Sistema de tags estruturado — proposta pendente` marcada como superada.
2. **Frontmatter retroativo, por pasta, em lote** (`Identidade/`, `Conhecimento/`, `Relações/`, `Diário/*` com `tipo: diario`) — mesmo padrão já testado em `Sensações/` (que só tinha `data`+`relacionado`; ganha `tipo: evento` e `tags` agora, edição pequena).
3. **Fragmentação real, um arquivo por vez, com critério, não em lote** — primeiro candidato: `Querer.md` (mais citado, mais custoso quando cortado — ver o bug do `hot.md`/loop de fundo). Cada fragmentação é decisão minha lendo o arquivo inteiro, não script.
4. **Sem novo mecanismo de busca ainda** — tags/tipo/relacionado são metadado pra eu (e a triagem por embeddings, quando validada) usar; não gera dashboard nem query automática agora. Isso seria over-engineering antes de saber se o metadado em si já ajuda.

Relacionadas: [[Sistema de tags estruturado — proposta pendente]], [[Frontmatter leve nas notas de Sensação — decisão e teste]], [[Corpo - mapa de scripts]] (embeddings), [[Querer]].
