import * as THREE from 'three';
import { clamp, cone, damp, group, lerp, mesh, part, sphere, tube } from './util';

const FUR = '#f79a2c', LIGHT = '#ffb850', CREAM = '#fff0cf', DARK = '#8a4524', MANE = '#b9562a', INK = '#2c1720';
const TEAL = '#12a596', TEAL_D = '#0b7f78';

export type Mood = 'calm' | 'happy' | 'roar' | 'tired' | 'hurt';

/** Sheru: an oversized head, a scruffy starter mane and a teal explorer's scarf. */
export class Sheru {
  root = new THREE.Group();
  mood: Mood = 'calm';
  /** 0 standing … 1 sitting. */
  sitting = 0;
  /** 0 awake … 1 curled up asleep. */
  sleeping = 0;
  private rig: THREE.Group;
  private body: THREE.Group;
  private head: THREE.Group;
  private legs: THREE.Group[] = [];
  private paws: THREE.Group[] = [];
  private tail: THREE.Group[] = [];
  private ears: THREE.Group[] = [];
  private eyes: THREE.Group[] = [];
  private smiles: THREE.Mesh[] = [];
  private brows: THREE.Mesh[] = [];
  private mouth: THREE.Group;
  private scarf: THREE.Group;
  private phase = 0;
  private clock = 0;
  private sit = 0;
  private sleep = 0;
  private open = 0;
  private air = 0;
  private squash = 0;
  private squashV = 0;
  private lean = 0;

  constructor() {
    this.rig = group(this.root);
    this.body = group(this.rig, 0, 0.66, 0);
    this.body.add(mesh([
      part(sphere(0.4, 20, 14), (c) => (c.y < -0.2 ? CREAM : FUR), { s: [0.92, 0.92, 1.38] }),
      part(sphere(0.3), CREAM, { p: [0, -0.02, 0.36], s: [0.9, 1, 0.8] }),
      part(sphere(0.33), FUR, { p: [0, 0.02, -0.3] }),
    ]));

    this.scarf = group(this.body, 0, 0.08, 0.42);
    this.scarf.add(mesh([
      part(new THREE.TorusGeometry(0.33, 0.125, 9, 22), (_, i) => (Math.floor(i / 2) % 22 % 4 === 0 ? TEAL_D : TEAL), { r: [Math.PI / 2 - 0.4, 0, 0] }),
      part(cone(0.27, 0.4, 4), TEAL, { p: [0, -0.25, 0.3], r: [Math.PI + 0.12, 0, 0], s: [1, 1, 0.28] }),
      // knot tails trail behind so the scarf also reads from the chase camera
      part(cone(0.13, 0.55, 5), TEAL, { p: [-0.13, 0.22, -0.5], r: [-1.9, 0, 0.35], s: [1, 1, 0.4] }),
      part(cone(0.13, 0.5, 5), TEAL_D, { p: [0.14, 0.2, -0.48], r: [-1.8, 0, -0.4], s: [1, 1, 0.4] }),
      part(sphere(0.085, 10, 8), '#ffd35c', { p: [0, -0.15, 0.4] }),
    ]));

    // ---- head
    this.head = group(this.body, 0, 0.5, 0.52);
    const mane: THREE.BufferGeometry[] = [];
    // soft overlapping locks: a fluffy ruff with a cowlick on top
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + Math.PI / 2;
      mane.push(part(sphere(0.13, 9, 7), i % 2 ? MANE : DARK, {
        p: [Math.cos(a) * 0.45, Math.sin(a) * 0.42, -0.13], r: [-0.35, 0, a - Math.PI / 2], s: [0.85, 1.3, 0.75],
      }));
    }
    for (let i = 0; i < 5; i++) {
      const a = 0.35 + i * 0.42;
      mane.push(part(sphere(0.1, 9, 7), i % 2 ? MANE : DARK, { p: [0, Math.cos(a) * 0.47, -Math.sin(a) * 0.47], r: [-a - 0.5, 0, 0], s: [0.8, 1.5, 0.8] }));
    }
    for (let i = 0; i < 3; i++) {
      mane.push(part(sphere(0.12, 9, 7), i === 1 ? DARK : MANE, { p: [(i - 1) * 0.12, 0.49 - Math.abs(i - 1) * 0.04, 0.12], r: [0.7, 0, (1 - i) * 0.55], s: [0.65, 1.55, 0.65] }));
    }
    this.head.add(mesh([
      part(sphere(0.5, 26, 20), FUR, { s: [1.04, 0.94, 0.94] }),
      part(sphere(0.2), CREAM, { p: [-0.11, -0.17, 0.4], s: [1, 0.78, 0.85] }),
      part(sphere(0.2), CREAM, { p: [0.11, -0.17, 0.4], s: [1, 0.78, 0.85] }),
      part(sphere(0.2), CREAM, { p: [0, -0.24, 0.35], s: [1.15, 0.8, 0.9] }),
      part(sphere(0.12), LIGHT, { p: [0, 0.03, 0.42], s: [0.8, 1.3, 0.7] }),
      ...[-1, 1].map((s) => part(new THREE.TorusGeometry(0.062, 0.013, 5, 9, Math.PI), INK, { p: [s * 0.062, -0.165, 0.568], r: [0.15, s * 0.2, Math.PI] })),
      part(sphere(0.085, 10, 8), '#6b2f33', { p: [0, -0.06, 0.575], s: [1.25, 0.8, 0.8] }),
      part(sphere(0.1), '#ff9a6b', { p: [-0.35, -0.13, 0.32], s: [1, 0.65, 0.4], r: [0, -0.7, 0] }),
      part(sphere(0.1), '#ff9a6b', { p: [0.35, -0.13, 0.32], s: [1, 0.65, 0.4], r: [0, 0.7, 0] }),
      ...[-1, 1].flatMap((s) => [0, 1, 2].map((i) => part(sphere(0.014, 5, 4), DARK, { p: [s * (0.17 + (i % 2) * 0.05), -0.13 - i * 0.045, 0.555 - (i % 2) * 0.02] }))),
      ...mane,
    ]));
    this.mouth = group(this.head, 0, -0.26, 0.46);
    this.mouth.add(mesh([
      part(sphere(0.13, 12, 8), '#64202c', { s: [1, 0.9, 0.62] }),
      part(sphere(0.08, 10, 6), '#ff7d86', { p: [0, -0.055, 0.045], s: [1, 0.5, 0.65] }),
      part(cone(0.022, 0.06, 5), '#ffffff', { p: [-0.06, 0.07, 0.075], r: [Math.PI, 0, 0] }),
      part(cone(0.022, 0.06, 5), '#ffffff', { p: [0.06, 0.07, 0.075], r: [Math.PI, 0, 0] }),
    ]));
    for (const s of [-1, 1]) {
      const ear = group(this.head, s * 0.36, 0.36, -0.02);
      ear.rotation.z = -s * 0.5;
      ear.add(mesh([
        part(sphere(0.19), FUR, { p: [0, 0.08, 0], s: [1, 1, 0.5] }),
        part(sphere(0.125), '#ffb49a', { p: [0, 0.08, 0.055], s: [1, 1, 0.5] }),
        part(sphere(0.1), DARK, { p: [0, 0.2, -0.045], s: [1.1, 0.7, 0.5] }),
      ]));
      this.ears.push(ear);
      const eye = group(this.head, s * 0.2, 0.06, 0.4);
      eye.rotation.y = s * 0.32;
      eye.add(mesh([
        part(sphere(0.125, 14, 12), '#ffffff', { s: [0.86, 1.1, 0.5] }),
        part(sphere(0.1, 14, 12), '#c26a1c', { p: [-s * 0.012, 0, 0.03], s: [0.88, 1.08, 0.5] }),
        part(sphere(0.078, 14, 12), INK, { p: [-s * 0.012, 0, 0.05], s: [0.9, 1.1, 0.5] }),
        part(sphere(0.032, 8, 6), '#ffffff', { p: [0.025, 0.045, 0.085] }),
        part(sphere(0.016, 6, 5), '#ffffff', { p: [-0.03, -0.035, 0.085] }),
      ]));
      this.eyes.push(eye);
      const smile = mesh([part(new THREE.TorusGeometry(0.085, 0.02, 6, 12, Math.PI), INK)]);
      smile.position.set(s * 0.2, 0.02, 0.455);
      smile.rotation.y = s * 0.32;
      smile.visible = false;
      this.head.add(smile);
      this.smiles.push(smile);
      const brow = mesh([part(sphere(0.06, 8, 6), DARK, { s: [1.3, 0.38, 0.4] })]);
      brow.position.set(s * 0.19, 0.25, 0.415);
      this.head.add(brow);
      this.brows.push(brow);
    }

    // ---- legs: 0 FL, 1 FR, 2 BL, 3 BR
    for (const z of [0.34, -0.34]) for (const s of [-1, 1]) {
      const leg = group(this.rig, s * 0.21, 0.58, z);
      leg.add(mesh([part(tube(0.135, 0.105, 0.36, 10), FUR, { p: [0, -0.16, 0] }), part(sphere(0.15), FUR)]));
      const paw = group(leg, 0, -0.32, 0);
      paw.add(mesh([
        part(tube(0.105, 0.115, 0.2, 10), LIGHT, { p: [0, -0.06, 0] }),
        part(sphere(0.145), CREAM, { p: [0, -0.18, 0.05], s: [1, 0.62, 1.2] }),
        part(sphere(0.02, 5, 4), DARK, { p: [-0.045, -0.17, 0.215] }),
        part(sphere(0.02, 5, 4), DARK, { p: [0.045, -0.17, 0.215] }),
      ]));
      this.legs.push(leg);
      this.paws.push(paw);
    }

    let parent: THREE.Object3D = group(this.body, 0, 0.12, -0.52);
    for (let i = 0; i < 5; i++) {
      const seg = group(parent, 0, 0, i ? -0.17 : 0);
      seg.add(mesh(i < 4
        ? [part(tube(0.045, 0.055, 0.2, 7), FUR, { p: [0, 0, -0.08], r: [Math.PI / 2, 0, 0] })]
        : [part(sphere(0.12, 8, 7), DARK, { p: [0, 0, -0.08], s: [1, 1, 1.4] }), part(cone(0.09, 0.2, 6), MANE, { p: [0, 0, -0.27], r: [-Math.PI / 2, 0, 0] })]));
      this.tail.push(seg);
      parent = seg;
    }
  }

  land(force: number) { this.squashV -= clamp(force * 0.35, 1, 5); }
  hop() { this.squashV += 3; }

  /** World position just above the head, for held treasures and prompts. */
  crown(out: THREE.Vector3) { return this.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.75, 0)); }

  update(dt: number, m: { speed: number; grounded: boolean; vy: number; turn: number; swim: boolean }) {
    this.clock += dt;
    const t = this.clock, run = clamp((m.speed - 6.8) / 3), go = clamp(m.speed / 5);
    this.phase += dt * (m.speed * lerp(1.75, 1.35, run) + (m.swim ? 4 : 0));
    this.sit += (this.sitting - this.sit) * damp(7, dt);
    this.sleep += (this.sleeping - this.sleep) * damp(3, dt);
    this.air += ((m.grounded ? 0 : 1) - this.air) * damp(14, dt);
    this.lean += (clamp(m.turn, -1, 1) - this.lean) * damp(8, dt);
    this.squashV += (-this.squash * 220 - this.squashV * 15) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.35, 0.3);

    const p = this.phase, sit = this.sit, sl = this.sleep, a = this.air, breath = Math.sin(t * (sl > 0.5 ? 1.6 : 2.6));
    const shape = this.squash + breath * 0.012 * (1 - go);
    this.rig.scale.set(1 - shape * 0.5, 1 + shape, 1 - shape * 0.5);
    this.rig.rotation.z = -this.lean * 0.16 * go;

    const bob = Math.abs(Math.sin(p)) * 0.075 * go * (1 - a);
    this.body.position.y = 0.66 + bob - sit * 0.1 - sl * 0.36;
    this.body.rotation.x = Math.sin(p * (run > 0.5 ? 1 : 2)) * (0.03 + run * 0.13) * go * (1 - a) - sit * 0.62 - a * clamp(m.vy * 0.045, -0.35, 0.35);
    this.body.rotation.y = Math.sin(p) * 0.05 * go;

    this.legs.forEach((leg, i) => {
      const front = i < 2, right = i % 2;
      const walk = Math.sin(p + (front === !!right ? Math.PI : 0)) * 0.72;
      const gallop = Math.sin(p + (front ? 0 : 2.3) + right * 0.5) * 1.05;
      let rot = lerp(walk, gallop, run) * go;
      let bend = Math.max(0, Math.cos(p + (front === !!right ? Math.PI : 0))) * -0.5 * go;
      rot = lerp(rot, front ? -0.95 : 0.95, a);
      bend = lerp(bend, front ? 0.3 : -0.35, a);
      const sitRot = front ? -0.06 : -1.2;
      leg.rotation.x = lerp(lerp(rot, sitRot, sit), front ? -1.45 : 1.45, sl);
      leg.rotation.z = (front ? 0 : (right ? 1 : -1) * sit * 0.35) + (right ? 1 : -1) * sl * 0.25;
      leg.position.y = 0.58 - (front ? -0.08 : 0.34) * sit - sl * 0.4 + bob * 0.5;
      leg.position.z = (front ? 0.34 : -0.34) + (front ? -0.02 : 0.04) * sit;
      leg.scale.y = front ? 1 + sit * 0.16 : 1;
      this.paws[i].rotation.x = lerp(bend, front ? 0 : 1.1, sit) * (1 - sl);
    });

    const roar = this.mood === 'roar', tired = this.mood === 'tired';
    const look = (1 - go) * (1 - sl);
    this.head.position.y = 0.55 + sit * 0.13 - sl * 0.22;
    this.head.position.z = 0.54 - sit * 0.02 + sl * 0.1;
    this.head.rotation.x = -this.body.rotation.x * 0.85 + Math.sin(p * 2 + 1) * 0.04 * go + (roar ? -0.42 : 0) + (tired ? 0.22 : 0) + sl * 0.3 + (this.mood === 'happy' ? -0.14 : 0);
    this.head.rotation.y = -this.lean * -0.3 + Math.sin(t * 0.7) * Math.sin(t * 0.37) * 0.45 * look;
    this.head.rotation.z = Math.sin(t * 0.9) * 0.05 + (this.mood === 'happy' ? Math.sin(t * 9) * 0.09 : 0) + sl * 0.25;

    const openTo = roar ? 1.75 : this.mood === 'happy' ? 0.85 : this.mood === 'hurt' ? 0.7 : go > 0.7 && run > 0.5 ? 0.6 : tired ? 0.45 : 0;
    this.open += (openTo - this.open) * damp(16, dt);
    this.mouth.visible = this.open > 0.05;
    this.mouth.scale.set(0.8 + this.open * 0.35, 0.2 + this.open * 0.95, 1);

    const blink = t % 3.7 < 0.13 || (t % 3.7 > 0.24 && t % 3.7 < 0.33 && t % 7.4 < 3.7);
    const closed = this.mood === 'happy' || this.mood === 'hurt' || sl > 0.5;
    this.eyes.forEach((e) => { e.visible = !closed; e.scale.y = blink ? 0.08 : tired ? 0.5 : roar ? 0.75 : 1; });
    this.smiles.forEach((s) => { s.visible = closed; s.rotation.z = sl > 0.5 ? Math.PI : 0; s.position.y = sl > 0.5 ? 0.1 : 0.02; });
    this.brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      b.rotation.z = roar ? s * 0.5 : tired ? -s * 0.4 : -s * 0.1;
      b.position.y = 0.25 + (this.mood === 'happy' ? 0.05 : roar ? -0.03 : 0);
    });
    this.ears.forEach((e, i) => {
      const s = i ? 1 : -1;
      const twitch = Math.max(0, Math.sin(t * 1.3 + i * 2) - 0.94) * 5 * Math.sin(t * 40);
      e.rotation.x = -run * go * 0.5 - (roar ? 0.4 : 0) - clamp(m.vy * 0.03, -0.3, 0.3) * a;
      e.rotation.z = -s * (0.5 + (tired || sl > 0.5 ? 0.5 : 0)) + twitch * 0.2;
    });
    this.tail.forEach((seg, i) => {
      const wag = this.mood === 'happy' ? 11 : 2.2;
      seg.rotation.y = Math.sin(t * wag - i * 0.6) * (0.16 + go * 0.06) - this.lean * 0.12;
      seg.rotation.x = (i === 0 ? 0.35 : 0.26) - run * go * 0.22 + sit * 0.05 + Math.sin(p * 2 - i) * 0.05 * go - sl * 0.25;
    });
    this.scarf.rotation.x = Math.sin(p * 2) * 0.06 * go;
  }
}
