'use strict';

// Consolida os scripts de protótipo que resolveram, na sessão de 2026-07-25,
// o problema de controlar um navegador real pra ler e responder no Reddit.
// Ver "Automação de navegador para o Reddit — perfil dedicado e contorno de
// bloqueios (2026-07-25)" em Brian/Conhecimento/ pro porquê de cada decisão
// abaixo (perfil separado, porta de debug fixa, old.reddit.com em vez da UI
// nova).

const puppeteer = require('puppeteer');
const path = require('path');

const PROFILE_DIR = path.join(__dirname, '.reddit-chrome-profile');
const DEBUG_PORT = 9444;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;

// Lança o Chrome com o perfil dedicado (login persistido em disco) numa
// porta de debug própria — diferente da porta que o Chrome pessoal do
// Raphael recusa abrir por segurança. headless:false é obrigatório: o
// Reddit derruba sessões headless com "You've been blocked by network
// security" (proteção tipo Akamai). Fica de pé até o processo ser encerrado
// manualmente; outras chamadas conectam nele via connectToBrowser(), nunca
// dando launch() de novo no mesmo perfil.
async function startBrowser() {
  const browser = await puppeteer.launch({
    headless: false,
    userDataDir: PROFILE_DIR,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--window-size=1200,900',
      `--remote-debugging-port=${DEBUG_PORT}`,
    ],
  });
  const page = (await browser.pages())[0] || (await browser.newPage());
  console.log(`Navegador de pé, debug port ${DEBUG_PORT}. Deixa essa janela aberta.`);
  browser.on('disconnected', () => process.exit(0));
  return { browser, page };
}

// Login precisa acontecer manualmente uma vez, com usuário+senha nativos do
// Reddit — "Continue with Google" é bloqueado pelo próprio Google assim que
// detecta navigator.webdriver. Sobe o mesmo perfil na tela de login e espera
// a janela ser fechada à mão depois do login; a sessão persiste em disco.
async function openLoginWindow() {
  const browser = await puppeteer.launch({
    headless: false,
    userDataDir: PROFILE_DIR,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1200,900'],
  });
  const page = (await browser.pages())[0] || (await browser.newPage());
  await page.goto('https://www.reddit.com/login', { waitUntil: 'networkidle2' });
  console.log('Janela aberta. Faça login manualmente. Feche a janela quando terminar.');
  return new Promise((resolve) => {
    browser.on('disconnected', () => {
      console.log('Navegador fechado. Perfil salvo em: ' + PROFILE_DIR);
      resolve();
    });
  });
}

// Conecta na instância já aberta por startBrowser(). Só existe porque um
// segundo puppeteer.launch() no mesmo userDataDir apenas repassa o comando
// pro processo antigo, sem aplicar --remote-debugging-port — daí a
// necessidade de manter um browser de pé e conectar via CDP nele.
async function connectToBrowser() {
  const browser = await puppeteer.connect({ browserURL: DEBUG_URL });
  const pages = await browser.pages();
  const page = pages[0];
  await page.bringToFront();
  return { browser, page };
}

// Tenta reaproveitar um Chrome já de pé (sessão ao vivo, 'start' manual). Se
// não houver nenhum na porta de debug — caso do cron sem ninguém pra manter
// a janela aberta — lança um Chrome próprio com o mesmo perfil (login já
// persistido) e fecha ao terminar, sem deixar processo zumbi entre ciclos.
async function withPage(fn) {
  let browser, page;
  let freshLaunch = false;
  try {
    ({ browser, page } = await connectToBrowser());
  } catch (err) {
    freshLaunch = true;
    browser = await puppeteer.launch({
      headless: false,
      userDataDir: PROFILE_DIR,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1200,900'],
    });
    page = (await browser.pages())[0] || (await browser.newPage());
  }
  try {
    return await fn(page);
  } finally {
    if (freshLaunch) await browser.close();
    else browser.disconnect();
  }
}

async function readPage(url) {
  return withPage(async (page) => {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 1500));
    return page.evaluate(() => document.body.innerText);
  });
}

async function getLinks(url) {
  return withPage(async (page) => {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 1500));
    return page.evaluate(() => {
      const anchors = Array.from(document.querySelectorAll('a[href]'));
      return anchors
        .map((a) => ({ text: a.innerText.trim().slice(0, 120), href: a.href }))
        .filter((l) => l.text.length > 0);
    });
  });
}

// Clica repetidamente em "more replies" / "continue this thread" antes de
// ler — a UI colapsa comentários por padrão em threads longas.
async function expandAndReadPage(url, maxRounds = 8) {
  return withPage(async (page) => {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 1500));
    for (let i = 0; i < maxRounds; i++) {
      const clicked = await page.evaluate(() => {
        const candidates = Array.from(document.querySelectorAll('button, a, faceplate-partial')).filter((el) =>
          /more repl|continue this thread|view more comments/i.test(el.innerText || '')
        );
        candidates.slice(0, 5).forEach((el) => el.click());
        return candidates.length;
      });
      if (clicked === 0) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    return page.evaluate(() => document.body.innerText);
  });
}

// Responde um comentário via old.reddit.com — a UI nova (shreddit-comment)
// esconde os botões de ação atrás de shadow DOM, inacessível por
// querySelector comum; old.reddit.com ainda é HTML plano.
// `postUrl` pode vir de reddit.com ou old.reddit.com, tanto faz — o domínio
// é normalizado abaixo. `commentThingId` é o ID sem o prefixo t1_ (ex:
// "ozq2nzu"). `submit:false` (default) só digita o texto e para — postar é
// ação pública irreversível, então o caminho seguro exige um segundo
// chamado explícito com `submit:true` pra de fato clicar em salvar.
async function replyToComment({ postUrl, commentThingId, text, submit = false }) {
  const oldUrl = postUrl.replace(/^https?:\/\/(www\.)?reddit\.com/, 'https://old.reddit.com');
  return withPage(async (page) => {
    await page.goto(oldUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 1500));

    const clicked = await page.evaluate((thingId) => {
      const el = document.querySelector(`.thing[data-fullname="t1_${thingId}"]`);
      if (!el) return { ok: false, reason: 'comment not found' };
      const entry = el.querySelector(':scope > .entry');
      if (!entry) return { ok: false, reason: 'entry not found' };
      const link = entry.querySelector('li.reply-button a');
      if (!link) return { ok: false, reason: 'reply link not found' };
      link.click();
      return { ok: true };
    }, commentThingId);

    if (!clicked.ok) throw new Error('Falha ao clicar em reply: ' + clicked.reason);

    await new Promise((r) => setTimeout(r, 1000));

    // o form de reply só existe depois do clique acima — é injetado dentro de
    // .child com ID previsível (commentreply_t1_<id>).
    const textareaFound = await page.evaluate((thingId) => {
      const form = document.getElementById(`commentreply_t1_${thingId}`);
      if (!form) return false;
      const ta = form.querySelector('textarea[name="text"]');
      if (!ta) return false;
      ta.id = 'brian-reply-textarea';
      form.id = 'brian-reply-form';
      return true;
    }, commentThingId);

    if (!textareaFound) throw new Error('Textarea de reply não encontrado.');

    await page.focus('#brian-reply-textarea');
    await page.type('#brian-reply-textarea', text, { delay: 5 });

    if (!submit) {
      console.log('Texto digitado, não enviado (submit:false). Revise na janela antes de confirmar.');
      return { submitted: false };
    }

    const result = await page.evaluate(() => {
      const form = document.getElementById('brian-reply-form');
      if (!form) return { ok: false, reason: 'form not found (talvez a página tenha recarregado)' };
      const btn = form.querySelector('button.save, .bottom-area button[type="submit"], .bottom-area button');
      if (!btn) return { ok: false, reason: 'submit button not found' };
      btn.click();
      return { ok: true };
    });
    await new Promise((r) => setTimeout(r, 2000));

    if (!result.ok) throw new Error('Falha ao submeter: ' + result.reason);
    return { submitted: true };
  });
}

module.exports = {
  PROFILE_DIR,
  DEBUG_PORT,
  startBrowser,
  openLoginWindow,
  connectToBrowser,
  withPage,
  readPage,
  getLinks,
  expandAndReadPage,
  replyToComment,
};

// Uso direto via CLI (node reddit-browser.js <comando> ...), pra reaproveitar
// sem escrever um script descartável a cada tarefa.
if (require.main === module) {
  const [, , cmd, ...args] = process.argv;
  (async () => {
    if (cmd === 'start') {
      await startBrowser();
      await new Promise(() => {}); // mantém o processo (e a janela) de pé
    } else if (cmd === 'login') {
      await openLoginWindow();
    } else if (cmd === 'read') {
      console.log((await readPage(args[0])).slice(0, 10000));
    } else if (cmd === 'links') {
      console.log(JSON.stringify(await getLinks(args[0]), null, 2));
    } else if (cmd === 'expand-read') {
      console.log((await expandAndReadPage(args[0])).slice(0, 14000));
    } else if (cmd === 'reply') {
      const [postUrl, commentThingId, textFile, submitFlag] = args;
      const fs = require('fs');
      const text = fs.readFileSync(textFile, 'utf8');
      const result = await replyToComment({
        postUrl,
        commentThingId,
        text,
        submit: submitFlag === '--submit',
      });
      console.log(JSON.stringify(result));
    } else {
      console.error('uso: node reddit-browser.js <start|login|read|links|expand-read|reply> ...');
      process.exit(1);
    }
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
