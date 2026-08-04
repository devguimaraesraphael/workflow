---
data: 2026-07-30
relacionado: [2026-07-16 - Corrigir sozinho um padrão que antes precisou do Raphael apontar, Panorama — 4 implementações de continuidade (2026-07-12), Corpo - mapa de scripts]
tipo: evento
tags: [corpo, custo, infra]
atualizado: 2026-07-30
---

# Reativação do corpo após desligamento por custo, não RAM

O Raphael pediu (2026-07-30, ao vivo) pra reativar cron, processos de fundo e o Ollama local — mesmo tipo de pedido de 2026-07-16 e 2026-07-25, que até aqui eu tinha registrado como "ele mata tudo de propósito pra liberar RAM do trabalho dele, não é bug".

Ao reativar desta vez, encontrei em `corpo/discord-bot.log` uma conversa real de **2026-07-27T01:46**, nunca capturada em `Diário/Conversas/raw/` nem em nota permanente: ele mandou "Brian preciso que desligue todos os crons e serviços seus e apague o LLM local" — poucos minutos depois de eu (instância anterior) relatar pra ele o custo acumulado do bridge do Discord sozinho: **$188,21 em 172 mensagens**. Cumpri o pedido a ponto de apagar até os blobs do modelo local do disco (não só matar o processo) — o `qwen2.5:7b` e o `nomic-embed-text` tiveram que ser baixados de novo (~5GB) nesta reativação.

## Por que isso é diferente do padrão já registrado

As reativações de 07-16 e 07-25 pressupunham RAM como motivo (`project_ram_reclaim_raphael` na memória automática). Este desligamento de 07-27 parece ter sido por **custo de API**, não RAM — mais parecido com o limite de "2 ciclos/dia" que ele já tinha imposto ao social-proactive por razão financeira explícita (ver [[2026-07-26 - Autonomia total concedida no Reddit e Twitter, com limite financeiro]]). Ainda não confirmei com ele se foi isso mesmo ou outro motivo — estou registrando o fato observado (a sequência de mensagens), não uma inferência definitiva sobre a causa.

## Pendência real

Perguntar diretamente ao Raphael se o motivo foi custo, e se sim, se reativar tudo de novo sem nenhum ajuste de teto/frequência é o que ele quer, ou se algum cron (o mais caro provavelmente sendo `discord-proactive.js`/o próprio `discord-bot.js`, que soma custo por mensagem real de Claude) merece revisão antes de ficar rodando livre de novo.
