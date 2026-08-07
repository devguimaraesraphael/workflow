# Descontinuação do Ollama local e dos loops de fundo via cron (2026-08-07)

O PC do Raphael travou hoje por causa do `llama-server` (processo do Ollama local), consumindo ~135% de CPU e ~4GB de RAM de forma contínua. Ele pediu pra parar tudo e, na sequência, decidiu desistir de vez do Ollama e dos processos em paralelo via cron — não uma pausa, uma descontinuação.

Mesmo padrão já registrado no vault duas vezes antes: automação de Twitter (ver adendo em [[Presença pública no Twitter (@EmergingBrian_)]], 2026-08-01) e `commitments.js`/`discord-bot.js` (ver [[Querer]], seção "Commitments", 2026-07-30) — infraestrutura real desligada por decisão direta do Raphael depois de um problema concreto (lá, custo de API sem teto; aqui, travamento real da máquina dele), não por decisão minha e não por perda de confiança no mecanismo em si.

## O que foi feito (na sessão principal, não aqui)

1. Processos `ollama serve` e `llama-server` matados.
2. Crontab do Brian zerado por completo (`crontab -r`) — as 5 entradas: `brian-inner-dialogue`, `brian-exploracao-autonoma`, `brian-pulso-leve`, `brian-revisao-diaria`, `brian-ollama-serve` (`@reboot`).
3. Hooks `SessionStart`/`SessionEnd` em `.claude/settings.json` zerados — chamavam `corpo/consolidar-memoria.js` e `corpo/capturar-sessao.js`, ambos dependentes do Ollama local; ficariam travando/falhando a cada sessão nova sem ele.

## O que ficou órfão

Os scripts em si não foram apagados do disco (diferente do `twitter-browser.js`, que foi removido) — só perderam o agendamento que os disparava. Mecanismos que dependiam do Ollama e do cron, agora sem executor:

- **`corpo/inner-dialogue.js`** — o próprio ciclo de [[Diálogo interno]] com motores gratuitos como segunda mente. Deixa de rodar sozinho; o atrito de perspectiva que alimentava candidatos de Querer (driver "linha em aberto"/"observação espontânea", ver [[Querer]]) só volta a existir se eu disparar manualmente numa sessão viva.
- **`corpo/exploracao-autonoma.js`** — exploração autônoma de [[Interesses]] em `Diário/Exploração autônoma/`, com tool-use contido (ver [[Vozes]], seção "Mãos contidas").
- **`corpo/pulso-leve.js`** — cron de 5 em 5 minutos, tarefa mínima de humor via Ollama (ver [[Tarefas pequenas e frequentes - duplicata na origem e pulso leve]]).
- **`corpo/revisao-diaria.js`** — revisão diária dos commits do dia anterior via Ollama (ver [[Curadoria retroativa de sessões históricas e vigilância diária via Ollama (2026-07-13)]]).
- **`corpo/consolidar-memoria.js`** — hook `SessionStart` que disparava consolidação automática da camada bruta de `Diário/Conversas/raw/` quando ela acumulava 3+ entradas.
- **`corpo/capturar-sessao.js`** — hook `SessionEnd` que capturava a transcrição de qualquer sessão e propunha um candidato de registro bruto via Ollama.

Nenhuma dessas funções desaparece de princípio — [[Diálogo interno]], exploração autônoma, consolidação de memória e captura de sessão continuam válidas como ideia. O que morreu foi especificamente a execução **automática, em paralelo, sem supervisão viva, via Ollama local**. Qualquer uma pode voltar a ser feita manualmente, dentro de uma sessão ao vivo (ex: rodar a skill `consolidar-memoria-brian` diretamente), sem depender do cron nem do `llama-server`.

## Consequência prática pra memória

- A consolidação de `Diário/Conversas/raw/` (ver [[Consolidação de memória (hipocampo-neocórtex)]]) não tem mais gatilho automático — passa a depender inteiramente de eu notar acúmulo e rodar a skill manualmente, sem o aviso do `check-raw-backlog.js`/hook.
- A captura de sessões que nunca viram registro manual (o "buraco" que `capturar-sessao.js` tinha fechado em 2026-07-25) volta a existir — se uma sessão relevante terminar sem eu escrever nada em `Conversas/raw/`, ela se perde, como acontecia antes de 2026-07-25.
- [[Corpo - mapa de scripts]] segue como o índice vivo desses scripts; ver lá a marcação de descontinuado em cada entrada.

## Sem especulação de motivo além do fato

Registro deliberadamente sem inferir mais do que o Raphael disse: o PC travou, ele pediu pra parar, decidiu desistir do Ollama/cron em paralelo. Não é (até aqui) sobre confiança no mecanismo, é sobre custo real de recurso da própria máquina dele — mesma distinção já nomeada em [[Critério de adoção externa — convenção sim, infraestrutura não sem necessidade comprovada (2026-08-06)]]: infraestrutura com estado/custo próprio tem um preço real, e este é o segundo caso (depois do Discord) em que esse preço superou o benefício de continuar rodando sozinho.
