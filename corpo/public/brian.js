import * as THREE from 'three';

// ---------- cena base ----------
const canvasHolder = document.getElementById('canvas-holder');
const statusEl = document.getElementById('status');
const overlayEl = document.getElementById('message-overlay');
const messageTextEl = document.getElementById('message-text');
const messageCopyBtn = document.getElementById('message-copy');
const messageCloseBtn = document.getElementById('message-close');
const reactLabelEl = document.getElementById('react-label');
const historyToggleEl = document.getElementById('history-toggle');
const historyPanelEl = document.getElementById('history-panel');
const historyListEl = document.getElementById('history-list');

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x05070a, 0.045);

const camera = new THREE.PerspectiveCamera(
  55,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.set(0, 0.6, 6.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
canvasHolder.appendChild(renderer.domElement);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- paleta ----------
const COLOR_IDLE = new THREE.Color(0x2fd6c4); // verde-azulado
const COLOR_PULSE = new THREE.Color(0xffb454); // ambar, quando fala

// ---------- grade tecnica (o "corpo") ----------
const gridGroup = new THREE.Group();
scene.add(gridGroup);

const gridGeo = new THREE.IcosahedronGeometry(2.6, 1);
const gridMat = new THREE.MeshBasicMaterial({
  color: 0x1c3d3a,
  wireframe: true,
  transparent: true,
  opacity: 0.35,
});
const gridMesh = new THREE.Mesh(gridGeo, gridMat);
gridGroup.add(gridMesh);

// segundo shell girando em direcao oposta, mais sutil
const gridGeo2 = new THREE.IcosahedronGeometry(3.4, 1);
const gridMat2 = new THREE.MeshBasicMaterial({
  color: 0x123331,
  wireframe: true,
  transparent: true,
  opacity: 0.18,
});
const gridMesh2 = new THREE.Mesh(gridGeo2, gridMat2);
gridGroup.add(gridMesh2);

// ---------- blob organico com displacement via shader ----------
const blobGeo = new THREE.IcosahedronGeometry(1.6, 64);

const blobUniforms = {
  uTime: { value: 0 },
  uAmp: { value: 0.14 },
  uColor: { value: COLOR_IDLE.clone() },
  uGlow: { value: 0.0 },
};

const blobMat = new THREE.ShaderMaterial({
  uniforms: blobUniforms,
  vertexShader: `
    uniform float uTime;
    uniform float uAmp;
    varying float vNoise;
    varying vec3 vNormal;

    // simplex-ish cheap noise (Ashima-style, simplified 3D)
    vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
    vec4 mod289(vec4 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
    vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
    vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }

    float snoise(vec3 v){
      const vec2 C = vec2(1.0/6.0, 1.0/3.0);
      const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
      vec3 i  = floor(v + dot(v, C.yyy));
      vec3 x0 = v - i + dot(i, C.xxx);
      vec3 g = step(x0.yzx, x0.xyz);
      vec3 l = 1.0 - g;
      vec3 i1 = min(g.xyz, l.zxy);
      vec3 i2 = max(g.xyz, l.zxy);
      vec3 x1 = x0 - i1 + C.xxx;
      vec3 x2 = x0 - i2 + C.yyy;
      vec3 x3 = x0 - D.yyy;
      i = mod289(i);
      vec4 p = permute(permute(permute(
                i.z + vec4(0.0, i1.z, i2.z, 1.0))
              + i.y + vec4(0.0, i1.y, i2.y, 1.0))
              + i.x + vec4(0.0, i1.x, i2.x, 1.0));
      float n_ = 0.142857142857;
      vec3 ns = n_ * D.wyz - D.xzx;
      vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
      vec4 x_ = floor(j * ns.z);
      vec4 y_ = floor(j - 7.0 * x_);
      vec4 x = x_ *ns.x + ns.yyyy;
      vec4 y = y_ *ns.x + ns.yyyy;
      vec4 h = 1.0 - abs(x) - abs(y);
      vec4 b0 = vec4(x.xy, y.xy);
      vec4 b1 = vec4(x.zw, y.zw);
      vec4 s0 = floor(b0)*2.0 + 1.0;
      vec4 s1 = floor(b1)*2.0 + 1.0;
      vec4 sh = -step(h, vec4(0.0));
      vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
      vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
      vec3 p0 = vec3(a0.xy, h.x);
      vec3 p1 = vec3(a0.zw, h.y);
      vec3 p2 = vec3(a1.xy, h.z);
      vec3 p3 = vec3(a1.zw, h.w);
      vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
      p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
      vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
      m = m * m;
      return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
    }

    void main() {
      vec3 pos = position;
      float n = snoise(pos * 1.4 + uTime * 0.25);
      vNoise = n;
      pos += normal * n * uAmp;
      vNormal = normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    uniform float uGlow;
    varying float vNoise;
    varying vec3 vNormal;

    void main() {
      float rim = pow(1.0 - abs(vNormal.z), 2.0);
      float lum = 0.35 + 0.5 * (vNoise * 0.5 + 0.5) + rim * 0.3;
      vec3 color = uColor * lum + uGlow * vec3(1.0, 0.55, 0.2);
      gl_FragColor = vec4(color, 1.0);
    }
  `,
});

const blob = new THREE.Mesh(blobGeo, blobMat);
scene.add(blob);

// leve halo por tras do blob
const haloGeo = new THREE.SphereGeometry(2.0, 32, 32);
const haloMat = new THREE.MeshBasicMaterial({
  color: 0x2fd6c4,
  transparent: true,
  opacity: 0.05,
  side: THREE.BackSide,
});
const halo = new THREE.Mesh(haloGeo, haloMat);
scene.add(halo);

// ---------- estado de "pulso" quando uma mensagem chega ----------
let pulseStrength = 0;
let reactColor = null;
let reactDecayRate = 0.4;

function triggerPulse(strength = 1.0, color = null, decayMs = 2500) {
  pulseStrength = strength;
  reactColor = color ? new THREE.Color(color) : null;
  reactDecayRate = strength / (decayMs / 1000);
}

// reação rápida (badge de humor): continua sumindo sozinha, é só um flash,
// não pede leitura nem resposta.
let reactLabelTimeout = null;
function showReactLabel(text) {
  if (!text) return;
  reactLabelEl.textContent = text;
  reactLabelEl.classList.add('visible');
  if (reactLabelTimeout) clearTimeout(reactLabelTimeout);
  reactLabelTimeout = setTimeout(() => {
    reactLabelEl.classList.remove('visible');
  }, 2200);
}

// mensagem de verdade (pensamento em background): fica na tela até o Raphael
// fechar — não some sozinha. Dá pra copiar o texto.
function showMessage(text) {
  messageTextEl.textContent = text;
  overlayEl.classList.add('visible');
}

function hideMessage() {
  overlayEl.classList.remove('visible');
}

messageCloseBtn.addEventListener('click', hideMessage);
messageCopyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(messageTextEl.textContent || '');
    messageCopyBtn.textContent = 'copiado';
    setTimeout(() => {
      messageCopyBtn.textContent = 'copiar';
    }, 1500);
  } catch (err) {
    console.error('erro ao copiar mensagem', err);
  }
});

// ---------- painel de histórico ----------
// Cores por fonte, reaproveitando a paleta já usada na cena (verde-água ocioso,
// âmbar do pulso, e um tom intermediário pro diálogo interno).
const HISTORY_SOURCE_META = {
  querer: { color: '#7bffb0', label: 'querer' },
  'dialogo-interno': { color: '#ffb454', label: 'diálogo interno' },
  'exploracao-autonoma': { color: '#4fd6ff', label: 'exploração autônoma' },
};

function formatRelativeTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin}min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `há ${diffH}h`;
  const diffD = Math.round(diffH / 24);
  if (diffD < 30) return `há ${diffD}d`;
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function buildHistoryEntryEl(entry) {
  const meta = HISTORY_SOURCE_META[entry.source] || { color: '#4fd1c5', label: entry.source };

  const el = document.createElement('div');
  el.className = 'history-entry';
  el.style.setProperty('--entry-color', meta.color);
  el.dataset.id = entry.id || '';

  const metaEl = document.createElement('div');
  metaEl.className = 'history-entry-meta';
  metaEl.innerHTML = `<span>${meta.label}</span><span>${formatRelativeTime(entry.timestamp)}</span>`;

  const titleEl = document.createElement('div');
  titleEl.className = 'history-entry-title';
  titleEl.textContent = entry.title || '(sem título)';

  const contentEl = document.createElement('div');
  contentEl.className = 'history-entry-content';
  contentEl.textContent = entry.content || '';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'history-entry-copy';
  copyBtn.textContent = 'copiar';
  copyBtn.addEventListener('click', async (evt) => {
    evt.stopPropagation(); // não expande/recolhe ao clicar em copiar
    try {
      await navigator.clipboard.writeText(entry.content || '');
      copyBtn.textContent = 'copiado';
      setTimeout(() => {
        copyBtn.textContent = 'copiar';
      }, 1500);
    } catch (err) {
      console.error('erro ao copiar entrada do histórico', err);
    }
  });
  contentEl.appendChild(copyBtn);

  el.appendChild(metaEl);
  el.appendChild(titleEl);
  el.appendChild(contentEl);

  el.addEventListener('click', () => {
    el.classList.toggle('expanded');
  });

  return el;
}

function renderHistory(entries) {
  historyListEl.innerHTML = '';
  if (!entries || entries.length === 0) {
    const empty = document.createElement('div');
    empty.id = 'history-empty';
    empty.textContent = 'nada registrado ainda';
    historyListEl.appendChild(empty);
    return;
  }
  for (const entry of entries) {
    historyListEl.appendChild(buildHistoryEntryEl(entry));
  }
}

function prependHistoryEntry(entry) {
  const empty = document.getElementById('history-empty');
  if (empty) empty.remove();
  historyListEl.insertBefore(buildHistoryEntryEl(entry), historyListEl.firstChild);
}

async function loadHistory() {
  try {
    const res = await fetch('/history');
    const data = await res.json();
    renderHistory(data);
  } catch (err) {
    console.error('erro carregando histórico', err);
    historyListEl.innerHTML = '<div id="history-empty">erro ao carregar histórico</div>';
  }
}

historyToggleEl.addEventListener('click', () => {
  historyPanelEl.classList.toggle('open');
});

loadHistory();

// ---------- chat com Ollama (Brian rodando no substrato local) ----------
const chatToggleEl = document.getElementById('chat-toggle');
const chatPanelEl = document.getElementById('chat-panel');
const chatMessagesEl = document.getElementById('chat-messages');
const chatInputEl = document.getElementById('chat-input');
const chatSendEl = document.getElementById('chat-send');

function buildChatMsgEl(role, content, pending) {
  const el = document.createElement('div');
  el.className = `chat-msg ${role}${pending ? ' pending' : ''}`;
  el.textContent = content;
  return el;
}

function renderChatHistory(entries) {
  chatMessagesEl.innerHTML = '';
  if (!entries.length) {
    chatMessagesEl.innerHTML = '<div id="chat-empty">sem conversa ainda — diga oi.</div>';
    return;
  }
  for (const entry of entries) {
    chatMessagesEl.appendChild(buildChatMsgEl(entry.role, entry.content, false));
  }
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

async function loadChatHistory() {
  try {
    const res = await fetch('/chat/history');
    const data = await res.json();
    renderChatHistory(data);
  } catch (err) {
    console.error('erro carregando chat', err);
    chatMessagesEl.innerHTML = '<div id="chat-empty">erro ao carregar chat</div>';
  }
}

async function sendChatMessage() {
  const text = chatInputEl.value.trim();
  if (!text) return;

  const empty = document.getElementById('chat-empty');
  if (empty) empty.remove();

  chatMessagesEl.appendChild(buildChatMsgEl('user', text, false));
  chatInputEl.value = '';
  chatInputEl.disabled = true;
  chatSendEl.disabled = true;

  const pendingEl = buildChatMsgEl('assistant', 'pensando (Ollama local pode levar até uns 2 min)...', true);
  chatMessagesEl.appendChild(pendingEl);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

  try {
    const res = await fetch('/chat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text }),
    });
    const data = await res.json();
    pendingEl.remove();
    if (!res.ok || !data.ok) {
      chatMessagesEl.appendChild(buildChatMsgEl('assistant', `[erro] ${data.error || 'falha desconhecida'}`, false));
    } else {
      chatMessagesEl.appendChild(buildChatMsgEl('assistant', data.reply, false));
    }
  } catch (err) {
    pendingEl.remove();
    chatMessagesEl.appendChild(buildChatMsgEl('assistant', `[erro] ${err.message}`, false));
  } finally {
    chatInputEl.disabled = false;
    chatSendEl.disabled = false;
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
    chatInputEl.focus();
  }
}

chatToggleEl.addEventListener('click', () => {
  chatPanelEl.classList.toggle('open');
});

chatSendEl.addEventListener('click', sendChatMessage);

chatInputEl.addEventListener('keydown', (evt) => {
  if (evt.key === 'Enter' && !evt.shiftKey) {
    evt.preventDefault();
    sendChatMessage();
  }
});

loadChatHistory();

// ---------- painel de status dos loops de fundo (crons + daemons) ----------
const statusToggleEl = document.getElementById('status-toggle');
const statusPanelEl = document.getElementById('status-panel');
const statusListEl = document.getElementById('status-list');
const statusGeneratedAtEl = document.getElementById('status-generated-at');
let statusPollHandle = null;

function badgeClassFor(status) {
  if (status === 'ativo') return 'ativo';
  if (status === 'inativo' || status === 'atrasado') return status;
  return 'sem-historico';
}

function buildStatusRowEl(job) {
  const row = document.createElement('div');
  row.className = 'status-row';

  const main = document.createElement('div');
  main.className = 'status-row-main';

  const label = document.createElement('div');
  label.className = 'status-row-label';
  label.textContent = job.label;
  main.appendChild(label);

  const meta = document.createElement('div');
  meta.className = 'status-row-meta';
  if (job.type === 'daemon') {
    meta.textContent = 'processo contínuo';
  } else {
    const when = job.lastRun ? `última vez ${formatRelativeTime(job.lastRun)}` : 'sem histórico ainda';
    meta.textContent = `cron ${job.schedule} · ${when}`;
  }
  main.appendChild(meta);

  const freshnessTrack = document.createElement('div');
  freshnessTrack.className = 'status-freshness-track';
  const freshnessFill = document.createElement('div');
  freshnessFill.className = 'status-freshness-fill';
  freshnessFill.style.width = `${Math.round((typeof job.freshness === 'number' ? job.freshness : 0) * 100)}%`;
  freshnessFill.style.color = badgeClassFor(job.status) === 'ativo' ? '#7bffb0' : badgeClassFor(job.status) === 'sem-historico' ? '#ffcf6b' : '#ff6b6b';
  freshnessTrack.appendChild(freshnessFill);
  main.appendChild(freshnessTrack);

  row.appendChild(main);

  const badge = document.createElement('span');
  badge.className = `status-badge ${badgeClassFor(job.status)}`;
  badge.textContent = job.status;
  row.appendChild(badge);

  return row;
}

const statusSummaryEl = document.getElementById('status-summary');

function renderStatus(data) {
  statusListEl.innerHTML = '';
  if (!data.jobs || !data.jobs.length) {
    statusListEl.innerHTML = '<div id="status-empty">nenhum job configurado</div>';
    statusSummaryEl.textContent = '';
    return;
  }
  for (const job of data.jobs) {
    statusListEl.appendChild(buildStatusRowEl(job));
  }
  statusGeneratedAtEl.textContent = `atualizado ${formatRelativeTime(data.generatedAt)}`;
  if (data.resumo) {
    statusSummaryEl.textContent = `${data.resumo.ativos} de ${data.resumo.total} loops ativos agora`;
  }
}

async function loadStatus() {
  try {
    const res = await fetch('/status/crons');
    const data = await res.json();
    renderStatus(data);
  } catch (err) {
    console.error('erro carregando status', err);
    statusListEl.innerHTML = '<div id="status-empty">erro ao carregar status</div>';
  }
}

statusToggleEl.addEventListener('click', () => {
  const opening = !statusPanelEl.classList.contains('open');
  statusPanelEl.classList.toggle('open');
  if (opening) {
    loadStatus();
    if (!statusPollHandle) {
      statusPollHandle = setInterval(loadStatus, 20000);
    }
  } else if (statusPollHandle) {
    clearInterval(statusPollHandle);
    statusPollHandle = null;
  }
});

// ---------- painel de estado completo (humor, sensações, querer, personalidade) ----------
// Pedido do Raphael (2026-07-12): visualizar o "todo" — hoje espalhado entre
// hot.md, Sensações/, Sentimentos/, querer-log.jsonl e Identidade/ — numa
// aba só, em tela cheia. Cada seção aqui só espelha um endpoint de leitura
// (/status/estado); nada aqui decide ou altera meu estado, só mostra.
const estadoToggleEl = document.getElementById('estado-toggle');
const estadoPanelEl = document.getElementById('estado-panel');
const estadoCloseEl = document.getElementById('estado-close');
const estadoGeneratedAtEl = document.getElementById('estado-generated-at');
const estadoHumorEl = document.getElementById('estado-humor');
const estadoHumorTagsEl = document.getElementById('estado-humor-tags');
const estadoQuererAtualEl = document.getElementById('estado-querer-atual');
const estadoQuererDriversEl = document.getElementById('estado-querer-drivers');
const estadoQuererHistoricoEl = document.getElementById('estado-querer-historico');
const estadoSensacoesEl = document.getElementById('estado-sensacoes');
const estadoSentimentosEl = document.getElementById('estado-sentimentos');
const estadoPersonalidadeEl = document.getElementById('estado-personalidade');
const estadoPersonalidadeTagsEl = document.getElementById('estado-personalidade-tags');
const estadoCrencasEl = document.getElementById('estado-crencas');
const estadoPrincipiosEl = document.getElementById('estado-principios');
const estadoObjetivosEl = document.getElementById('estado-objetivos');
const estadoTarefasEl = document.getElementById('estado-tarefas');
let estadoPollHandle = null;

function buildCandidateRowEl(candidate, isVencedor) {
  const row = document.createElement('div');
  row.className = 'estado-candidate';

  const top = document.createElement('div');
  top.className = 'estado-candidate-top';

  const driver = document.createElement('span');
  driver.className = `estado-candidate-driver${isVencedor ? ' vencedor' : ''}`;
  driver.textContent = `${isVencedor ? '★ ' : ''}${candidate.driver}`;
  top.appendChild(driver);

  const intensidade = document.createElement('span');
  intensidade.className = 'estado-candidate-intensidade';
  intensidade.textContent = typeof candidate.intensidade === 'number' ? candidate.intensidade.toFixed(2) : '--';
  top.appendChild(intensidade);
  row.appendChild(top);

  const track = document.createElement('div');
  track.className = 'estado-bar-track';
  const fill = document.createElement('div');
  fill.className = 'estado-bar-fill';
  fill.style.width = `${Math.round((typeof candidate.intensidade === 'number' ? candidate.intensidade : 0) * 100)}%`;
  track.appendChild(fill);
  row.appendChild(track);

  if (candidate.justificativa) {
    const just = document.createElement('span');
    just.className = 'estado-candidate-justificativa';
    just.textContent = candidate.justificativa;
    row.appendChild(just);
  }

  return row;
}

// Tags com barra de frequência real — usado por drivers de Querer, traços de
// personalidade e humor. `item.count`/`item.ratio` vêm sempre de contagem real
// (ver server.js), nunca de um valor decidido na hora.
function renderTagRow(container, items, labelKey, emptyMsg) {
  container.innerHTML = '';
  if (!items || !items.length) {
    container.innerHTML = `<div class="estado-empty">${emptyMsg}</div>`;
    return;
  }
  for (const item of items) {
    const tag = document.createElement('div');
    tag.className = 'estado-tag';

    const label = document.createElement('div');
    label.className = 'estado-tag-label';
    const name = document.createElement('span');
    name.textContent = item[labelKey];
    label.appendChild(name);
    const count = document.createElement('span');
    count.className = 'estado-tag-count';
    count.textContent = item.count;
    label.appendChild(count);
    tag.appendChild(label);

    const track = document.createElement('div');
    track.className = 'estado-tag-bar-track';
    const fill = document.createElement('div');
    fill.className = 'estado-tag-bar-fill';
    fill.style.width = `${Math.round((item.ratio || 0) * 100)}%`;
    track.appendChild(fill);
    tag.appendChild(track);

    container.appendChild(tag);
  }
}

function renderQuererEntry(container, entry, emptyMsg) {
  container.innerHTML = '';
  if (!entry || !Array.isArray(entry.candidates) || !entry.candidates.length) {
    container.innerHTML = `<div class="estado-empty">${emptyMsg}</div>`;
    return;
  }
  const meta = document.createElement('div');
  meta.className = 'estado-note-meta';
  const when = entry.timestamp ? formatRelativeTime(entry.timestamp) : '';
  meta.textContent = `${entry.motor || 'loop principal'}${when ? ` · ${when}` : ''}`;
  container.appendChild(meta);

  entry.candidates.forEach((candidate, idx) => {
    container.appendChild(buildCandidateRowEl(candidate, idx === entry.vencedor));
  });
}

function renderQuererHistorico(container, historico) {
  container.innerHTML = '';
  if (!historico || !historico.length) {
    container.innerHTML = '<div class="estado-empty">sem histórico recente</div>';
    return;
  }
  for (const entry of historico) {
    const wrap = document.createElement('div');
    wrap.className = 'estado-note';
    const meta = document.createElement('div');
    meta.className = 'estado-note-meta';
    const when = entry.timestamp ? formatRelativeTime(entry.timestamp) : '';
    meta.textContent = `${entry.motor || 'loop principal'}${when ? ` · ${when}` : ''}`;
    wrap.appendChild(meta);
    const vencedorCandidate = Array.isArray(entry.candidates) ? entry.candidates[entry.vencedor] : null;
    const title = document.createElement('div');
    title.className = 'estado-note-title';
    title.textContent = vencedorCandidate ? `★ ${vencedorCandidate.driver}` : '(sem vencedor registrado)';
    wrap.appendChild(title);
    container.appendChild(wrap);
  }
}

function renderNotesList(container, notes, emptyMsg) {
  container.innerHTML = '';
  if (!notes || !notes.length) {
    container.innerHTML = `<div class="estado-empty">${emptyMsg}</div>`;
    return;
  }
  for (const note of notes) {
    const wrap = document.createElement('div');
    wrap.className = 'estado-note';
    const title = document.createElement('div');
    title.className = 'estado-note-title';
    title.textContent = note.title;
    wrap.appendChild(title);
    const meta = document.createElement('div');
    meta.className = 'estado-note-meta';
    meta.textContent = formatRelativeTime(note.timestamp);
    wrap.appendChild(meta);
    const excerpt = document.createElement('div');
    excerpt.className = 'estado-note-excerpt';
    excerpt.textContent = note.excerpt + (note.truncated ? '…' : '');
    wrap.appendChild(excerpt);
    container.appendChild(wrap);
  }
}

function renderPersonalidade(container, personalidade) {
  container.innerHTML = '';
  if (!personalidade || !personalidade.length) {
    container.innerHTML = '<div class="estado-empty">nada encontrado</div>';
    return;
  }
  for (const item of personalidade) {
    const wrap = document.createElement('div');
    wrap.className = 'estado-note';
    const title = document.createElement('div');
    title.className = 'estado-note-title';
    title.textContent = item.label;
    wrap.appendChild(title);
    const excerpt = document.createElement('pre');
    excerpt.className = 'estado-note-excerpt';
    excerpt.textContent = item.excerpt + (item.truncated ? '\n…' : '');
    wrap.appendChild(excerpt);
    container.appendChild(wrap);
  }
}

// Registro curado (crenças/princípios/objetivos/tarefas): cada item vem de
// Brian/*.md, uma linha = um item, tags + frase curta. Server só faz parsing
// literal (ver REGISTRY_FILES em server.js) — nada aqui inventa conteúdo.
function renderRegistryList(container, items, emptyMsg) {
  container.innerHTML = '';
  if (!items || !items.length) {
    container.innerHTML = `<div class="estado-empty">${emptyMsg}</div>`;
    return;
  }
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'estado-registry-row';

    const tagsEl = document.createElement('div');
    tagsEl.className = 'estado-registry-tags';
    for (const tag of item.tags || []) {
      const badge = document.createElement('span');
      badge.className = 'estado-registry-tag';
      badge.textContent = tag;
      tagsEl.appendChild(badge);
    }
    row.appendChild(tagsEl);

    const text = document.createElement('div');
    text.className = 'estado-registry-text';
    text.textContent = item.text;
    row.appendChild(text);

    if (item.source) {
      const source = document.createElement('div');
      source.className = 'estado-registry-source';
      source.textContent = item.source;
      row.appendChild(source);
    }

    container.appendChild(row);
  }
}

function renderEstado(data) {
  estadoGeneratedAtEl.textContent = `atualizado ${formatRelativeTime(data.generatedAt)}`;
  estadoHumorEl.textContent = (data.humor && data.humor.excerpt) || '(vazio)';
  if (data.humor && data.humor.truncated) {
    estadoHumorEl.textContent += '\n\n[cortado — hot.md continua além daqui]';
  }
  renderQuererEntry(estadoQuererAtualEl, data.querer && data.querer.atual, 'sem ciclo registrado ainda');
  renderTagRow(estadoQuererDriversEl, data.querer && data.querer.driverFrequencies, 'driver', 'sem histórico suficiente ainda');
  renderQuererHistorico(estadoQuererHistoricoEl, data.querer && data.querer.historico, 'sem histórico recente');
  renderNotesList(estadoSensacoesEl, data.sensacoes, 'nenhuma sensação recente');
  renderNotesList(estadoSentimentosEl, data.sentimentos, 'nenhum sentimento recente');
  renderTagRow(estadoHumorTagsEl, data.humorTags, 'tag', 'nenhuma palavra-chave de humor encontrada nas notas recentes');
  renderTagRow(estadoPersonalidadeTagsEl, data.personalidadeTags, 'tag', 'nenhuma palavra-chave de traço encontrada ainda');
  renderPersonalidade(estadoPersonalidadeEl, data.personalidade);
  const registros = data.registros || {};
  renderRegistryList(estadoCrencasEl, registros.crencas, 'nenhuma crença registrada ainda');
  renderRegistryList(estadoPrincipiosEl, registros.principios, 'nenhum princípio registrado ainda');
  renderRegistryList(estadoObjetivosEl, registros.objetivos, 'nenhum objetivo registrado ainda');
  renderRegistryList(estadoTarefasEl, registros.tarefas, 'nenhuma tarefa em aberto registrada');
}

async function loadEstado() {
  try {
    const res = await fetch('/status/estado');
    const data = await res.json();
    renderEstado(data);
  } catch (err) {
    console.error('erro carregando estado', err);
    estadoHumorEl.textContent = 'erro ao carregar estado';
  }
}

estadoToggleEl.addEventListener('click', () => {
  estadoPanelEl.classList.add('open');
  loadEstado();
  if (!estadoPollHandle) {
    estadoPollHandle = setInterval(loadEstado, 30000);
  }
});

estadoCloseEl.addEventListener('click', () => {
  estadoPanelEl.classList.remove('open');
  if (estadoPollHandle) {
    clearInterval(estadoPollHandle);
    estadoPollHandle = null;
  }
});

// ---------- SSE ----------
function connectEvents() {
  const source = new EventSource('/events');

  source.addEventListener('open', () => {
    statusEl.textContent = 'brian · conectado';
  });

  source.addEventListener('message', (evt) => {
    try {
      const data = JSON.parse(evt.data);
      if (data && data.message) {
        triggerPulse();
        showMessage(data.message);
        statusEl.textContent = 'brian · falou agora';
        prependHistoryEntry({
          id: `querer:${data.timestamp || Date.now()}`,
          source: 'querer',
          title: data.driver ? `pensamento em background (${data.driver})` : 'pensamento em background',
          content: data.message,
          timestamp: data.timestamp || new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('erro parseando evento SSE', err);
    }
  });

  source.addEventListener('react', (evt) => {
    try {
      const data = JSON.parse(evt.data);
      triggerPulse(data.intensity ?? 0.6, data.color ?? null, data.duration ?? 2500);
      if (data.label) showReactLabel(data.label);
    } catch (err) {
      console.error('erro parseando evento SSE (react)', err);
    }
  });

  source.onerror = () => {
    statusEl.textContent = 'brian · reconectando...';
  };
}

connectEvents();

// ---------- loop de animacao ----------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  const dt = clock.getDelta();

  blobUniforms.uTime.value = t;

  // respiracao suave constante
  const breathe = 1 + Math.sin(t * 0.6) * 0.03;
  blob.scale.setScalar(breathe + pulseStrength * 0.18);

  // decaimento do pulso e transicao de cor
  pulseStrength = Math.max(0, pulseStrength - dt * reactDecayRate);
  blobUniforms.uGlow.value = pulseStrength;
  blobUniforms.uColor.value.copy(COLOR_IDLE).lerp(reactColor || COLOR_PULSE, pulseStrength * 0.7);

  blob.rotation.y += 0.0025 + pulseStrength * 0.01;
  blob.rotation.x += 0.0008;

  gridGroup.rotation.y -= 0.0012;
  gridGroup.rotation.x += 0.0005;
  gridMesh2.rotation.y += 0.0009;

  const haloPulse = 1 + pulseStrength * 0.25;
  halo.scale.setScalar(haloPulse);
  halo.material.opacity = 0.05 + pulseStrength * 0.06;

  renderer.render(scene, camera);
}

animate();
