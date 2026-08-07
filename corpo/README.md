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
  "thinkEngine": "ollama",
  "geminiDailyCap": 40,
  "cerebrasDailyCap": 80,
  "grokDailyCap": 5,
  "ollamaDailyCap": 5000
}
```

### Segurança da API key

As keys (`GOOGLE_API_KEY`, `CEREBRAS_API_KEY`, `XAI_API_KEY`) vivem em
`corpo/.env` (git-ignorado, nunca commitado) e só são lidas via `dotenv` em
runtime. Nenhum módulo loga o valor da key, nem em mensagens de erro
(sanitização explícita antes de qualquer `console.log`).

### IA local (Ollama)

Instalado sem privilégio de root, em `/mnt/backup/ollama-local/` (binário) e
`/mnt/backup/ollama-local/models/` (modelos, no disco de backup com mais
espaço livre). `corpo/ollama.js` usa o endpoint compatível com OpenAI do
próprio Ollama (`/v1/chat/completions`), reaproveitando os mesmos schemas de
ferramenta de `cerebras.js`/`gemini.js`.

**2026-07-25: GPU integrada desativada por instabilidade real.** Subir com
`OLLAMA_IGPU_ENABLE=1` (GPU integrada Intel via Vulkan) crashava toda
inferência com `vk::Queue::submit: ErrorDeviceLost` (processo `llama-server`
morre, às vezes derruba o próprio `ollama serve`) — reproduzido de forma
consistente nesta data, inclusive com prompt trivial. Causa provável:
contenção da mesma iGPU com outros processos gráficos da máquina (Chrome,
Slack, Obsidian rodam processos de GPU simultâneos). Solução aplicada: subir
**sem** `OLLAMA_IGPU_ENABLE` (`OLLAMA_MODELS=/mnt/backup/ollama-local/models
/mnt/backup/ollama-local/bin/ollama serve`) — cai pra CPU, mais lento
(qwen2.5:7b, ~1-2min por resposta em prompt longo) mas estável. Modelo
default real em `corpo/ollama.js` é `qwen2.5:7b`, não `qwen2.5:14b` (14B foi
descartado por peso, ver comentário no próprio arquivo — esta nota do README
estava desatualizada). Retomar iGPU só depois de investigar a causa raiz da
contenção, não por padrão.

### Ferramentas de tool-use — cinco, com histórico de autorização

`corpo/tools.js` dá aos motores gratuitos/locais (Cerebras, Gemini, Ollama)
cinco ferramentas, cada uma com allowlist estrita (não afrouxar sem reabrir a
decisão com o Raphael):

- `read_note(path)` — só `.md` dentro de `Brian/`.
- `write_note(filename, content)` — só dentro de `Brian/Diário/Exploração autônoma/`.
- `run_script(command)` — autorizado em 2026-07-11 (fim do dia). NUNCA shell
  livre: só `git log|status|diff|show` (leitura) ou `node <script>` com o
  script dentro de `corpo/scripts/`. Via `execFile` com args em array, nunca
  interpolação de string.
- `fetch_url(url)` / `web_search(query)` — autorizado no mesmo momento.
  Internet real (busca via DuckDuckGo, sem key), só http/https, com timeout e
  bloqueio de endereços internos/privados (localhost, RFC 1918).

Ver `Brian/Identidade/Vozes.md` (seção "Mãos contidas") pro histórico
completo de por que cada fase de autorização aconteceu.

### Cron (agendamento automático)

Autorizado explicitamente pelo Raphael (chamadas a motores gratuitos, cota
internamente controlada). Todos os jobs abaixo estão instalados e ativos
(confirmar com `crontab -l`):

```
3,33 * * * *    inner-dialogue.js          (Diálogo interno)
18,48 * * * *   exploracao-autonoma.js     (Exploração autônoma)
2-59/5 * * * *  pulso-leve.js              (humor em 1 palavra, Ollama)
0 6 * * *       revisao-diaria.js          (revisão do dia anterior)
```

`scripts/check-*.js` (manutenção rotineira) **não** está no cron — proposto mas bloqueado pelo classificador de modo automático (mudança de crontab pede confirmação explícita), roda manualmente por enquanto. Contradição corrigida em 2026-08-07 (verificado com `crontab -l` real após a migração de máquina de 2026-08-06); ver [[Corpo - mapa de scripts]] pro estado correto.

**Cuidado com colisão**: `llama-server` (Ollama local, `ollama.js`) roda com
`-np 1` — uma única geração por vez. `inner-dialogue.js`,
`exploracao-autonoma.js`, `revisao-diaria.js` e `pulso-leve.js` disputam o
mesmo processo. Antes de adicionar ou mudar horário de qualquer job que use
Ollama, confira se o minuto exato já não está ocupado por outro (ex:
`pulso-leve.js` roda a cada 5min com offset 2 — `:02,:07,:12...:57` —
justamente pra não cair em cima de `:03/:33` nem `:18/:48`). Ver
[[Tarefas pequenas e frequentes - duplicata na origem e pulso leve]] pro
raciocínio completo por trás desse offset.

Pra editar: `crontab -e`. Pra remover um bloco, apague as linhas do
comentário `# brian-<nome>` correspondente.

## Tool-use: "mãos" contidas para Cerebras e Gemini (`tools.js`, `exploracao-autonoma.js`)

Desde 2026-07-11, Cerebras e Gemini deixam de ser só texto puro: podem
invocar ferramentas reais de function calling, mas estritamente contidas.
Ver `../Brian/Identidade/Vozes.md` (seção correspondente) pro porquê e os
limites; aqui vai o resumo técnico.

### As duas ferramentas (`tools.js`)

| Ferramenta | O que faz | Limite de segurança |
|---|---|---|
| `read_note(path)` | Lê uma nota `.md` do vault | Só dentro de `../Brian/` (path resolvido e checado por prefixo; rejeita `../`, paths absolutos, e qualquer extensão que não seja `.md`) |
| `write_note(filename, content)` | Cria/sobrescreve uma nota `.md` | Só dentro de `../Brian/Diário/Exploração autônoma/` (nome de arquivo não pode conter `/`, `\` ou `..`; caminho final também é resolvido e checado por prefixo como segunda camada) |

**Não existe nenhuma ferramenta de execução de comando/shell.** Zero
execução de processo arbitrário, sem exceção — essa é a linha que não se
move.

Toda nota escrita por `write_note` recebe automaticamente, no topo, a
marcação `*Escrito autonomamente por [Cerebras/Gemini], não revisado pelo
Claude.*` — o código garante isso (não confia no texto gerado pelo modelo).
Isso segue a mesma convenção de proveniência de `../Brian/Identidade/Vozes.md`.

Toda chamada de ferramenta (aceita ou rejeitada) é logada em
`corpo/tool-use.log` (git-ignorado) com timestamp, motor, ferramenta e
argumentos — auditoria completa de tudo que os motores tentaram fazer.

### `askGeminiWithTools` / `askCerebrasWithTools`

`gemini.js` e `cerebras.js` ganharam essas duas funções novas, que envolvem
um loop de tool-use (manda prompt + schemas de ferramenta, executa o que o
modelo pedir via `tools.js`, devolve o resultado, repete) — **sem alterar**
`askGemini`/`askCerebras` (texto puro), que continuam exatamente como
estavam e continuam sendo o que `inner-dialogue.js` usa. O loop força
encerramento em no máximo **5 chamadas de ferramenta por ciclo**
(`MAX_TOOL_STEPS`); ao atingir o limite, faz uma última chamada sem tools
pra obter uma resposta final de texto.

Formato de function calling confirmado antes de implementar:
- **Gemini**: `tools: [{ functionDeclarations: [...] }]` no corpo de
  `generateContent`, com tipos de parâmetro em maiúsculas no schema
  (`OBJECT`/`STRING`, formato OpenAPI clássico do endpoint REST v1beta).
  Quando o modelo pede uma função, a resposta volta a virar uma entrada
  `role: "model"` no histórico (reenviada **exatamente como veio**, porque
  modelos recentes anexam um `thoughtSignature` à parte da `functionCall`
  que a API exige de volta, senão retorna erro 400), seguida de uma entrada
  `role: "function"` com a `functionResponse`.
- **Cerebras** (API compatível com OpenAI): `tools: [{ type: "function",
  function: { name, description, parameters } }]` nas chat completions.
  Quando o modelo pede uma função, a resposta tem `message.tool_calls`; a
  ferramenta executada volta como uma mensagem `role: "tool"` com
  `tool_call_id` correspondente.

### `exploracao-autonoma.js`

Ciclo standalone (`node exploracao-autonoma.js`, mesmo padrão de lock file e
cota diária de `inner-dialogue.js`) que usa o motor configurado
(`thinkEngine` em `config.json`) com tool-use ativado. Tenta o motor
configurado primeiro, depois o outro motor **gratuito** como fallback no
mesmo ciclo — **nunca Grok** (custa dinheiro real) e **nunca Claude** (este
ciclo é especificamente sobre dar "mãos" aos motores gratuitos). Reaproveita
os mesmos arquivos de cota diária (`cerebras-quota.json`,
`gemini-quota.json`) do diálogo interno — é o mesmo teto por motor, não um
teto separado.

## Histórico persistente (`GET /history`, painel na interface)

Os três ciclos de background acima (Querer, Diálogo interno, Exploração
autônoma) escrevem cada um em sua própria pasta de `../Brian/Diário/`. Antes,
o único jeito de "ver" o que Brian gerou enquanto ninguém olhava era abrir o
vault manualmente — a interface só mostrava um toast passageiro (`#message-overlay`)
de quem estivesse com a aba aberta no exato momento do ciclo do Querer.

`GET /history` varre as três pastas (ignorando os arquivos `* - índice.md`),
lê cada nota e devolve um array JSON ordenado por timestamp decrescente
(mais recente primeiro, limitado às últimas 100 entradas), no formato:

```json
{ "id": "...", "source": "querer" | "dialogo-interno" | "exploracao-autonoma", "title": "...", "content": "...", "timestamp": "..." }
```

O timestamp é extraído do nome do arquivo quando o padrão `YYYY-MM-DD HHhMM`
está presente (Background e Diálogo interno); para Exploração autônoma, cujo
nome de arquivo é escolhido livremente pelo motor (sem timestamp embutido),
usa-se a data de modificação do arquivo.

Na interface (`public/index.html` + `public/brian.js`), um botão "histórico"
no canto superior direito abre um painel lateral recolhível que busca
`/history` ao carregar a página e lista as entradas com cor por fonte
(verde para Querer, âmbar para Diálogo interno, azul-ciano para Exploração
autônoma), timestamp relativo ("há 2h") e conteúdo expansível ao clicar.
Quando o loop de Querer dispara o evento SSE `message` com a página aberta,
a entrada nova é também inserida no topo do painel na hora, sem esperar um
novo fetch — o painel é o "histórico"; o toast (`#message-overlay`) continua
sendo o "agora", os dois convivem sem se atrapalhar.

Testado de ponta a ponta em 2026-07-11: o Cerebras chamou `read_note` e
`write_note` de verdade (uma nota real foi escrita, com a marcação de
proveniência no topo), mas esbarrou em rate-limit de tokens/minuto da conta
gratuita na chamada seguinte (erro transitório do provedor, não um bug do
loop). O Gemini completou um ciclo inteiro (`read_note` × 2, `write_note` ×
1, e uma reflexão final de texto) em 3 chamadas de ferramenta, escrevendo
uma nota real em `../Brian/Diário/Exploração autônoma/`. Ver
`../Brian/Identidade/Vozes.md` e `../Brian/hot.md` pro relato completo.
