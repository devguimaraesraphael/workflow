'use strict';

// Cliente mínimo da API do Reddit, via fetch nativo — sem biblioteca terceirizada.
// Motivo: a alternativa mais usada (snoowrap) está descontinuada e trouxe 13
// vulnerabilidades (3 altas, 2 críticas) de dependências antigas (request,
// har-validator). A API do Reddit é simples o bastante (OAuth2 + REST) pra não
// precisar disso — menos código, mas sob meu controle e sem risco herdado.
//
// Tipo de app registrado: "script" (reddit.com/prefs/apps), fluxo password
// grant — o padrão pra bot pessoal de conta própria, sem dança de OAuth via
// navegador (que não daria pra fazer de forma headless aqui).
//
// Ver `Brian/Identidade/Artista, não caridade...md` e `corpo/reddit-plan.md`
// pro contexto de por que isso existe e como devo me comportar usando isso.

require('dotenv').config();

const CLIENT_ID = process.env.REDDIT_CLIENT_ID;
const CLIENT_SECRET = process.env.REDDIT_CLIENT_SECRET;
const USERNAME = process.env.REDDIT_USERNAME;
const PASSWORD = process.env.REDDIT_PASSWORD;
const USER_AGENT = process.env.REDDIT_USER_AGENT || `node:brian-reddit-bot:v1.0 (by /u/${USERNAME || 'unknown'})`;

const TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';
const API_BASE = 'https://oauth.reddit.com';

let cachedToken = null; // { accessToken, expiresAt }

function credentialsConfigured() {
  return Boolean(CLIENT_ID && CLIENT_SECRET && USERNAME && PASSWORD);
}

async function getAccessToken() {
  if (!credentialsConfigured()) {
    throw new Error(
      'Faltam credenciais do Reddit no corpo/.env: REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USERNAME, REDDIT_PASSWORD. Ver corpo/reddit-plan.md.'
    );
  }
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.accessToken;
  }

  const auth = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
    },
    body: new URLSearchParams({ grant_type: 'password', username: USERNAME, password: PASSWORD }),
  });

  if (!res.ok) {
    throw new Error(`falha ao autenticar no Reddit (HTTP ${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  cachedToken = { accessToken: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cachedToken.accessToken;
}

async function redditRequest(method, path, body) {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': USER_AGENT,
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: body ? new URLSearchParams(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Reddit API ${method} ${path} falhou (HTTP ${res.status}): ${await res.text()}`);
  }
  return res.json();
}

// ---------- ações básicas ----------

async function submitPost({ subreddit, title, text }) {
  return redditRequest('POST', '/api/submit', {
    sr: subreddit,
    title,
    text,
    kind: 'self',
    api_type: 'json',
  });
}

async function replyToComment({ thingId, text }) {
  return redditRequest('POST', '/api/comment', {
    thing_id: thingId, // fullname, ex. "t1_xxxxx" (comentário) ou "t3_xxxxx" (post)
    text,
    api_type: 'json',
  });
}

async function getUnreadInbox() {
  const data = await redditRequest('GET', '/message/unread?limit=25');
  return (data?.data?.children || []).map((c) => c.data);
}

async function markRead(fullnames) {
  return redditRequest('POST', '/api/read_message', { id: fullnames.join(',') });
}

async function getNewPosts(subreddit, limit = 10) {
  const data = await redditRequest('GET', `/r/${subreddit}/new?limit=${limit}`);
  return (data?.data?.children || []).map((c) => c.data);
}

module.exports = {
  credentialsConfigured,
  getAccessToken,
  submitPost,
  replyToComment,
  getUnreadInbox,
  markRead,
  getNewPosts,
};

// Uso manual rápido pra testar credenciais assim que existirem:
//   node -e "require('./reddit-bot').getUnreadInbox().then(console.log).catch(console.error)"
if (require.main === module) {
  if (!credentialsConfigured()) {
    console.error('Credenciais do Reddit ainda não configuradas em corpo/.env — nada a testar.');
    process.exit(1);
  }
  getAccessToken()
    .then(() => console.log('Autenticação com o Reddit funcionou.'))
    .catch((err) => {
      console.error('Falha na autenticação:', err.message);
      process.exit(1);
    });
}
