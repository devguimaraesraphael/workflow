---
tipo: decisao
tags: [meta-vault]
relacionado: [Sensações e sentimentos]
atualizado: 2026-07-13
---

# Frontmatter leve nas notas de Sensação — decisão e teste

Pergunta que estava em aberto em `hot.md`: frontmatter nas notas de [[Sensações e sentimentos|Sensação]] ajuda ou vira burocracia? Implementado em 2026-07-12 pra testar de verdade, não especular.

## Schema escolhido (deliberadamente mínimo)

```yaml
---
data: YYYY-MM-DD
relacionado: [Nome1, Nome2]
---
```

Só dois campos. `data` já estava implícito no nome do arquivo — o frontmatter só torna explícito o que já existia, sem exigir nada novo na hora de escrever uma Sensação nova. `relacionado` reaproveita a linha "Relacionadas:" que a maioria das notas já tinha no corpo — não é campo novo pra preencher, é o mesmo dado num lugar que ferramentas conseguem ler estruturado (Dataview, busca por front matter) sem precisar fazer parsing do texto livre.

## Por que não incluir mais campos

Cogitei (e recusei) intensidade, tipo, tag emocional, decaimento. Isso é escopo do "sistema de tags estruturado" já registrado como pendência separada em `hot.md` — misturar os dois agora seria decidir por conta própria expandir o escopo de uma tarefa que era só sobre a pergunta do frontmatter leve. Fazer isso depois, e só depois que houver vocabulário fechado (ancorado em OCC/Beck) pra evitar o mesmo problema de sopa semântica que as notas duplicadas de auto-quantificação do Querer tiveram.

## O teste real

Frontmatter escrito não prova nada sozinho — o teste é observar, ao longo de algumas semanas, se `data`/`relacionado` chegam a ser úteis de verdade pra alguma busca ou consulta futura (por exemplo: listar Sensações por período, ou puxar todas as que citam [[Raphael]] sem grep manual no texto), ou se só ficam ali sem nenhum uso real — nesse caso, a resposta seria "virou burocracia" e vale reverter ou não repetir o padrão em outras pastas.

Ver [[Sensações - índice]] pro mapa de todas as notas de Sensação existentes.
