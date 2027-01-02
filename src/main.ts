import './styles.css';
import readme from '../README.md?raw';
import { cardScene, heroScene, pawPrint, type Palette } from './scenes';

type Status = 'checking' | 'pending' | 'ready' | 'live';

interface Experiment {
  id: string;
  name: string;
  short: string;
  agent: string;
  model: string;
  palette: Palette;
}

const experiments: Experiment[] = [
  {
    id: 'sheru-local',
    name: 'Sheru Local',
    short: 'Local',
    agent: 'Sheru',
    model: 'Qwen 4 35B A3B',
    palette: {
      skyTop: '#f6c27a', skyBottom: '#fbe7c0', orb: '#fff4d6', orbGlow: '#ffd88a',
      hillFar: '#c79a5b', hillNear: '#8a6a3a', silhouette: '#3b2f1c', orbY: 120,
    },
  },
  {
    id: 'sheru-cloud',
    name: 'Sheru Cloud',
    short: 'Cloud',
    agent: 'Sheru',
    model: 'Claude Opus',
    palette: {
      skyTop: '#e9a24a', skyBottom: '#f7d58e', orb: '#fff8e0', orbGlow: '#ffe2a0',
      hillFar: '#b9843e', hillNear: '#7d5a28', silhouette: '#33260f', orbY: 70,
    },
  },
  {
    id: 'sheru-hybrid',
    name: 'Sheru Hybrid',
    short: 'Hybrid',
    agent: 'Sheru',
    model: 'Qwen + Claude',
    palette: {
      skyTop: '#b8502f', skyBottom: '#f0a24c', orb: '#ffd79a', orbGlow: '#ff9a4a',
      hillFar: '#8c4a2a', hillNear: '#55301d', silhouette: '#24150d', orbY: 128,
    },
  },
];

const appUrl = (id: string) => `/safari/${id}/`;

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
// Stages: one large, playable view per variation. Only one game runs at a
// time — the one most in view — so three WebGL apps never compete.
// ---------------------------------------------------------------------------

interface Stage {
  experiment: Experiment;
  section: HTMLElement;
  screen: HTMLElement;
  status: Status;
  setStatus(status: Status): void;
}

const stages: Stage[] = [];
let live: Stage | null = null;

function createStage(exp: Experiment, index: number): Stage {
  const section = document.createElement('section');
  section.className = 'stage';
  section.id = exp.id;
  section.setAttribute('aria-labelledby', `${exp.id}-title`);
  section.innerHTML = `
    <header class="stage-head">
      <div class="stage-title">
        <span class="stage-index">${String(index + 1).padStart(2, '0')}</span>
        <div>
          <h3 id="${exp.id}-title">${exp.name}</h3>
          <dl class="chips">
            <div><dt>Agent</dt><dd>${exp.agent}</dd></div>
            <div><dt>Model</dt><dd>${exp.model}</dd></div>
          </dl>
        </div>
      </div>
      <div class="stage-actions">
        <span class="status-pill" data-status="checking">Checking</span>
        <button class="ghost restart" type="button">Restart</button>
        <button class="ghost fullscreen" type="button">Full screen</button>
        <a class="launch" href="${appUrl(exp.id)}" target="_blank" rel="noopener">New tab <span aria-hidden="true">↗</span></a>
      </div>
    </header>
    <div class="screen" data-status="checking">
      ${cardScene(exp.id, exp.palette)}
      <button class="activate" type="button" aria-label="Play ${exp.name}">
        <span class="activate-icon" aria-hidden="true"></span>
        <span class="activate-label">Play</span>
      </button>
      <div class="pending-badge">
        ${pawPrint('currentColor')}
        <span>Awaiting expedition</span>
      </div>
    </div>`;

  const screen = section.querySelector<HTMLElement>('.screen')!;
  const pill = section.querySelector<HTMLElement>('.status-pill')!;

  const stage: Stage = {
    experiment: exp,
    section,
    screen,
    status: 'checking',
    setStatus(status) {
      stage.status = status;
      screen.dataset.status = status;
      section.dataset.status = status;
      pill.dataset.status = status;
      pill.textContent = { checking: 'Checking', pending: 'Pending', ready: 'Ready', live: 'Live' }[status];
    },
  };

  section.querySelector('.activate')!.addEventListener('click', () => goLive(stage, true));
  section.querySelector('.restart')!.addEventListener('click', () => {
    if (stage.status === 'live') stop(stage);
    goLive(stage, true);
  });
  section.querySelector('.fullscreen')!.addEventListener('click', () => {
    goLive(stage, true);
    void screen.requestFullscreen?.().catch(() => {});
  });

  stages.push(stage);
  return stage;
}

function goLive(stage: Stage, focus: boolean): void {
  if (stage.status === 'live') {
    if (focus) stage.screen.querySelector('iframe')?.focus();
    return;
  }
  if (stage.status !== 'ready') return;
  if (live) stop(live);

  const iframe = document.createElement('iframe');
  iframe.src = appUrl(stage.experiment.id);
  iframe.title = `${stage.experiment.name} — playable game`;
  iframe.allow = 'fullscreen; autoplay; gamepad';
  if (focus) iframe.addEventListener('load', () => iframe.focus(), { once: true });
  stage.screen.append(iframe);
  stage.setStatus('live');
  live = stage;
}

function stop(stage: Stage): void {
  if (stage.status !== 'live') return;
  stage.screen.querySelector('iframe')?.remove();
  stage.setStatus('ready');
  if (live === stage) live = null;
}

/** Start whichever ready game fills most of the viewport. */
function watchScroll(): void {
  const ratios = new Map<Element, number>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) ratios.set(entry.target, entry.intersectionRatio);
      let best: Stage | null = null;
      let bestRatio = 0;
      for (const stage of stages) {
        const ratio = ratios.get(stage.screen) ?? 0;
        if (stage.status !== 'checking' && stage.status !== 'pending' && ratio > bestRatio) {
          best = stage;
          bestRatio = ratio;
        }
      }
      if (best && bestRatio >= 0.6) goLive(best, false);
    },
    { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
  );
  for (const stage of stages) observer.observe(stage.screen);
}

// ---------------------------------------------------------------------------
// Starter prompt, read from the README so there is one source of truth.
// ---------------------------------------------------------------------------

function showStarterPrompt(): void {
  const text = /### Starter prompt\s+```text\n([\s\S]*?)```/.exec(readme)?.[1].trim();
  if (!text) return;
  document.getElementById('prompt')!.hidden = false;
  document.getElementById('prompt-text')!.textContent = text;
}

/** Buttons with data-copy="<element id>" copy that element's text. */
function wireCopyButtons(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
    button.addEventListener('click', async () => {
      const text = document.getElementById(button.dataset.copy!)?.textContent?.trim() ?? '';
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Select to copy';
      }
      setTimeout(() => (button.textContent = 'Copy'), 1800);
    });
  }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

document.querySelector('.hero-scene')!.innerHTML = heroScene();

const stageList = document.getElementById('stages')!;
const jump = document.getElementById('jump')!;
experiments.forEach((exp, i) => {
  stageList.append(createStage(exp, i).section);
  jump.insertAdjacentHTML(
    'beforeend',
    `<a href="#${exp.id}"><span>${exp.short}</span><small>${exp.model}</small></a>`,
  );
});
jump.insertAdjacentHTML('beforeend', `<a href="#prompt" class="jump-prompt"><span>Starter prompt</span></a>`);

showStarterPrompt();
wireCopyButtons();

const tally = document.getElementById('tally')!;
Promise.all(
  stages.map(async (stage) => {
    const ready = await isImplemented(appUrl(stage.experiment.id));
    stage.setStatus(ready ? 'ready' : 'pending');
    return ready;
  }),
).then((results) => {
  const done = results.filter(Boolean).length;
  tally.textContent =
    done === 0
      ? `${stages.length} expeditions · awaiting departure`
      : `${done} of ${stages.length} expeditions ready to play`;
  watchScroll();
});
