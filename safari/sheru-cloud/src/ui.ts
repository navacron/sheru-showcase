import * as THREE from 'three';
import { BOUND, TRAILS, WATER } from './terrain';
import { clamp } from './util';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export type State = 'loading' | 'title' | 'play' | 'pause' | 'finale' | 'won' | 'lost';
export interface Blip { x: number; z: number; color: string; size: number; shape?: 'gem' | 'peak'; pin?: boolean }

/** Saves live under the app's own path so sibling apps on this origin never collide. */
const BASE = new URL('.', location.href).pathname;
export const store = {
  get(key: string) { try { return localStorage.getItem(BASE + key); } catch { return null; } },
  set(key: string, v: string) { try { localStorage.setItem(BASE + key, v); } catch { /* private mode */ } },
};

export class Input {
  x = 0;
  y = 0;
  run = false;
  dragX = 0;
  dragY = 0;
  zoom = 0;
  enabled = false;
  onAction: (a: 'jump' | 'roar' | 'talk') => void = () => {};
  onPause: () => void = () => {};
  onMute: () => void = () => {};
  private keys = new Set<string>();
  private stick = { x: 0, y: 0, id: -1 };
  private knob = $('stick').firstElementChild as HTMLElement;

  constructor() {
    const act: Record<string, 'jump' | 'roar' | 'talk'> = { Space: 'jump', KeyR: 'roar', KeyF: 'roar', KeyE: 'talk', Enter: 'talk' };
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'KeyM' && !e.repeat) this.onMute();
      if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) this.onPause();
      if (!this.enabled) return;
      if (e.code.startsWith('Arrow') || act[e.code]) e.preventDefault();
      this.keys.add(e.code);
      if (act[e.code] && !e.repeat) {
        this.onAction(act[e.code]);
        $(act[e.code]).classList.add('down');
      }
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (act[e.code]) $(act[e.code]).classList.remove('down');
    });
    addEventListener('blur', () => this.release());
    for (const a of ['jump', 'roar', 'talk'] as const) {
      $(a).addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.enabled) this.onAction(a); });
    }
    $('pause').addEventListener('click', () => this.onPause());
    $('mute').addEventListener('click', () => this.onMute());

    const s = $('stick');
    const move = (e: PointerEvent) => {
      if (e.pointerId !== this.stick.id) return;
      const r = s.getBoundingClientRect(), R = r.width / 2;
      let x = (e.clientX - r.left - R) / (R * 0.8), y = (e.clientY - r.top - R) / (R * 0.8);
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      this.stick.x = x;
      this.stick.y = y;
      this.knob.style.transform = `translate(${x * R * 0.72}px, ${y * R * 0.72}px)`;
      s.classList.toggle('run', l > 0.93);
    };
    const drop = (e: PointerEvent) => { if (e.pointerId === this.stick.id) this.dropStick(); };
    s.addEventListener('pointerdown', (e) => { e.preventDefault(); this.stick.id = e.pointerId; s.setPointerCapture(e.pointerId); move(e); });
    s.addEventListener('pointermove', move);
    s.addEventListener('pointerup', drop);
    s.addEventListener('pointercancel', drop);

    const view = $('view');
    let look = -1, lx = 0, ly = 0;
    view.addEventListener('pointerdown', (e) => { if (look < 0) { look = e.pointerId; lx = e.clientX; ly = e.clientY; view.setPointerCapture(look); } });
    view.addEventListener('pointermove', (e) => {
      if (e.pointerId !== look) return;
      this.dragX += e.clientX - lx;
      this.dragY += e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
    });
    const end = (e: PointerEvent) => { if (e.pointerId === look) look = -1; };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    view.addEventListener('wheel', (e) => { this.zoom += e.deltaY * 0.004; }, { passive: true });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private dropStick() {
    this.stick = { x: 0, y: 0, id: -1 };
    this.knob.style.transform = '';
    $('stick').classList.remove('run');
  }
  release() {
    this.keys.clear();
    this.dropStick();
    for (const a of ['jump', 'roar', 'talk']) $(a).classList.remove('down');
  }
  poll() {
    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0);
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x;
    let y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - this.stick.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; } else if (l < 0.12) x = y = 0;
    this.x = x;
    this.y = y;
    this.run = !!k('ShiftLeft', 'ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.93;
  }
}

export interface Result { won: boolean; gems: number; coins: number; coinTotal: number; friends: number; time: number; bonus: number; score: number; best: number; record: boolean }

export class Ui {
  private floats: { el: HTMLElement; p: THREE.Vector3; t: number }[] = [];
  private toastT = 0;
  private speechT = 0;
  private shown: Record<string, string> = {};
  private map = $<HTMLCanvasElement>('map').getContext('2d')!;
  private v = new THREE.Vector3();
  onButton: (id: string) => void = () => {};

  constructor(colors: string[]) {
    $('gems').innerHTML = colors.map((c) => `<i style="--gem:${c}"></i>`).join('');
    $('screen').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) this.onButton(b.dataset.do!);
    });
  }
  state(s: State) { document.body.dataset.state = s; }

  /** Touch the DOM only when the value actually changed. */
  private set(id: string, v: string, apply: (el: HTMLElement, v: string) => void = (el, x) => { el.textContent = x; }) {
    if (this.shown[id] === v) return;
    this.shown[id] = v;
    apply($(id.split('.')[0]), v);
  }
  energy(v: number) {
    this.set('energy-fill', `${Math.round(v)}%`, (el, x) => { el.style.width = x; });
    this.set('energy.now', String(Math.round(v)), (el, x) => el.setAttribute('aria-valuenow', x));
    this.set('energy.low', String(v < 26), (el, x) => el.classList.toggle('low', x === 'true'));
  }
  gained() {
    const e = $('energy');
    e.classList.remove('gain');
    void e.offsetWidth;
    e.classList.add('gain');
  }
  gems(found: boolean[]) {
    this.set('gems', found.map(Number).join(''), (el) => {
      found.forEach((f, i) => el.children[i].classList.toggle('on', f));
      el.setAttribute('aria-label', `Sun gems found: ${found.filter(Boolean).length} of ${found.length}`);
    });
  }
  score(v: number, combo: number) {
    this.set('score', Math.round(v).toLocaleString('en'));
    this.set('combo', combo > 1 ? `Streak x${combo}` : '');
  }
  objective(s: string) { this.set('objective', s); }
  talk(on: boolean) { this.set('talk.on', String(on), (el, x) => el.classList.toggle('on', x === 'true')); }
  roarWait(k: number) { this.set('roar.wait', k.toFixed(2), (el, x) => el.style.setProperty('--wait', x)); }
  vignette(k: number) { this.set('vignette', k.toFixed(2), (el, x) => { el.style.opacity = x; }); }
  muted(m: boolean) { $('mute').classList.toggle('off', m); $('mute').setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound'); }
  toast(s: string, secs = 2.4) { $('toast').textContent = s; $('toast').classList.add('on'); this.toastT = secs; }
  say(who: string, line: string, secs = 6) {
    $('speaker').textContent = who;
    $('line').textContent = line;
    $('speech').classList.add('on');
    this.speechT = secs;
  }
  hush() { this.speechT = this.toastT = 0; for (const i of ['speech', 'toast']) $(i).classList.remove('on'); }
  race(info: { text: string; you: number; zuri: number } | null) {
    $('race').hidden = !info;
    if (!info) return;
    this.set('race-text', info.text);
    this.set('race-you', `${(clamp(info.you) * 100).toFixed(1)}%`, (el, x) => { el.style.left = x; });
    this.set('race-zuri', `${(clamp(info.zuri) * 100).toFixed(1)}%`, (el, x) => { el.style.left = x; });
  }
  float(text: string, at: THREE.Vector3, color = '#fff') {
    if (this.floats.length > 14) this.floats.shift()!.el.remove();
    const el = document.createElement('span');
    el.textContent = text;
    el.style.color = color;
    $('floats').append(el);
    this.floats.push({ el, p: at.clone(), t: 0 });
  }

  update(dt: number, cam: THREE.Camera) {
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').classList.remove('on');
    if (this.speechT > 0 && (this.speechT -= dt) <= 0) $('speech').classList.remove('on');
    this.floats = this.floats.filter((f) => {
      f.t += dt;
      if (f.t > 1.1) { f.el.remove(); return false; }
      this.v.copy(f.p).project(cam);
      const x = (this.v.x * 0.5 + 0.5) * innerWidth, y = (0.5 - this.v.y * 0.5) * innerHeight - 70 * (1 - (1 - f.t / 1.1) ** 3);
      const s = f.t < 0.15 ? 0.5 + f.t * 4.5 : 1.17 - Math.min(0.17, (f.t - 0.15) * 1.2);
      f.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
      f.el.style.opacity = String(this.v.z > 1 ? 0 : clamp((1.1 - f.t) * 3));
      return true;
    });
  }

  /** Heading-up map: whatever is at the top is straight ahead of the camera. */
  drawMap(px: number, pz: number, yaw: number, facing: number, blips: Blip[]) {
    const g = this.map, R = 132, scale = R / 46, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const at = (x: number, z: number): [number, number] => {
      const dx = (x - px) * scale, dz = (z - pz) * scale;
      return [R + (-fz * dx + fx * dz), R - (fx * dx + fz * dz)];
    };
    g.clearRect(0, 0, 264, 264);
    g.save();
    g.beginPath();
    g.arc(R, R, R, 0, 7);
    g.clip();
    g.fillStyle = '#b9844a';
    g.fillRect(0, 0, 264, 264);
    g.fillStyle = '#e2b458';
    g.beginPath();
    g.arc(...at(0, 0), (BOUND + 1) * scale, 0, 7);
    g.fill();
    g.strokeStyle = '#d08d57';
    g.lineWidth = 9;
    g.lineJoin = g.lineCap = 'round';
    for (const t of TRAILS) {
      g.beginPath();
      for (const p of t) g.lineTo(...at(p[0], p[1]));
      g.stroke();
    }
    g.fillStyle = '#2fa7a4';
    g.beginPath();
    g.arc(...at(WATER.x, WATER.z), WATER.r * scale, 0, 7);
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#3a1d2b';
    for (const b of blips) {
      let [x, y] = at(b.x, b.z);
      const d = Math.hypot(x - R, y - R), far = d > R - 18;
      if (far && !b.pin) continue;
      if (far) { x = R + ((x - R) / d) * (R - 18); y = R + ((y - R) / d) * (R - 18); }
      const s = b.size * (far ? 0.85 : 1);
      g.fillStyle = b.color;
      g.beginPath();
      if (b.shape === 'gem') { g.moveTo(x, y - s * 1.25); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.25); g.lineTo(x - s, y); g.closePath(); }
      else if (b.shape === 'peak') { g.moveTo(x, y - s); g.lineTo(x + s * 1.15, y + s * 0.8); g.lineTo(x - s * 1.15, y + s * 0.8); g.closePath(); }
      else g.arc(x, y, s, 0, 7);
      g.stroke();
      g.fill();
    }
    g.translate(R, R);
    g.rotate(yaw - facing);
    g.beginPath();
    g.moveTo(0, -17); g.lineTo(12, 12); g.lineTo(0, 6); g.lineTo(-12, 12); g.closePath();
    g.fillStyle = '#fff';
    g.stroke();
    g.fill();
    g.restore();
  }

  title(best: number) {
    $('screen').innerHTML = `<div>
      <h1>Sheru's<b>Safari</b></h1>
      <p class="intro">The Sun Crown has shattered! Find its seven gems, make a few friends and carry them all to the top of Pride Rock before Sheru runs out of energy.</p>
      <button type="button" class="go" data-do="start">Start the safari</button>
      ${best ? `<ul class="keys"><li><kbd>${best.toLocaleString('en')}</kbd>Best score</li></ul>` : ''}
      ${KEYS}
    </div>`;
  }
  pause() {
    $('screen').innerHTML = `<div class="card"><h2>Paused in the shade</h2><p>Mangoes and friends restore energy. Roar when hyenas get close.</p>${KEYS}
      <button type="button" class="go" data-do="resume">Keep going</button><button type="button" class="alt" data-do="restart">Restart</button></div>`;
    $('screen').querySelector('button')!.focus();
  }
  result(r: Result) {
    const stars = !r.won ? 0 : 1 + Number(r.coins >= r.coinTotal * 0.5) + Number(r.coins >= r.coinTotal * 0.8 && r.friends === 4);
    const star = (on: boolean) => `<svg viewBox="0 0 24 24" class="${on ? 'on' : ''}"><path d="M12 2.200l3 6.300 6.900.900-5 4.800 1.200 6.900L12 17.800 5.900 21.100l1.200-6.900-5-4.800 6.900-.900z"/></svg>`;
    const mm = `${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}`;
    $('screen').innerHTML = `<div class="card">
      ${r.won ? `<div class="stars" role="img" aria-label="${stars} of 3 stars">${[1, 2, 3].map((i) => star(i <= stars)).join('')}</div>` : ''}
      <h2>${r.won ? 'The savanna shines again!' : 'Time for a cat nap'}</h2>
      <p>${r.won ? (stars < 3 ? 'Collect 80% of the coins and help all four friends to earn three stars.' : 'A perfect safari. Sheru is king of the day!') : 'Sheru ran out of energy. Eat mangoes along the way and save running for when it counts.'}</p>
      <dl><dt>Sun gems</dt><dd>${r.gems} / 7</dd><dt>Coins</dt><dd>${r.coins} / ${r.coinTotal}</dd><dt>Friends helped</dt><dd>${r.friends} / 4</dd><dt>Time</dt><dd>${mm}</dd>
      ${r.won ? `<dt>Energy and speed bonus</dt><dd>${r.bonus.toLocaleString('en')}</dd>` : ''}
      <dt class="total">Score</dt><dd class="total">${r.score.toLocaleString('en')}</dd><dt>${r.record ? 'New best score!' : 'Best score'}</dt><dd>${r.best.toLocaleString('en')}</dd></dl>
      <button type="button" class="go" data-do="restart">${r.won ? 'Explore again' : 'Try again'}</button></div>`;
    $('screen').querySelector('button')!.focus({ preventScroll: true });
  }
}

const KEYS = `<ul class="keys desk"><li><kbd>WASD</kbd>Move</li><li><kbd>Shift</kbd>Run</li><li><kbd>Space</kbd>Jump</li><li><kbd>R</kbd>Roar</li><li><kbd>E</kbd>Talk</li><li><kbd>Drag</kbd>Look</li></ul>
  <ul class="keys touch"><li><kbd>Stick</kbd>Move, push far to run</li><li><kbd>Swipe</kbd>Look around</li></ul>`;
