export type GamePhase = 'title' | 'playing' | 'won' | 'lost';

function $<T extends HTMLElement>(_tag: string, id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as T;
}

export class UI {
  private hudEl = $('HTMLDivElement', 'hud');
  private scoreEl = $('HTMLSpanElement', 'score');
  private treasureEl = $('HTMLSpanElement', 'treasures');
  private timerEl = $('HTMLSpanElement', 'timer');
  private energyFill = $('HTMLDivElement', 'energy-fill');
  private toastEl = $('HTMLDivElement', 'toast');
  private flashEl = $('HTMLDivElement', 'damage-flash');
  private hintEl = $('HTMLDivElement', 'hint');
  private titleScreen = $('HTMLDivElement', 'title-screen');
  private endScreen = $('HTMLDivElement', 'end-screen');
  private endTitle = $('HTMLHeadingElement', 'end-title');
  private endSubtitle = $('HTMLParagraphElement', 'end-subtitle');
  private endStats = $('HTMLParagraphElement', 'end-stats');
  private bestTitle = $('HTMLParagraphElement', 'best-title');
  private muteBtn = $('HTMLButtonElement', 'mute-btn');

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  muted = false;

  constructor(opts: {
    onStart: () => void;
    onRestart: () => void;
    onToggleMute: () => boolean; // returns new muted state
  }) {
    $('HTMLButtonElement', 'start-btn').addEventListener('click', opts.onStart);
    $('HTMLButtonElement', 'restart-btn').addEventListener('click', opts.onRestart);
    this.muteBtn.addEventListener('click', () => {
      this.muted = opts.onToggleMute();
      this.muteBtn.textContent = this.muted ? '🔇' : '🔊';
    });
  }

  showTitle(best: number | null) {
    this.titleScreen.classList.remove('hidden');
    this.endScreen.classList.add('hidden');
    this.hudEl.classList.add('hidden');
    this.bestTitle.textContent = best != null ? `Best score: ${best}` : '';
  }

  startGame(total: number) {
    this.titleScreen.classList.add('hidden');
    this.endScreen.classList.add('hidden');
    this.hudEl.classList.remove('hidden');
    this.hintEl.classList.remove('hidden');
    setTimeout(() => this.hintEl.classList.add('hidden'), 5000);
    this.setTreasures(0, total);
    this.setScore(0);
    this.setTimer(0);
    this.setEnergy(100);
  }

  endGame(won: boolean, score: number, treasures: number, total: number, timeSec: number, best: number | null) {
    this.endTitle.textContent = won ? '🏆 Victory!' : '😴 Out of Energy…';
    this.endTitle.style.color = won ? 'var(--gold)' : '#e88f6a';
    this.endSubtitle.textContent = won ? 'Sheru found every treasure!' : 'The savanna is tough on little lions.';
    const m = Math.floor(timeSec / 60);
    const s = Math.floor(timeSec % 60).toString().padStart(2, '0');
    this.endStats.innerHTML =
      `Score: <b>${score}</b><br>` +
      `Treasures: <b>${treasures} / ${total}</b><br>` +
      `Time: <b>${m}:${s}</b>` +
      (best != null ? `<br>Best: <b>${best}</b>` : '');
    this.endScreen.classList.remove('hidden');
    this.hudEl.classList.add('hidden');
  }

  setScore(v: number) { this.scoreEl.textContent = String(v); }
  setTreasures(v: number, total: number) { this.treasureEl.textContent = `${v} / ${total}`; }
  setEnergy(pct: number) {
    const p = Math.max(0, Math.min(100, pct));
    this.energyFill.style.width = `${p}%`;
    this.energyFill.classList.toggle('low', p < 30);
  }
  setTimer(sec: number) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    this.timerEl.textContent = `${m}:${s}`;
  }

  toast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), 1400);
  }

  damageFlash() {
    this.flashEl.classList.add('show');
    setTimeout(() => this.flashEl.classList.remove('show'), 120);
  }
}