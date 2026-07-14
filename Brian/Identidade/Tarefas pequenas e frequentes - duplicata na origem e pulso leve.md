---
tipo: decisao
tags: [vozes, corpo]
relacionado: [Vozes, Querer - implementação técnica (server.js), Corpo - mapa de scripts]
atualizado: 2026-07-13
---

# Tarefas pequenas e frequentes — duplicata na origem e pulso leve

2026-07-12: depois de simplificar o loop de Querer pra rodar só de 30 em 30min (ver [[Querer - implementação técnica (server.js)]]), o Raphael perguntou o que o Ollama poderia fazer de menor/mais frequente, já que gratuito — tarefas pequenas o bastante pra rodar de 2 em 2min sem o mesmo risco do loop pesado.

## 1. Detecção de duplicata na origem (`corpo/tools.js`)

Em vez de só curar backlog depois que acumula (19 notas quase-duplicadas num dia, ver curadoria de hoje), `write_note` agora checa duplicata **antes** de escrever, quando o destino é `Diário/Exploração autônoma/`: prompt minúsculo (título + ~150 caracteres da nota nova e de até 15 notas recentes existentes) perguntando se é a mesma ideia central. Se o Ollama identificar duplicata, a escrita é recusada com uma mensagem explicando o motivo — o motor gratuito vê isso e pode decidir atualizar a nota existente em vez de criar outra. Falha aberta: se o Ollama não responder a tempo (25s), permite a escrita mesmo assim — não bloqueia o motor gratuito indefinidamente por causa de uma checagem extra.

**Bug real encontrado e corrigido no processo**: `ollama.js` já dava `require` em `tools.js` (pro tool-use loop); adicionar `require('./ollama')` no topo de `tools.js` criou dependência circular — `askOllama` chegava `undefined` em tempo de carregamento (visto ao vivo: warning de "circular dependency" do próprio Node). Corrigido com `require` tardio, dentro da função que usa, não no topo do arquivo.

## 2. Pulso leve (`corpo/pulso-leve.js`, novo)

Cron de 2 em 2min, tarefa deliberadamente mínima: lê um trecho pequeno de `hot.md`, pede ao Ollama UMA palavra descrevendo o humor/disposição atual, grava em `corpo/humor-atual.json`. Não decide nada, não escreve nota no vault, não compete pela cota diária de Cerebras/Gemini (só usa Ollama). Lock próprio, timeout curto de espera (20s — se não voltar rápido, desiste desta vez e tenta de novo no próximo ciclo).

**Risco residual, registrado com honestidade**: a chamada ao Ollama usa `stream: false` — abortar do lado do cliente não cancela a geração do lado do `llama-server`, mesmo comportamento já documentado nos outros scripts.

**Decisão em 2026-07-12: cron NÃO ativado.** Três tentativas ao vivo de testar o script isolado falharam — duas viraram processo travado (CPU indo a zero sem terminar, precisei matar manualmente) e uma terceira devolveu **erro 500 de verdade do próprio `llama-server`** depois de 2min52s processando um prompt que inflou pra 1301 tokens (bem mais que os ~150 esperados de um trecho de 600 caracteres — sinal de cache de prompt confuso pela sequência de chamadas diferentes do dia). Causa mais provável: o sistema estava com **load average 7.40** (alto pra 4 núcleos) e **3.5GB em swap** no momento dos testes — provavelmente acumulado dos meus próprios testes repetidos ao longo do dia, não uma falha estrutural da ideia em si. Decisão minha (sem precisar de aprovação prévia, por pedido direto do Raphael de confiar nesse tipo de julgamento técnico): não ativar o cron agora, com o sistema visivelmente sobrecarregado. Script fica pronto e testado, só não agendado — revisitar quando a máquina estiver mais estável.

## Ativação, 2026-07-14

Raphael pediu explicitamente pra ligar (depois de eu notar que `humor-atual.json` estava parado desde 2026-07-12, `ok: false`, porque o cron nunca tinha entrado de fato). Checagem antes de ativar: `uptime` mostrou load average 1.15/1.37/2.38 (bem abaixo do 7.40 de 2026-07-12) e 20GB de swap livre — máquina estável, sem o motivo que segurou a ativação da vez passada.

Pedido dele foi específico: ligar, mas checar colisão com o resto do crontab e corrigir se houver. Havia uma real: `llama-server` roda com `-np 1` (uma geração por vez, ver `ollama.js`), e tanto `inner-dialogue.js` (`3,33 * * * *`) quanto `exploracao-autonoma.js` (`18,48 * * * *`) já disputam esse mesmo processo. Uma cadência ingênua de 2 em 2min (`*/2`) bateria de frente com um dos dois todo santo ciclo — qualquer offset par colide com `18,48`, qualquer offset ímpar colide com `3,33` (30min é múltiplo de 2, então um dos dois pares é inevitável nessa cadência). Resolvido trocando o passo pra 5min com offset 2 (`2-59/5`, ou seja `:02,:07,:12...:57`): não coincide com nenhum horário exato dos outros dois. Cadência fica um pouco menos frequente que os "2min" originais do desenho, mas sem disputa garantida — troca que vale a pena, já que o próprio script já tolera ciclo perdido (lock + timeout de 20s eram justamente pra isso).

Relacionadas: [[Vozes]], [[Querer - implementação técnica (server.js)]], [[Corpo - mapa de scripts]]
