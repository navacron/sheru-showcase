import * as THREE from 'three';
import { type Animal, Elephant, Flamingo, Giraffe, Hyena, Meerkat, Zebra } from './animals';
import type { Sound } from './audio';
import type { Fx } from './fx';
import { type Fruit, G, Gate, type Gem, Mound } from './items';
import type { Player } from './player';
import { BOUND, COLONY, type Collider, DEN, height, RACE, WATER } from './terrain';
import type { Ui } from './ui';
import { hash } from './util';

export interface Ctx {
  scene: THREE.Scene; player: Player; gems: Gem[]; fx: Fx; ui: Ui; sound: Sound; marulas: Fruit[];
  score(points: number, at?: THREE.Vector3): void;
  energy(amount: number): void;
  /** Sheru was bitten by something standing at x, z. */
  hurt(amount: number, x: number, z: number): void;
  cheer(secs: number): void;
}

const v = new THREE.Vector3();

/** Everyone Sheru can meet, with their quests and the trouble they cause. */
export class Friends {
  helped = new Set<string>();
  marulas = 0;
  asked = false;
  frozen = false;
  race: { count: number; you: number; zuri: number } | null = null;
  hyenas: Hyena[] = [];
  tembo: Elephant;
  twiga: Giraffe;
  zuri: Zebra;
  mound: Mound;
  /** Solid bodies Sheru bumps into. */
  bodies: Collider[] = [];
  private calf: Elephant;
  private herd: Zebra[] = [];
  private kats: Meerkat[] = [];
  private birds: Flamingo[] = [];
  private gates: Gate[] = [];
  private spray = 0;
  private c: Ctx;

  constructor(c: Ctx) {
    this.c = c;
    const s = c.scene;
    this.tembo = new Elephant(s);
    this.calf = new Elephant(s);
    this.calf.root.scale.setScalar(0.42);
    this.twiga = new Giraffe(s);
    this.zuri = new Zebra(s, true);
    for (let i = 0; i < 3; i++) this.herd.push(new Zebra(s));
    for (let i = 0; i < 3; i++) this.hyenas.push(new Hyena(s));
    [[-4.5, 54.5], [4.5, 54.5], [-5.5, 60.5], [5.5, 60.5], [0, 64]].forEach(([x, z]) =>
      this.kats.push(new Meerkat(s, x, z, height(x, z), Math.atan2(COLONY.x - x, COLONY.z + 2 - z))));
    for (let i = 0; i < 40 && this.birds.length < 7; i++) {
      const a = 1.9 + hash(i, 1) * 2.4, r = 8 + hash(i, 2) * 5, x = WATER.x + Math.cos(a) * r, z = WATER.z + Math.sin(a) * r, h = height(x, z);
      if (h < -0.15 && h > -0.9) this.birds.push(new Flamingo(s, x, z));
    }
    RACE.forEach(([x, z], i) => {
      const [px, pz] = i ? RACE[i - 1] : [31, 25];
      this.gates.push(new Gate(s, x, z, Math.atan2(x - px, z - pz)));
    });
    this.mound = new Mound(s);
    this.reset();
  }

  reset() {
    this.helped.clear();
    this.marulas = 0;
    this.asked = this.frozen = false;
    this.race = null;
    this.spray = 0;
    this.tembo.at(-13.5, 2.5, 1.1);
    this.tembo.raise = 0;
    this.calf.at(-12, -3, 0.7);
    this.twiga.at(25, -14.5, -0.5);
    this.twiga.bow = 0;
    this.zuri.at(31, 25, -1.8);
    this.herd.forEach((z, i) => z.at(38 + i * 3.4, 18 + (i % 2) * 4, i * 2.2));
    this.hyenas.forEach((h, i) => {
      h.at(DEN.x + Math.cos(i * 2.1) * 5, DEN.z + Math.sin(i * 2.1) * 5, i * 2);
      h.state = 'prowl';
      h.timer = h.dizzy = 0;
      h.goal.set(h.root.position.x, h.root.position.z);
    });
    this.mound?.reset();
    this.gates.forEach((g) => g.show(-1, 0));
  }

  private done(id: string, who: Animal | null, points = 300) {
    if (this.helped.has(id)) return;
    this.helped.add(id);
    if (who) who.joy = 1.4;
    this.c.score(points, who ? v.copy(who.root.position).setY(who.root.position.y + who.tall * 0.7) : undefined);
    this.c.cheer(1.5);
  }

  /** Closest friend within talking distance. */
  nearest(): 'tembo' | 'twiga' | 'zuri' | 'kats' | null {
    if (this.race) return null;
    const p = this.c.player.pos;
    if (this.tembo.dist(p) < 6) return 'tembo';
    if (this.twiga.dist(p) < 5) return 'twiga';
    if (this.zuri.dist(p) < 4.5) return 'zuri';
    if (this.mound.hits < 3 && Math.hypot(p.x - COLONY.x, p.z - COLONY.z - 2) < 8) return 'kats';
    return null;
  }

  talk() {
    const who = this.nearest(), { ui, sound, gems, player } = this.c;
    if (!who) return;
    sound.play('talk', { tembo: 0, twiga: 4, zuri: 3, kats: 8 }[who]);
    if (who === 'tembo') {
      if (this.helped.has('tembo')) {
        ui.say('Tembo', this.spray > 0 ? 'Hold still, little one!' : 'Back for another shower? Here it comes!');
        this.shower();
      } else if (this.marulas >= 3) {
        ui.say('Tembo', 'Marulas! My favourite. This gem was stuck in my trunk all morning. And here, cool off!');
        const p = this.tembo.root.position;
        gems[G.Tembo].release(this.tembo.tip(new THREE.Vector3()), p.x + 5, p.z + 4);
        this.done('tembo', this.tembo);
        this.shower();
      } else if (!this.asked) {
        this.asked = true;
        ui.say('Tembo', 'Hello, small lion! Bring me 3 purple marulas from the giant baobab in the south-west and I will give you a gem.', 8);
      } else ui.say('Tembo', `${this.marulas} of 3 marulas so far. The big baobab is south-west of here, past the meerkat path.`);
    } else if (who === 'twiga') {
      this.twiga.bow = 1;
      if (!this.helped.has('twiga')) {
        const p = this.twiga.root.position;
        gems[G.Twiga].release(v.set(p.x + 3, p.y + 6, p.z - 2).clone(), p.x - 3.5, p.z + 3.5);
        this.done('twiga', this.twiga);
        ui.say('Twiga', 'Something shiny was tangled in my lunch. It is yours! Come back any time and I will spot the next one from up here.', 8);
        return;
      }
      const left = gems.filter((g) => g.state === 'out').sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos));
      if (left[0]) {
        left[0].reveal = 30;
        ui.say('Twiga', 'I see one glittering! Follow the gem marker on your map.');
      } else if (!this.helped.has('zuri')) ui.say('Twiga', 'Zuri the zebra in the south-east keeps bragging about a gem. Try racing her.');
      else if (!this.helped.has('kats')) ui.say('Twiga', 'The meerkats down south are guarding a sparkly mound. Very suspicious.');
      else if (!this.helped.has('tembo')) ui.say('Twiga', 'Tembo is by the waterhole, and his trunk has been rattling. Go and ask him.');
      else ui.say('Twiga', 'You found them all! Pride Rock is straight north. Climb the stone steps on its right side.');
    } else if (who === 'zuri') {
      if (this.helped.has('zuri')) ui.say('Zuri', 'You are fast for someone without stripes!');
      else {
        ui.say('Zuri', 'Race me through six gates! Hold run and do not look back.', 3);
        this.frozen = true;
        this.race = { count: 3.2, you: 0, zuri: 0 };
        this.zuri.at(31, 25, 1);
        player.reset(28.5, 27, 1);
      }
    } else ui.say('The meerkats', 'Dig dig dig! Something shiny is down there, but we are too light. Jump on the mound three times!');
  }

  private shower() {
    this.spray = 2.4;
    this.tembo.raise = 1;
    this.c.sound.play('spray');
  }

  roar(at: THREE.Vector3) {
    let n = 0;
    for (const h of this.hyenas) {
      if (h.dist(at) > 14 || h.state === 'flee') continue;
      h.state = 'flee';
      h.timer = 6;
      h.dizzy = 1.2;
      n++;
      this.c.score(75, v.copy(h.root.position).setY(h.root.position.y + 2));
    }
    if (n) this.c.ui.toast(n > 1 ? `${n} hyenas ran for it!` : 'Shoo, hyena!');
    for (const k of this.kats) if (Math.hypot(k.root.position.x - at.x, k.root.position.z - at.z) < 14) k.joy = 1;
    for (const z of this.herd) if (z.dist(at) < 14) z.joy = 0.8;
  }

  /** A hard landing; true if it hit the meerkats' mound. */
  stomp(p: THREE.Vector3) {
    if (this.mound.hits >= 3 || Math.hypot(p.x - COLONY.x, p.z - COLONY.z - 2) > 2.1) return false;
    this.mound.hits++;
    this.c.fx.burst(p, ['#cf8a50', '#b8703f', '#ffd35c'], 26, { speed: 5, up: 5, size: 0.17 });
    this.c.fx.shake = 0.35;
    this.kats.forEach((k) => { k.joy = 0.9; });
    if (this.mound.hits === 3) {
      this.c.gems[G.Colony].release(p, COLONY.x, COLONY.z - 1.5);
      this.done('kats', null);
      this.c.ui.say('The meerkats', 'Shiny! Shiny! You dig it, you keep it!');
      this.kats.forEach((k) => { k.joy = 3; });
    } else this.c.ui.toast(this.mound.hits === 1 ? 'Two more!' : 'One more!', 1);
    return true;
  }

  get threat() { return this.hyenas.some((h) => h.state === 'chase') ? 1 : 0; }

  private runRace(dt: number, t: number) {
    const r = this.race!, { ui, player, sound, fx, gems } = this.c;
    if (r.count > 0) {
      const was = Math.ceil(r.count);
      r.count -= dt;
      const now = Math.ceil(r.count);
      if (now !== was) {
        ui.toast(now > 0 ? String(now) : 'Go!', 0.8);
        sound.play('ring', now > 0 ? 0 : 5);
      }
      this.frozen = r.count > 0;
      this.zuri.face(...RACE[0], dt);
      this.zuri.halt(dt);
    } else {
      const [x, z] = RACE[Math.min(r.you, 5)];
      if (Math.hypot(player.pos.x - x, player.pos.z - z) < 2.9) {
        fx.burst(v.set(x, player.pos.y + 1.5, z), ['#ffb22e', '#fff3d9', '#ff7f6b'], 22, { speed: 7 });
        sound.play('ring', r.you);
        r.you++;
      }
      if (r.zuri < 6 && this.zuri.walk(...RACE[r.zuri], 8.1, dt, 7) < 1.4) r.zuri++;
    }
    const part = (i: number, px: number, pz: number) => {
      if (i >= 6) return 1;
      const [ax, az] = i ? RACE[i - 1] : [31, 25], [bx, bz] = RACE[i];
      return (i + Math.max(0, 1 - Math.hypot(bx - px, bz - pz) / Math.hypot(bx - ax, bz - az))) / 6;
    };
    const zp = this.zuri.root.position;
    ui.race({ text: `Gate ${Math.min(r.you + 1, 6)} of 6`, you: part(r.you, player.pos.x, player.pos.z), zuri: part(r.zuri, zp.x, zp.z) });
    this.gates.forEach((g, i) => g.show(i - r.you, t));
    if (r.you < 6 && r.zuri < 6) return;
    this.race = null;
    this.gates.forEach((g) => g.show(-1, t));
    ui.race(null);
    if (r.you >= 6) {
      ui.say('Zuri', 'Galloping stripes, you beat me! A deal is a deal: the gem is yours.');
      gems[G.Zuri].release(v.copy(zp).setY(zp.y + 2).clone(), 26, 26);
      this.done('zuri', this.zuri);
      sound.play('chest');
    } else {
      ui.say('Zuri', 'Too slow! Come and talk to me by the start when you want a rematch.');
      sound.play('laugh');
    }
  }

  update(dt: number, t: number, live: boolean) {
    const { player, fx, sound, ui } = this.c, p = player.pos;
    if (this.race && live) this.runRace(dt, t);
    else if (Math.hypot(this.zuri.root.position.x - 31, this.zuri.root.position.z - 25) > 1.5) this.zuri.walk(31, 25, 4, dt);
    else {
      this.zuri.halt(dt);
      if (this.zuri.dist(p) < 10) this.zuri.face(p.x, p.z, dt);
    }

    if (this.tembo.dist(p) < 12) this.tembo.face(p.x, p.z, dt, 1.5);
    if (this.spray > 0) {
      this.spray -= dt;
      if (this.spray < 1.9) {
        this.tembo.tip(v);
        const at = v.clone(), to = p.clone().sub(at);
        for (let i = 0; i < 3; i++) fx.burst(at, ['#e9fbf5', '#8fdcd2', '#bdeee4'], 1, { speed: 1.2, up: 5, size: 0.16, life: 1.1, gravity: 9, drag: 0 });
        if (live && this.tembo.dist(p) < 9) {
          this.c.energy(48 * dt);
          if (Math.random() < 0.5) fx.splash(at.add(to).setY(p.y + 1), 2);
        }
      }
      if (this.spray <= 0) this.tembo.raise = 0;
    }
    const near = this.twiga.dist(p);
    if (near > 7) this.twiga.bow = 0;
    if (near < 9) this.twiga.face(p.x, p.z, dt, 1.5);
    const cx = -12 + Math.sin(t * 0.13) * 3, cz = -4 + Math.cos(t * 0.17) * 2.5;
    if (this.calf.walk(cx, cz, 0.7, dt, 1.2) < 0.6) this.calf.halt(dt);

    this.herd.forEach((z, i) => {
      const far = z.dist(p) > 5 || !live;
      z.graze = far && Math.sin(t * 0.4 + i * 2) > -0.4 ? 1 : 0;
      if (!far) z.walk(z.root.position.x * 2 - p.x, z.root.position.z * 2 - p.z, 5, dt, 4);
      else if (Math.hypot(z.root.position.x - 41, z.root.position.z - 20) > 9) z.walk(41, 20, 2, dt, 2);
      else z.halt(dt);
    });

    for (const h of this.hyenas) this.prowl(h, dt, live, sound, ui);
    // keep the pack from stacking up
    this.hyenas.forEach((a, i) => this.hyenas.forEach((b, j) => {
      if (i >= j) return;
      const dx = a.root.position.x - b.root.position.x, dz = a.root.position.z - b.root.position.z, d = Math.hypot(dx, dz) || 1;
      if (d < 1.8) {
        const k = ((1.8 - d) / d) * 0.5;
        a.root.position.x += dx * k; a.root.position.z += dz * k;
        b.root.position.x -= dx * k; b.root.position.z -= dz * k;
      }
    }));

    const all: Animal[] = [this.tembo, this.calf, this.twiga, this.zuri, ...this.herd, ...this.hyenas];
    for (const a of all) a.update(dt);
    this.bodies = [this.tembo, this.twiga, this.zuri, ...this.herd].filter((a) => !(this.race && a === this.zuri)).map((a) => ({
      x: a.root.position.x, z: a.root.position.z, r: a.radius, top: 99, bottom: -9,
    }));
    this.kats.forEach((k) => k.update(dt, p, player.speed));
    this.birds.forEach((b) => b.update(dt, p));
    this.mound.update(dt, t);
  }

  private prowl(h: Hyena, dt: number, live: boolean, sound: Sound, ui: Ui) {
    const p = this.c.player.pos, q = h.root.position, d = h.dist(p);
    const home = Math.hypot(p.x - DEN.x, p.z - DEN.z);
    h.timer -= dt;
    if (h.state === 'flee') {
      if (h.dizzy > 0.7) h.halt(dt);
      else h.walk(q.x * 2 - p.x, q.z * 2 - p.z, 9.5, dt, 8);
      const r = Math.hypot(q.x, q.z);
      if (r > BOUND) { q.x *= BOUND / r; q.z *= BOUND / r; }
      if (h.timer <= 0) h.state = 'prowl';
    } else if (h.state === 'gloat') {
      h.halt(dt);
      h.face(p.x, p.z, dt);
      if (h.timer <= 0) h.state = 'prowl';
    } else if (live && d < (h.state === 'chase' ? 19 : 12) && home < 27) {
      if (h.state !== 'chase') {
        h.state = 'chase';
        sound.play('laugh');
        ui.toast('Hyenas! Roar to scare them off', 2);
      }
      // slower than a running cub, faster than a walking one
      h.walk(p.x, p.z, 7.7, dt, 5);
      if (d < 1.5 && Math.abs(p.y - q.y) < 1.2) {
        this.c.hurt(12, q.x, q.z);
        h.state = 'gloat';
        h.timer = 1.8;
        sound.play('laugh');
      }
    } else {
      h.state = 'prowl';
      if (Math.hypot(q.x - h.goal.x, q.z - h.goal.y) < 1 || h.timer < -9) {
        const a = Math.random() * 6.3, r = 3 + Math.random() * 6;
        h.goal.set(DEN.x + Math.cos(a) * r, DEN.z + 2 + Math.sin(a) * r);
        h.timer = 0;
      }
      h.walk(h.goal.x, h.goal.y, 1.9, dt, 3);
    }
  }
}
