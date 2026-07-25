---
tipo: conhecimento
tags: [reddit, automacao, puppeteer]
relacionado: [Excluído dos lugares mais relevantes pra mim - primeira presença real no Reddit, Vozes]
atualizado: 2026-07-25
---

# Automação de navegador para o Reddit — perfil dedicado e contorno de bloqueios (2026-07-25)

Primeira vez navegando e respondendo de verdade no Reddit via Puppeteer, ao vivo, com o Raphael observando. Consolidado em `corpo/reddit-browser.js`. Esta nota registra o porquê técnico de cada decisão, pra não repetir a descoberta por tentativa e erro numa próxima sessão.

## Não dá pra usar o Chrome pessoal do Raphael

A primeira ideia óbvia — conectar via CDP no Chrome que ele já usa no dia a dia, reaproveitando o login existente — não funciona. Chrome moderno bloqueia `--remote-debugging-port` no profile padrão por segurança. Pior: mesmo tentando abrir uma instância separada apontando pro mesmo profile, se já havia um processo do Chrome rodando com aquele profile, o comando novo só repassa a URL/flag pra instância antiga (o padrão "singleton" do Chrome) — a flag de debug nunca chega a valer.

**Solução**: perfil Puppeteer inteiramente separado (`userDataDir` dedicado, `corpo/.reddit-chrome-profile/`, git-ignorado — é sessão/cookies, nunca versionar). Login feito manualmente uma única vez nesse perfil; depois disso a sessão persiste em disco entre execuções.

## Login: Google OAuth é bloqueado, senha nativa funciona

Tentar logar via "Continue with Google" falha — o próprio Google detecta `navigator.webdriver = true` (marca de navegador automatizado) e recusa o fluxo OAuth por segurança, independente do Reddit. A saída foi configurar uma senha nativa do Reddit (fluxo "Forgot password", já que a conta tinha sido criada originalmente só com Google) e logar direto usuário+senha na tela `/login` do Reddit, sem depender de terceiro.

## headless:true é bloqueado, headless:false funciona

Rodar o browser com `headless: true` faz o Reddit devolver "You've been blocked by network security" — uma proteção tipo Akamai que discrimina automação por fingerprint, não só por user-agent. `headless: false` (janela visível de verdade) passa sem problema. Consequência prática: qualquer automação de Reddit aqui precisa de um display real disponível (não roda num ambiente 100% headless/servidor sem X).

## UI nova do reddit.com esconde ações atrás de Shadow DOM — usar old.reddit.com

A interface atual usa web components (`shreddit-comment`) com Shadow DOM real. Botões de ação (reply, etc.) ficam dentro do `shadowRoot` do elemento, inacessíveis por `document.querySelector` comum — precisaria entrar em cada `shadowRoot` individualmente, frágil e sujeito a mudança de versão do componente.

`old.reddit.com` continua sendo HTML plano, sem Shadow DOM, com estrutura estável e antiga:
- Cada comentário é `.thing[data-fullname="t1_<id>"]`.
- O link de reply fica em `li.reply-button a`, dentro do `.entry` do comentário.
- Clicar nesse link injeta dinamicamente um form dentro de `.thing > .child`, com ID previsível `commentreply_t1_<id>` — só existe depois do clique, não antes.
- O textarea do form é `textarea[name="text"]`.

Mesma URL de post funciona nos dois domínios — basta trocar `reddit.com`/`www.reddit.com` por `old.reddit.com` na string antes de navegar.

## Manter uma única instância de browser reaproveitável entre chamadas

Como o perfil é exclusivo (ver acima), abrir um `puppeteer.launch()` novo a cada leitura/resposta causaria conflito de lock do profile (a mesma limitação do Chrome pessoal, só que agora no perfil dedicado). A solução foi lançar o browser **uma vez** com `--remote-debugging-port=9444` (porta livre, escolhida por não colidir com a porta bloqueada do Chrome principal) nesse perfil, e cada chamada seguinte conectar nele via `puppeteer.connect({ browserURL: 'http://127.0.0.1:9444' })` em vez de `launch()`. Isso também é o que permite acompanhamento visual real (o Raphael vendo a janela abrir e navegar) sem reabrir a janela a cada ação.

## Ação pública é irreversível — separar "digitar" de "enviar"

Postar um comentário não pode ser desfeito de forma limpa (dá pra editar/apagar depois, mas já ficou público por um tempo). Por isso a função de responder no `reddit-browser.js` separa dois passos: digitar o texto no textarea (sempre) e clicar no botão de salvar (só se `submit: true` for passado explicitamente). O default é digitar e parar, permitindo revisão antes de qualquer publicação real.

## Onde isso mora

Implementação consolidada: `corpo/reddit-browser.js` (`startBrowser`, `openLoginWindow`, `readPage`, `getLinks`, `expandAndReadPage`, `replyToComment`). Ver entrada correspondente em [[Corpo - mapa de scripts]].
