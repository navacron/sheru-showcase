import './styles.css';

type Family = 'sheru' | 'pi';
type Status = 'checking' | 'pending' | 'ready' | 'active';

interface Palette {
  skyTop: string;
  skyBottom: string;
  orb: string;
  orbGlow: string;
  hillFar: string;
  hillNear: string;
  silhouette: string;
  orbY: number;
}

interface Experiment {
  id: string;
  name: string;
  family: Family;
  agent: string;
  model: string;
  mode: string;
  palette: Palette;
}

const experiments: Experiment[] = [
  {
    id: 'sheru-local',
    name: 'Sheru Local',
    family: 'sheru',
    agent: 'Sheru',
    model: 'Qwen',
    mode: 'Local',
    palette: {
      skyTop: '#f6c27a', skyBottom: '#fbe7c0', orb: '#fff4d6', orbGlow: '#ffd88a',
      hillFar: '#c79a5b', hillNear: '#8a6a3a', silhouette: '#3b2f1c', orbY: 120,
    },
  },
  {
    id: 'sheru-cloud',
    name: 'Sheru Cloud',
    family: 'sheru',
    agent: 'Sheru',
    model: 'Claude',
    mode: 'Cloud',
    palette: {
      skyTop: '#e9a24a', skyBottom: '#f7d58e', orb: '#fff8e0', orbGlow: '#ffe2a0',
      hillFar: '#b9843e', hillNear: '#7d5a28', silhouette: '#33260f', orbY: 70,
    },
  },
  {
    id: 'sheru-hybrid',
    name: 'Sheru Hybrid',
    family: 'sheru',
    agent: 'Sheru',
    model: 'Qwen + Claude',
    mode: 'Hybrid',
    palette: {
      skyTop: '#b8502f', skyBottom: '#f0a24c', orb: '#ffd79a', orbGlow: '#ff9a4a',
      hillFar: '#8c4a2a', hillNear: '#55301d', silhouette: '#24150d', orbY: 128,
    },
  },
  {
    id: 'pi-local',
    name: 'Pi Local',
    family: 'pi',
    agent: 'Pi',
    model: 'Qwen',
    mode: 'Local',
    palette: {
      skyTop: '#4a3557', skyBottom: '#e08a5a', orb: '#ffc68a', orbGlow: '#f07c4a',
      hillFar: '#5a3e4a', hillNear: '#33242c', silhouette: '#150f13', orbY: 136,
    },
  },
  {
    id: 'pi-cloud',
    name: 'Pi Cloud',
    family: 'pi',
    agent: 'Pi',
    model: 'Claude',
    mode: 'Cloud',
    palette: {
      skyTop: '#0e1f2a', skyBottom: '#2e4a48', orb: '#f3ead2', orbGlow: '#c9d8c4',
      hillFar: '#1f3530', hillNear: '#122420', silhouette: '#060d0b', orbY: 56,
    },
  },
];

const appUrl = (id: string) => `/safari/${id}/`;

// ---------------------------------------------------------------------------
// Illustration helpers (inline SVG, no external assets)
// ---------------------------------------------------------------------------

function acacia(x: number, y: number, s: number, fill: string): string {
  return `
    <g transform="translate(${x} ${y}) scale(${s})" fill="${fill}" stroke="${fill}">
      <path d="M0 0 C1 -12 2 -22 1 -30 M1 -24 C-4 -34 -10 -40 -18 -46 M1 -26 C6 -36 12 -42 20 -48 M1 -30 C1 -40 2 -46 2 -54"
            fill="none" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="-16" cy="-48" rx="20" ry="5" stroke="none"/>
      <ellipse cx="16" cy="-50" rx="24" ry="5.5" stroke="none"/>
      <ellipse cx="0" cy="-55" rx="26" ry="5" stroke="none"/>
    </g>`;
}

function grassTufts(y: number, count: number, width: number, fill: string, seed: number): string {
  let out = '';
  let r = seed;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < count; i++) {
    const x = rand() * width;
    const h = 5 + rand() * 9;
    out += `<path d="M${x} ${y} l-3 ${-h} l3 ${h * 0.4} l2 ${-h * 1.2} l1 ${h * 1.2} l3 ${-h * 0.8} l-1 ${h * 0.8}z" fill="${fill}"/>`;
  }
  return out;
}

function pawPrint(fill: string): string {
  return `
    <svg viewBox="0 0 64 64" aria-hidden="true" class="paw"><g fill="${fill}">
      <ellipse cx="32" cy="42" rx="14" ry="12"/>
      <ellipse cx="14" cy="26" rx="6" ry="8" transform="rotate(-18 14 26)"/>
      <ellipse cx="25" cy="15" rx="6" ry="8" transform="rotate(-6 25 15)"/>
      <ellipse cx="39" cy="15" rx="6" ry="8" transform="rotate(6 39 15)"/>
      <ellipse cx="50" cy="26" rx="6" ry="8" transform="rotate(18 50 26)"/>
    </g></svg>`;
}

function cardScene(id: string, p: Palette): string {
  const sky = `sky-${id}`;
  const glow = `glow-${id}`;
  return `
    <svg class="scene" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${p.skyTop}"/>
          <stop offset="1" stop-color="${p.skyBottom}"/>
        </linearGradient>
        <radialGradient id="${glow}">
          <stop offset="0" stop-color="${p.orbGlow}" stop-opacity="0.85"/>
          <stop offset="1" stop-color="${p.orbGlow}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill="url(#${sky})"/>
      <circle class="orb-glow" cx="214" cy="${p.orbY}" r="70" fill="url(#${glow})"/>
      <circle cx="214" cy="${p.orbY}" r="22" fill="${p.orb}"/>
      <path d="M0 150 C40 132 90 140 130 146 C180 152 230 128 320 140 V200 H0Z" fill="${p.hillFar}"/>
      ${acacia(72, 152, 1.15, p.silhouette)}
      ${acacia(268, 146, 0.7, p.silhouette)}
      <path d="M0 170 C60 160 120 168 170 172 C230 176 270 162 320 166 V200 H0Z" fill="${p.hillNear}"/>
      ${grassTufts(172, 26, 320, p.silhouette, id.length * 97)}
      <rect y="176" width="320" height="24" fill="${p.silhouette}"/>
    </svg>`;
}

function heroScene(): string {
  return `
    <svg viewBox="0 0 1440 560" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#0d1a13"/>
          <stop offset="0.35" stop-color="#3d3a22"/>
          <stop offset="0.7" stop-color="#c7782f"/>
          <stop offset="1" stop-color="#f3c66d"/>
        </linearGradient>
        <radialGradient id="hero-sun">
          <stop offset="0" stop-color="#fff1c4"/>
          <stop offset="0.25" stop-color="#ffd27a" stop-opacity="0.9"/>
          <stop offset="1" stop-color="#ffb24a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1440" height="560" fill="url(#hero-sky)"/>
      <circle class="hero-sun-glow" cx="980" cy="430" r="360" fill="url(#hero-sun)"/>
      <circle cx="980" cy="430" r="92" fill="#ffe7a8"/>
      <g class="birds" fill="none" stroke="#2a2212" stroke-width="2.4" stroke-linecap="round">
        <path d="M300 170 q10 -9 20 0 q10 -9 20 0"/>
        <path d="M352 196 q7 -6 14 0 q7 -6 14 0"/>
        <path d="M268 210 q6 -5 12 0 q6 -5 12 0"/>
      </g>
      <path d="M0 470 C180 430 360 450 540 462 C760 476 920 420 1120 438 C1260 450 1360 440 1440 446 V560 H0Z" fill="#6b4a22" opacity="0.85"/>
      ${acacia(220, 474, 3.2, '#1a160c')}
      ${acacia(1240, 452, 2.1, '#1a160c')}
      ${acacia(720, 470, 1.2, '#2a2110')}
      <path d="M0 505 C220 488 420 500 640 508 C880 516 1100 492 1440 500 V560 H0Z" fill="#1d2414"/>
      ${grassTufts(512, 120, 1440, '#121a0f', 7)}
      <rect y="520" width="1440" height="40" fill="#0d1a13"/>
    </svg>`;
}

// ---------------------------------------------------------------------------
// Detection: an experiment counts as implemented once its index.html loads a
// script of its own (the placeholder has none). Dev-server and hosting
// injections (/@vite/client, remote toolbars) are ignored.
// ---------------------------------------------------------------------------

async function isImplemented(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return false;
    const html = await res.text();
    const tags = html.match(/<script\b[^>]*>/gi) ?? [];
    return tags.some((tag) => {
      const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
      if (!src) return true; // inline script
      return !src.includes('/@vite/client') && !/^(https?:)?\/\//i.test(src);
    });
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

interface CardHandle {
  experiment: Experiment;
  root: HTMLElement;
  preview: HTMLElement;
  setStatus(status: Status): void;
  status: Status;
}

const cards: CardHandle[] = [];

function createCard(exp: Experiment, index: number): CardHandle {
  const root = document.createElement('article');
  root.className = `card card-${exp.family}`;
  root.dataset.id = exp.id;
  root.innerHTML = `
    <div class="preview" data-status="checking">
      ${cardScene(exp.id, exp.palette)}
      <button class="activate" type="button" aria-label="Activate ${exp.name} preview">
        <span class="activate-icon" aria-hidden="true"></span>
        <span class="activate-label">Wake preview</span>
      </button>
      <div class="pending-badge">
        ${pawPrint('currentColor')}
        <span>Awaiting expedition</span>
      </div>
      <button class="stop" type="button" aria-label="Stop ${exp.name} preview">Stop</button>
    </div>
    <div class="card-body">
      <div class="card-heading">
        <span class="card-index">${String(index + 1).padStart(2, '0')}</span>
        <div>
          <h3>${exp.name}</h3>
          <p class="model">${exp.model}</p>
        </div>
      </div>
      <dl class="chips">
        <div><dt>Agent</dt><dd>${exp.agent}</dd></div>
        <div><dt>Model</dt><dd>${exp.model}</dd></div>
        <div><dt>Run</dt><dd>${exp.mode}</dd></div>
      </dl>
      <div class="card-actions">
        <span class="status-pill" data-status="checking">Checking</span>
        <a class="launch" href="${appUrl(exp.id)}" target="_blank" rel="noopener">
          Launch <span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>`;

  const preview = root.querySelector<HTMLElement>('.preview')!;
  const pill = root.querySelector<HTMLElement>('.status-pill')!;

  const handle: CardHandle = {
    experiment: exp,
    root,
    preview,
    status: 'checking',
    setStatus(status) {
      handle.status = status;
      preview.dataset.status = status;
      root.dataset.status = status;
      const pillStatus = status === 'active' ? 'ready' : status;
      pill.dataset.status = pillStatus;
      pill.textContent = { checking: 'Checking', pending: 'Pending', ready: 'Ready', active: 'Ready' }[status];
    },
  };

  root.querySelector('.activate')!.addEventListener('click', () => activate(handle));
  root.querySelector('.stop')!.addEventListener('click', () => deactivate(handle));

  cards.push(handle);
  return handle;
}

function activate(card: CardHandle): void {
  if (card.status !== 'ready') return;
  for (const other of cards) if (other !== card) deactivate(other);

  const iframe = document.createElement('iframe');
  iframe.src = appUrl(card.experiment.id);
  iframe.title = `${card.experiment.name} — live preview`;
  iframe.allow = 'fullscreen; autoplay; gamepad';
  iframe.addEventListener('load', () => iframe.focus(), { once: true });
  card.preview.append(iframe);
  card.setStatus('active');
}

function deactivate(card: CardHandle): void {
  if (card.status !== 'active') return;
  card.preview.querySelector('iframe')?.remove();
  card.setStatus('ready');
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

document.querySelector('.hero-scene')!.innerHTML = heroScene();

const grids: Record<Family, HTMLElement> = {
  sheru: document.getElementById('sheru-grid')!,
  pi: document.getElementById('pi-grid')!,
};
experiments.forEach((exp, i) => grids[exp.family].append(createCard(exp, i).root));

const tally = document.getElementById('tally')!;
Promise.all(
  cards.map(async (card) => {
    const ready = await isImplemented(appUrl(card.experiment.id));
    card.setStatus(ready ? 'ready' : 'pending');
    return ready;
  }),
).then((results) => {
  const done = results.filter(Boolean).length;
  tally.textContent =
    done === 0
      ? `${cards.length} expeditions · awaiting departure`
      : `${done} of ${cards.length} expeditions returned`;
});
