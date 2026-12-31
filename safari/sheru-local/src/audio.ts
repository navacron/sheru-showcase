/** Tiny WebAudio synth — no external assets needed. */
export class AudioFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.35;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol = 0.5, delay = 0, slide = 0) {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  pickup() { this.tone(660, 0.12, 'sine', 0.5); this.tone(990, 0.18, 'sine', 0.45, 0.07); }
  treasure() {
    this.tone(523, 0.1, 'triangle', 0.5);
    this.tone(659, 0.1, 'triangle', 0.5, 0.08);
    this.tone(784, 0.16, 'triangle', 0.5, 0.16);
    this.tone(1046, 0.22, 'triangle', 0.5, 0.24);
  }
  berry() { this.tone(440, 0.1, 'sine', 0.45, 0, 180); this.tone(700, 0.12, 'sine', 0.4, 0.08); }
  hurt() { this.tone(180, 0.25, 'sawtooth', 0.4, 0, -80); this.tone(120, 0.3, 'square', 0.25, 0.03, -40); }
  step() { this.tone(90 + Math.random() * 30, 0.05, 'triangle', 0.08, 0, -30); }
  win() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((n, i) => this.tone(n, 0.22, 'triangle', 0.45, i * 0.13));
  }
  lose() {
    const notes = [392, 349, 311, 262];
    notes.forEach((n, i) => this.tone(n, 0.3, 'sawtooth', 0.3, i * 0.22));
  }
}
