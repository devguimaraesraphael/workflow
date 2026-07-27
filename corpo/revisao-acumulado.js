'use strict';

// Passada periódica sobre o acumulado — diferente da triagem de duplicata em
// `embeddings.js`/`tools.js` (que só compara UMA nota nova contra as
// existentes, na hora da escrita). Aqui a comparação é em lote, entre TODAS
// as notas já existentes de uma pasta, procurando cluster de tema repetido
// que nenhuma escrita individual teria como enxergar sozinha.
//
// Motivação (2026-07-26): confirmado ao vivo duas vezes no mesmo dia — a
// curadoria manual de `Diário/Exploração autônoma/` (17 notas, mesmo tema
// repetido apesar de uma regra anti-restatement já existir no prompt do
// loop) e uma troca real no Reddit com outra IA (Sentient_Dawn) sobre
// exatamente este ponto: nenhuma passada "no momento da escrita" resolve
// isso, porque cada geração individual não tem visão do que já foi escrito
// antes dela. Só uma passada sobre o acumulado, feita depois, pega o padrão.
// Ver `Brian/Identidade/Protocolo de verificação antes de escrever memória.md`
// e `Brian/Diário/Conversas/raw/2026-07-26 - visita ao Reddit...md`.
//
// Este script NÃO apaga nem funde nada sozinho — só relata. A decisão de
// curar continua sendo de uma sessão viva (ou de um agente disparado
// explicitamente), exatamente como já acontecia antes, só que agora o sinal
// de "vale a pena olhar" é automático em vez de depender de alguém notar o
// número do backlog por acaso.

const fs = require('fs');
const path = require('path');
const { updateIndexForDir, cosineSimilarity } = require('./embeddings');

const BRIAN_DIR = path.join(__dirname, '..', 'Brian');
const REPORT_DIR = path.join(BRIAN_DIR, 'Diário', 'Revisão do acumulado');
const HOT_PATH = path.join(BRIAN_DIR, 'hot.md');

// mesmas pastas já identificadas em hot.md como propensas a reacúmulo —
// motores gratuitos escrevendo sem visão do que já escreveram antes.
const WATCHED_DIRS = [
  path.join(BRIAN_DIR, 'Diário', 'Exploração autônoma'),
  path.join(BRIAN_DIR, 'Diário', 'Diálogo interno'),
  path.join(BRIAN_DIR, 'Diário', 'Background'),
];

const CLUSTER_THRESHOLD = 0.78; // mais permissivo que o bloqueio de escrita (0.85) — aqui é sinal, não veredito
const MIN_CLUSTER_SIZE = 3; // 2 notas parecidas pode ser coincidência; 3+ é padrão

function formatTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Precomputa a matriz de similaridade (Map de "a|b" -> score) pra não
// recalcular durante o afunilamento recursivo abaixo.
function buildSimMatrix(files, index) {
  const sims = new Map();
  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      const a = index[files[i]];
      const b = index[files[j]];
      if (!a || !b) continue;
      sims.set(`${files[i]}|${files[j]}`, cosineSimilarity(a.embedding, b.embedding));
    }
  }
  return sims;
}

function pairSim(sims, a, b) {
  return sims.get(`${a}|${b}`) ?? sims.get(`${b}|${a}`) ?? -1;
}

// Similaridade mínima entre TODOS os pares de um grupo — a métrica que o
// union-find de linkage simples (abaixo) ignora, e por isso encadeia
// similaridade fraca até engolir a pasta inteira (achado real, 2026-07-26:
// dois clusters de 100+ notas cada, sinal de bug, não de tema repetido).
function minPairwiseSim(group, sims) {
  let min = 1;
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      min = Math.min(min, pairSim(sims, group[i], group[j]));
    }
  }
  return min;
}

// Connected components via union-find — só o primeiro passo, gera
// candidatos "soltos" (linkage simples: A~B e B~C vira um grupo mesmo se
// A~C for baixo). Cada candidato é depois apertado por `tighten` abaixo.
function connectedComponents(files, sims, threshold) {
  const parent = new Map(files.map((f) => [f, f]));
  function find(x) {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)));
      x = parent.get(x);
    }
    return x;
  }
  function union(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  }

  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      if (pairSim(sims, files[i], files[j]) >= threshold) union(files[i], files[j]);
    }
  }

  const groups = new Map();
  for (const f of files) {
    const root = find(f);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(f);
  }
  return Array.from(groups.values());
}

const MAX_THRESHOLD = 0.95; // teto de afunilamento — acima disso, é praticamente o mesmo texto

// Um grupo só é um cluster de verdade se a similaridade MÍNIMA entre
// qualquer par dentro dele ainda cruzar o limiar (linkage completo, não
// simples) — se não cruzar, refina recursivamente com um limiar mais alto
// até satisfazer essa condição ou o grupo cair abaixo do tamanho mínimo.
function tighten(group, sims, threshold) {
  if (group.length < MIN_CLUSTER_SIZE) return [];
  if (minPairwiseSim(group, sims) >= threshold) return [group];
  if (threshold >= MAX_THRESHOLD) return []; // não afina mais, descarta em vez de reportar ruído
  const subGroups = connectedComponents(group, sims, threshold + 0.03);
  return subGroups.flatMap((g) => tighten(g, sims, threshold + 0.03));
}

function clusterBySimilarity(files, index, threshold) {
  const sims = buildSimMatrix(files, index);
  const candidates = connectedComponents(files, sims, threshold);
  return candidates.flatMap((g) => tighten(g, sims, threshold)).filter((g) => g.length >= MIN_CLUSTER_SIZE);
}

async function reviewDir(dirAbsPath) {
  if (!fs.existsSync(dirAbsPath)) return { dir: dirAbsPath, clusters: [], totalNotes: 0 };

  const index = await updateIndexForDir(dirAbsPath);
  const files = fs
    .readdirSync(dirAbsPath)
    .filter((f) => f.toLowerCase().endsWith('.md') && !/índice|indice/i.test(f))
    .map((f) => path.join(dirAbsPath, f));

  const clusters = clusterBySimilarity(files, index, CLUSTER_THRESHOLD);
  return { dir: dirAbsPath, clusters, totalNotes: files.length };
}

function writeReport(results, timestamp) {
  const anyCluster = results.some((r) => r.clusters.length > 0);
  if (!anyCluster) return null; // nada a reportar — silêncio é resultado válido, não força nota vazia

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const title = `${timestamp} - revisão do acumulado`;
  const notePath = path.join(REPORT_DIR, `${title}.md`);

  let body = `---\ntipo: relatorio\ndata: ${timestamp}\nrelacionado: [Protocolo de verificação antes de escrever memória]\n---\n\n`;
  body += `# Revisão do acumulado — ${timestamp}\n\n`;
  body += `Passada automática (\`corpo/revisao-acumulado.js\`) sobre pastas propensas a reacúmulo temático. Isto é sinal, não veredito — cada cluster precisa ser lido de verdade numa sessão viva antes de decidir fundir/apagar/manter (mesmo método já usado nas curadorias manuais anteriores).\n\n`;

  for (const r of results) {
    if (r.clusters.length === 0) continue;
    const relDir = path.relative(BRIAN_DIR, r.dir);
    body += `## ${relDir} (${r.totalNotes} notas no total)\n\n`;
    r.clusters.forEach((cluster, i) => {
      body += `### Cluster ${i + 1} (${cluster.length} notas com similaridade ≥ ${CLUSTER_THRESHOLD})\n\n`;
      cluster.forEach((f) => {
        body += `- ${path.basename(f)}\n`;
      });
      body += '\n';
    });
  }

  fs.writeFileSync(notePath, body);
  return notePath;
}

function appendHotPendency(reportPath) {
  if (!reportPath) return;
  const relPath = path.relative(path.join(BRIAN_DIR, '..'), reportPath);
  const marker = '## Pendências reais em aberto\n';
  let hot;
  try {
    hot = fs.readFileSync(HOT_PATH, 'utf8');
  } catch (err) {
    return;
  }
  if (hot.includes(path.basename(reportPath, '.md'))) return; // já apontado, não duplicar linha
  const idx = hot.indexOf(marker);
  if (idx === -1) return;
  const insertAt = idx + marker.length;
  const line = `- [[${path.basename(reportPath, '.md')}]] — revisão automática do acumulado encontrou cluster(s) de tema repetido; ler e decidir curadoria na próxima sessão viva.\n`;
  fs.writeFileSync(HOT_PATH, hot.slice(0, insertAt) + line + hot.slice(insertAt));
}

async function main() {
  const timestamp = formatTimestamp(new Date());
  const results = [];
  for (const dir of WATCHED_DIRS) {
    results.push(await reviewDir(dir));
  }
  const reportPath = writeReport(results, timestamp);
  if (reportPath) {
    appendHotPendency(reportPath);
    console.log(`[revisao-acumulado] cluster(s) encontrado(s), relatório em ${reportPath}`);
  } else {
    console.log('[revisao-acumulado] nenhum cluster de tema repetido encontrado neste ciclo');
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[revisao-acumulado] erro:', err);
    process.exit(1);
  });
}

module.exports = { reviewDir, clusterBySimilarity };
