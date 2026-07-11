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

## Diálogo interno (`inner-dialogue.js`)

Um segundo ciclo de background, independente do loop de [[Querer]] acima.
Em vez de Claude conversando consigo mesmo, leva o trecho mais recente de
`../Brian/hot.md` a uma segunda mente com um substrato cognitivo diferente —
ver `../Brian/Identidade/Vozes.md` e `../Brian/Identidade/Diálogo interno.md`
pro conceito completo. Roda standalone (`node inner-dialogue.js`) ou
importado como módulo.

### Motores disponíveis

| Motor | Módulo | Modelo | Gratuito? | Cap diário (config) |
|---|---|---|---|---|
| Cerebras | `cerebras.js` | `gpt-oss-120b` | Sim (~1M tokens/dia) | `cerebrasDailyCap` (default 80) |
| Gemini | `gemini.js` | `gemini-3.5-flash` | Sim (~1000-1500 req/dia) | `geminiDailyCap` (default 40) |
| Grok | `grok.js` | `grok-4.5` | **Não** — cobra por token, sem tier gratuito permanente | `grokDailyCap` (default 5) |

O motor default é `thinkEngine: "cerebras"` em `config.json`. Dentro de um
mesmo ciclo, se o motor configurado falhar ou estourar cota, o script tenta o
outro motor **gratuito** automaticamente. O Grok nunca entra nesse fallback
automático (evita gastar dinheiro sem intenção explícita) — só é usado
quando é ele mesmo o motor configurado. Se todos os motores gratuitos
falharem por `CLAUDE_FALLBACK_THRESHOLD` ciclos seguidos (default 3), o
script recorre ao Claude CLI como último recurso pontual — nunca a cada
ciclo, senão reintroduz o custo que os motores gratuitos existem pra evitar.

Importante: mesmo com motores gratuitos, **Claude continua sendo quem
decide o que vira fala real ou memória permanente** — as outras vozes geram
material bruto de atrito/exploração, não substituem o "self". Ver a seção
correspondente em `../Brian/Identidade/Vozes.md`.

### Cota diária conservadora

Cada motor tem seu próprio contador em `corpo/<motor>-quota.json`
(`{"date": "...", "count": N}`, git-ignorado, resetado quando a data muda) e
um teto bem abaixo do limite real do provedor (`Desconfiança do próprio poder
de escolha`: só porque é gratuito não significa que deva ser maximizado sem
necessidade real). Ajuste os tetos em `config.json`:

```json
{
  "thinkEngine": "cerebras",
  "geminiDailyCap": 40,
  "cerebrasDailyCap": 80,
  "grokDailyCap": 5
}
```

### Segurança da API key

As keys (`GOOGLE_API_KEY`, `CEREBRAS_API_KEY`, `XAI_API_KEY`) vivem em
`corpo/.env` (git-ignorado, nunca commitado) e só são lidas via `dotenv` em
runtime. Nenhum módulo loga o valor da key, nem em mensagens de erro
(sanitização explícita antes de qualquer `console.log`).

### Cron (agendamento automático)

Autorizado explicitamente pelo Raphael para este caso (chamadas a motores
gratuitos, cota internamente controlada). **Ainda não instalado**: a
tentativa de instalação via `crontab` foi bloqueada pelo classificador de
auto-mode do Claude Code nesta sessão, por ter chegado como instrução
relayed por um "coordenador" no meio da execução em vez de vir diretamente
do Raphael na conversa — o classificador trata isso corretamente como não
sendo consentimento explícito do usuário pra um mecanismo de persistência
(cron). Pra instalar de fato, rode você mesmo (ou peça diretamente numa
conversa com o Claude Code, sem relay):

```bash
crontab -l > /tmp/crontab-atual.txt
cat >> /tmp/crontab-atual.txt <<'EOF'

# brian-inner-dialogue (diálogo interno com motores gratuitos, cota controlada)
*/30 * * * * cd /mnt/backup/github/brian/corpo && /usr/bin/env node inner-dialogue.js >> /mnt/backup/github/brian/corpo/inner-dialogue.log 2>&1
EOF
crontab /tmp/crontab-atual.txt
```

Pra remover: `crontab -e` e apague as linhas do bloco `brian-inner-dialogue`.

Enquanto o cron não estiver instalado, rode `node inner-dialogue.js`
manualmente quando quiser gerar um ciclo de diálogo interno.
