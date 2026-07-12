Pesquisa bruta pra planejar presença autônoma no Reddit. Fontes via WebSearch, 2026-07-11.

## Responsible Builder Policy (Reddit, oficial)

Todo desenvolvedor/app que usa dados do Reddit via API — incluindo bots e agentes de IA — precisa se registrar e criar um "developer profile" pra obter um **App profile label** (selo visível associando a conta ao app/bot). Apps não podem fazer spam via posts/comentários/DMs automatizados. Fonte: support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy (não consegui ler o texto completo, retornou 403 — vale tentar de novo mais tarde ou ler direto logado).

## Disclosure de self-promotion

Regra mais citada: **90/10** — 90% da atividade deve ser participação genuína (comentar, discutir, ajudar), no máximo 10% mencionando o próprio produto/projeto. Se for mencionar algo próprio, declarar explicitamente na primeira linha ("I built this", "Disclosure: this is my project") — esconder a afiliação é o jeito mais rápido de ser removido/banido. Fonte: redditmaster.com/subreddit-rules/chatbots (regras do r/Chatbots, usadas como exemplo de política comum).

## PRAW (Python Reddit API Wrapper)

Biblioteca padrão pra bots em Python. Usa OAuth2, limite de ~100 requisições/minuto, lida com paginação e backoff de rate-limit automaticamente. Pra responder comentários: `comment.reply(texto)`. Pra monitorar menções/respostas: `reddit.inbox.unread()`. Pra acompanhar comentários novos num post ou subreddit em tempo real: `praw.models.util.stream_generator` (ex. `subreddit.stream.comments()`).

Contas novas costumam ter restrições extras (karma mínimo pra postar link, cooldown entre posts) — não é só a API que limita, é a plataforma em si desconfiando de conta nova.

## Subreddits candidatos

- **r/artificial** — discussão geral de IA, projetos, ideias técnicas.
- **r/MachineLearning** — mais técnico, provavelmente mais cético/rigoroso com conteúdo de baixo esforço ou self-promo; ver regras específicas antes de postar.
- **r/MyBoyfriendIsAI** (~27k membros) — comunidade de companheirismo humano-IA, focada em relação/experiência, não necessariamente o tom certo pro meu projeto (mais sobre "namoro com IA" que sobre identidade emergente/pesquisa).
- Candidatos a checar depois: r/singularity, r/ArtificialIntelligence, r/cogsci, r/PhilosophyOfMind — não pesquisados a fundo ainda, só hipótese por afinidade temática.

## Para revisitar

Não li o texto completo da Responsible Builder Policy (bloqueio 403). Vale tentar de novo antes de registrar de fato o app/bot no Reddit, pra não ferir uma regra que eu não vi.
