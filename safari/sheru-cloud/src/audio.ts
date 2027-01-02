/** Every sound is synthesised: a kalimba-style loop, soft drums and short cartoon effects. */
const SCALE = [0, 2, 4, 7, 9];
const note = (step: number) => 261.63 * 2 ** ((SCALE[((step % 5) + 5) % 5] + Math.floor(step / 5) * 12) / 12);
// two gentle phrases, eighth notes; -9 is a rest
const TUNE = [0, -9, 2, 3, -9, 5, -9, 3, 4, -9, 2, -9, 3, -9, -9, -9, 0, -9, 2, 3, -9, 6, -9, 5, 4, -9, 3, 2, 0, -9, -9, -9];
const BASS = [-10, -7, -8, -10];

export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode;
  private music!: GainNode;
  private hiss!: AudioBuffer;
  private step = 0;
  private at = 0;
  playing = false;
  muted: boolean;

  constructor(muted: boolean) { this.muted = muted; }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor();
    this.out.connect(comp).connect(c.destination);
    this.music = c.createGain();
    this.music.gain.value = 0.32;
    this.music.connect(this.out);
    this.hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.at = c.currentTime + 0.1;
  }
  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }

  private tone(f: number, len: number, vol: number, { type = 'sine' as OscillatorType, when = 0, to = f, dest = this.out } = {}) {
    const c = this.ctx!, t = Math.max(c.currentTime, when || c.currentTime), o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + len + 0.03);
  }
  private noise(len: number, vol: number, f0: number, f1: number, { when = 0, dest = this.out, type = 'bandpass' as BiquadFilterType } = {}) {
    const c = this.ctx!, t = Math.max(c.currentTime, when || c.currentTime), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.hiss;
    s.loop = true;
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(dest);
    s.start(t);
    s.stop(t + len + 0.03);
  }
  private arp(steps: number[], gap: number, vol = 0.2) {
    const t = this.ctx!.currentTime;
    steps.forEach((s, i) => {
      this.tone(note(s), 0.5, vol, { when: t + i * gap, type: 'triangle' });
      this.tone(note(s + 5), 0.3, vol * 0.4, { when: t + i * gap });
    });
  }

  play(name: 'coin' | 'fruit' | 'gem' | 'jump' | 'land' | 'roar' | 'hurt' | 'talk' | 'splash' | 'chest' | 'ring' | 'win' | 'lose' | 'spray' | 'laugh' | 'tick', k = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'coin': this.tone(note(8 + Math.min(k, 9)), 0.22, 0.13, { type: 'triangle' }); this.tone(note(10 + Math.min(k, 9)), 0.3, 0.1, { when: t + 0.05 }); break;
      case 'fruit': this.noise(0.09, 0.25, 1600, 700); this.arp([3, 5, 7], 0.07, 0.13); break;
      case 'gem': this.arp([5, 7, 8, 10, 12, 15], 0.085, 0.2); break;
      case 'jump': this.tone(280, 0.2, 0.13, { to: 620 }); break;
      case 'land': this.noise(0.1, 0.18, 300, 120, { type: 'lowpass' }); break;
      case 'roar':
        // small lion, big ambitions
        this.tone(190, 0.85, 0.22, { type: 'sawtooth', to: 85 });
        this.tone(247, 0.75, 0.12, { type: 'square', to: 104 });
        this.noise(0.85, 0.5, 900, 240);
        break;
      case 'hurt': this.tone(520, 0.28, 0.2, { type: 'triangle', to: 190 }); break;
      case 'talk': for (let i = 0; i < 4; i++) this.tone(300 + k * 90 + Math.random() * 130, 0.09, 0.12, { when: t + i * 0.085, type: 'triangle' }); break;
      case 'splash': this.noise(0.35, 0.22, 1400, 420); break;
      case 'chest': this.noise(0.2, 0.15, 500, 900); this.arp([0, 4, 5, 9], 0.1, 0.18); break;
      case 'ring': this.tone(note(7 + k), 0.4, 0.2, { type: 'triangle' }); break;
      case 'spray': this.tone(330, 0.5, 0.13, { type: 'sawtooth', to: 760 }); this.noise(1.4, 0.3, 1800, 700, { when: t + 0.35 }); break;
      case 'laugh': for (let i = 0; i < 5; i++) this.tone(520 - i * 35, 0.1, 0.1, { when: t + i * 0.11, type: 'square', to: 700 - i * 35 }); break;
      case 'tick': this.tone(760, 0.05, 0.08, { type: 'triangle' }); break;
      case 'win': this.arp([0, 2, 4, 5, 7, 9, 10, 12, 14, 15], 0.12, 0.22); break;
      case 'lose': this.arp([5, 4, 2, 0, -3], 0.26, 0.17); break;
    }
  }

  /** Schedules music slightly ahead of time; call once per frame. */
  update(tension: number) {
    const c = this.ctx;
    if (!c || !this.playing || this.muted) return;
    if (this.at < c.currentTime) this.at = c.currentTime + 0.05;
    while (this.at < c.currentTime + 0.18) {
      const i = this.step % 32, when = this.at, bar = Math.floor(this.step / 8) % 4, dest = this.music;
      const n = TUNE[i];
      if (n !== -9) {
        this.tone(note(n + 5), 0.9, 0.28, { when, dest });
        this.tone(note(n + 5) * 3, 0.12, 0.06, { when, dest });
      }
      if (i % 4 === 0) this.tone(note(BASS[bar]), 0.7, 0.4, { when, dest, type: 'triangle' });
      if (i % 8 === 0 || i % 8 === 5) this.tone(120, 0.18, 0.5, { when, dest, to: 52 });
      if (i % 2) this.noise(0.05, 0.1, 6000, 4500, { when, dest });
      if (tension > 0.5) this.tone(i % 2 ? 98 : 82, 0.14, 0.55, { when, dest, type: 'triangle' });
      this.step++;
      this.at += 0.27 - tension * 0.06;
    }
  }
}
