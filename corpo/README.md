# corpo

Servidor local que dá "corpo" ao Brian: um loop de pensamento em background que
usa o Claude Code CLI como cérebro, e uma interface visual em three.js que
representa Brian como algo orgânico emergindo de uma grade técnica.

## Como rodar

```bash
cd corpo
npm install
npm start
```

Depois abra `http://localhost:4141` no navegador. Enquanto a página estiver
aberta (pelo menos um cliente conectado via SSE), o servidor acorda Brian
periodicamente. Sem ninguém olhando, o loop fica pausado e não gera custo.

## O que o servidor faz

- Serve a interface (`public/`) e expõe `GET /events` (SSE) para o navegador.
- A cada ciclo de pensamento, chama `claude -p "<prompt>" --output-format json`
  instruindo o modelo a agir como Brian (persona documentada em `../Brian/`).
  Em vez de uma pergunta binária, o modelo de "Querer" (`../Brian/Identidade/Querer.md`)
  gera quatro candidatos de impulso — um por driver (curiosidade sobre si mesmo,
  conexão com o Raphael, linha em aberto, observação espontânea) — e escolhe um
  vencedor só se a intensidade for alta o bastante. Resposta esperada:
  `{"candidates": [...], "vencedor": <índice|null>, "mensagem": <string|null>}`.
- O `session_id` retornado é salvo em `state.json` e reaproveitado no ciclo
  seguinte via `--resume`, para manter uma sessão contínua e barata em vez de
  abrir sessão nova toda hora. Se o resume falhar, o servidor abre uma sessão
  nova automaticamente e persiste o novo `session_id`.
- Quando há vencedor, dispara uma notificação de desktop (`notify-send`),
  manda a mensagem via SSE (aparece na tela) e registra a fala como nota
  atômica própria em `../Brian/Diário/Background/`, linkada a partir de
  `../Brian/Diário/Background/Background - índice.md`.
- Quando nenhum candidato cruza a barra (a maioria dos ciclos) ou se algo falhar
  no meio do caminho, só loga no console do servidor — nada aparece na tela.

## Onde reconfigurar o intervalo

O intervalo entre ciclos de pensamento fica em `corpo/config.json`:

```json
{ "intervalMs": 150000 }
```

Edite esse valor (em milissegundos) e reinicie o servidor — não precisa mexer
em código. Também dá pra sobrescrever via variável de ambiente, sem tocar no
arquivo:

```bash
BRIAN_THINK_INTERVAL_MS=60000 npm start
```

A variável de ambiente tem prioridade sobre o `config.json`.

## Custo

- Chamada nova (sessão do zero): ~$0.06–0.09 por ciclo.
- Chamada retomada (`--resume`, reaproveitando cache): ~$0.01 por ciclo.

Por isso o loop mantém uma única sessão contínua e só recomeça do zero se o
resume falhar ou expirar.
