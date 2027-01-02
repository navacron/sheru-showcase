import * as THREE from 'three';
import { height } from './terrain';
import { angleDelta, clamp, cone, damp, group, hash, mesh, part, sphere, TAU, tube } from './util';

const INK = '#2c1720';
type Geo = THREE.BufferGeometry;

/** Big friendly storybook eyes for a head facing +z. */
const eyes = (x: number, y: number, z: number, r: number, yaw: number): Geo[] => [-1, 1].flatMap((s) => {
  const dx = Math.sin(s * yaw), dz = Math.cos(yaw);
  return [
    part(sphere(r, 10, 8), '#ffffff', { p: [s * x, y, z], s: [0.9, 1.1, 0.9] }),
    part(sphere(r * 0.72, 10, 8), INK, { p: [s * x + dx * r * 0.42, y, z + dz * r * 0.42], s: [0.9, 1.1, 0.9] }),
    part(sphere(r * 0.24, 6, 5), '#ffffff', { p: [s * x + dx * r * 0.95 + 0.1 * r, y + r * 0.38, z + dz * r * 0.95] }),
  ];
});

/** Shared four-legged actor: gait, heading and ground following. */
export class Animal {
  root = new THREE.Group();
  rig: THREE.Group;
  body: THREE.Group;
  head!: THREE.Group;
  legs: THREE.Group[] = [];
  heading = 0;
  speed = 0;
  radius = 1;
  /** Head height, for speech bubbles. */
  tall = 2;
  /** Set above zero for a little happy bounce. */
  joy = 0;
  protected phase = Math.random() * 9;
  protected clock = Math.random() * 9;
  private stride: number;

  constructor(scene: THREE.Object3D, stride: number) {
    this.stride = stride;
    this.rig = group(this.root);
    this.body = group(this.rig);
    scene.add(this.root);
  }
  protected addLegs(x: number, y: number, z: number, make: (front: boolean) => Geo[]) {
    for (const f of [1, -1]) for (const s of [-1, 1]) {
      const l = group(this.rig, s * x, y, f * z);
      l.add(mesh(make(f > 0)));
      this.legs.push(l);
    }
  }
  at(x: number, z: number, heading: number) {
    this.root.position.set(x, height(x, z), z);
    this.heading = this.root.rotation.y = heading;
    this.speed = 0;
    return this;
  }
  face(x: number, z: number, dt: number, rate = 4) {
    const to = Math.atan2(x - this.root.position.x, z - this.root.position.z);
    this.heading += angleDelta(this.heading, to) * damp(rate, dt);
  }
  /** Turn toward a point and walk; returns the remaining distance. */
  walk(x: number, z: number, speed: number, dt: number, turn = 5) {
    this.face(x, z, dt, turn);
    this.speed += (speed - this.speed) * damp(5, dt);
    const p = this.root.position;
    p.x += Math.sin(this.heading) * this.speed * dt;
    p.z += Math.cos(this.heading) * this.speed * dt;
    return Math.hypot(x - p.x, z - p.z);
  }
  halt(dt: number) { this.speed *= 1 - damp(8, dt); }
  dist(p: THREE.Vector3) { return Math.hypot(p.x - this.root.position.x, p.z - this.root.position.z); }

  update(dt: number) {
    this.clock += dt;
    this.joy = Math.max(0, this.joy - dt);
    const p = this.root.position, go = clamp(this.speed / 3), run = clamp((this.speed - 4) / 4);
    this.phase += dt * this.speed * this.stride;
    p.y += (height(p.x, p.z) - p.y) * damp(16, dt);
    this.root.rotation.y = this.heading;
    this.legs.forEach((l, i) => {
      const o = run > 0.5 ? (i < 2 ? 0 : 2.4) + (i % 2) * 0.5 : i === 0 || i === 3 ? 0 : Math.PI;
      l.rotation.x = Math.sin(this.phase + o) * (0.4 + run * 0.35) * go;
    });
    this.rig.position.y = Math.abs(Math.sin(this.phase)) * 0.06 * go + (this.joy > 0 ? Math.abs(Math.sin(this.joy * 9)) * 0.3 : 0);
    this.rig.rotation.x = Math.sin(this.phase) * 0.07 * run;
    this.body.scale.y = 1 + Math.sin(this.clock * 2) * 0.008;
  }
}

export class Elephant extends Animal {
  trunk: THREE.Group[] = [];
  ears: THREE.Group[] = [];
  /** 0 relaxed … 1 raised to spray. */
  raise = 0;
  private lift = 0;
  constructor(scene: THREE.Object3D) {
    super(scene, 0.9);
    this.radius = 1.9; this.tall = 5;
    const S = '#9a92ab', D = '#857d99', P = '#e8a9a8', IV = '#fff4dc';
    this.body.add(mesh([
      part(sphere(1.45, 22, 16), (c) => (c.y < -0.95 ? D : S), { p: [0, 2.45, -0.1], s: [0.98, 0.95, 1.28] }),
      part(tube(0.05, 0.09, 1.3, 6), D, { p: [0, 2.3, -1.95], r: [0.16, 0, 0] }),
      part(cone(0.13, 0.4, 6), INK, { p: [0, 1.6, -2.06] }),
      // a festive blanket so the friend stands out from the landscape
      part(sphere(1.5, 22, 16), (c) => (Math.abs(c.z) > 0.52 ? '#ffd35c' : c.y < 0.2 ? '#ffd35c' : '#d8433f'), { p: [0, 2.53, -0.1], s: [0.98, 0.95, 0.62] }),
    ]));
    this.addLegs(0.75, 1.7, 0.95, () => [
      part(tube(0.45, 0.42, 1.6, 12), S, { p: [0, -0.8, 0] }),
      ...[-1, 0, 1].map((i) => part(sphere(0.12, 6, 5), IV, { p: [i * 0.2, -1.58, 0.36 - Math.abs(i) * 0.05] })),
    ]);
    this.head = group(this.body, 0, 3.15, 1.65);
    this.head.add(mesh([
      part(sphere(0.98, 20, 15), S, { s: [0.95, 1.02, 0.92] }),
      part(sphere(0.55), S, { p: [0, -0.3, 0.6] }),
      ...eyes(0.5, 0.14, 0.68, 0.17, 0.5),
      part(sphere(0.16), P, { p: [-0.68, -0.22, 0.56], s: [1, 0.7, 0.5] }),
      part(sphere(0.16), P, { p: [0.68, -0.22, 0.56], s: [1, 0.7, 0.5] }),
      ...[-1, 1].flatMap((s) => [
        part(tube(0.11, 0.13, 0.5, 8), IV, { p: [s * 0.42, -0.72, 0.85], r: [-0.75, 0, 0] }),
        part(cone(0.11, 0.5, 8), IV, { p: [s * 0.42, -0.78, 1.24], r: [1.9, 0, 0] }),
      ]),
      part(cone(0.05, 0.35, 4), INK, { p: [0, 1.08, 0], r: [0.2, 0, 0.1] }),
      part(cone(0.05, 0.3, 4), INK, { p: [0.12, 1.04, 0], r: [0.1, 0, -0.4] }),
    ]));
    for (const s of [-1, 1]) {
      const e = group(this.head, s * 0.75, 0.25, -0.1);
      e.add(mesh([
        part(sphere(0.95, 16, 12), D, { p: [s * 0.62, -0.15, 0], s: [0.85, 1.05, 0.13] }),
        part(sphere(0.75, 16, 12), P, { p: [s * 0.62, -0.17, 0.07], s: [0.8, 1.02, 0.12] }),
      ]));
      this.ears.push(e);
    }
    let parent: THREE.Object3D = group(this.head, 0, -0.35, 1.02);
    for (let i = 0; i < 7; i++) {
      const seg = group(parent, 0, i ? -0.32 : 0, 0), r = 0.31 - i * 0.026;
      seg.add(mesh([part(tube(r, r - 0.02, 0.36, 10), i % 2 ? D : S, { p: [0, -0.16, 0] }), part(sphere(r, 10, 8), S)]));
      this.trunk.push(seg);
      parent = seg;
    }
  }
  tip(out: THREE.Vector3) { return this.trunk[6].localToWorld(out.set(0, -0.4, 0)); }
  override update(dt: number) {
    super.update(dt);
    const t = this.clock;
    this.lift += (this.raise - this.lift) * damp(4, dt);
    this.trunk.forEach((s, i) => {
      s.rotation.x = (i < 3 ? -0.14 : 0.16) * (1 - this.lift) - this.lift * (i < 5 ? 0.42 : 0.1) + Math.sin(t * 1.3 - i * 0.5) * 0.06;
      s.rotation.z = Math.sin(t * 0.8 - i * 0.4) * 0.07;
    });
    this.ears.forEach((e, i) => { e.rotation.y = (i ? 1 : -1) * (0.35 + Math.sin(t * 2.1) * 0.22 + Math.max(0, Math.sin(t * 0.6)) * 0.2); });
    this.head.rotation.x = Math.sin(t * 0.8) * 0.04 - this.lift * 0.2;
  }
}

export class Giraffe extends Animal {
  private neck: THREE.Group;
  /** 0 upright … 1 leaning down to chat. */
  bow = 0;
  private bend = 0;
  constructor(scene: THREE.Object3D) {
    super(scene, 1);
    this.radius = 1.2; this.tall = 6.6;
    const Y = '#ffd27a', B = '#c06a30', W = '#fff0cf';
    // quads share a patch colour, which reads as a tile-like giraffe coat
    const coat = (k: number, amt = 0.42) => (_: THREE.Vector3, i: number) => (hash(Math.floor(i / 2), k) > amt ? B : Y);
    this.body.add(mesh([
      part(sphere(0.8, 14, 10), (c, i) => (c.y < -0.45 ? W : coat(1)(c, i)), { p: [0, 3.05, -0.05], s: [0.88, 0.95, 1.4] }),
      part(tube(0.03, 0.05, 1, 5), Y, { p: [0, 2.8, -1.2], r: [0.2, 0, 0] }),
      part(sphere(0.12), INK, { p: [0, 2.3, -1.3], s: [1, 1.7, 1] }),
    ]));
    this.addLegs(0.4, 2.6, 0.72, () => [
      part(tube(0.2, 0.12, 2.4, 9, 6), (c, i) => (c.y < -0.35 ? W : coat(4)(c, i)), { p: [0, -1.2, 0] }),
      part(tube(0.14, 0.17, 0.25, 8), '#6d3b28', { p: [0, -2.45, 0.02] }),
    ]);
    this.neck = group(this.body, 0, 3.45, 0.75);
    this.neck.add(mesh([
      part(tube(0.24, 0.42, 2.7, 10, 8), coat(7), { p: [0, 1.2, 0] }),
      part(tube(0.05, 0.08, 2.6, 4), '#8a4524', { p: [0, 1.3, -0.33], r: [0.06, 0, 0], s: [1, 1, 2.4] }),
      part(new THREE.TorusGeometry(0.36, 0.09, 7, 16), (_, i) => (i % 3 ? '#12a596' : '#ff7f6b'), { p: [0, 0.75, 0], r: [Math.PI / 2, 0, 0] }),
    ]));
    this.head = group(this.neck, 0, 2.6, 0);
    this.head.add(mesh([
      part(sphere(0.4), Y, { s: [0.95, 0.95, 1.05] }),
      part(sphere(0.3), W, { p: [0, -0.14, 0.46], s: [0.95, 0.75, 1.15] }),
      part(sphere(0.045, 6, 5), B, { p: [-0.1, -0.05, 0.77] }), part(sphere(0.045, 6, 5), B, { p: [0.1, -0.05, 0.77] }),
      ...eyes(0.3, 0.1, 0.22, 0.13, 0.75),
      ...[-1, 1].flatMap((s) => [
        part(tube(0.045, 0.06, 0.36, 6), Y, { p: [s * 0.15, 0.5, -0.06], r: [0, 0, -s * 0.15] }),
        part(sphere(0.09, 8, 6), '#8a4524', { p: [s * 0.18, 0.7, -0.06] }),
        part(sphere(0.18, 10, 7), Y, { p: [s * 0.5, 0.18, -0.1], s: [1.35, 0.5, 0.4], r: [0, 0, s * 0.25] }),
        part(sphere(0.08, 6, 5), '#ff9a6b', { p: [s * 0.27, -0.12, 0.32], s: [0.6, 0.7, 0.9] }),
      ]),
    ]));
  }
  override update(dt: number) {
    super.update(dt);
    const t = this.clock;
    this.bend += (this.bow - this.bend) * damp(2.5, dt);
    this.neck.rotation.x = 0.16 + Math.sin(t * 0.7) * 0.05 + this.bend * 1.1;
    this.neck.rotation.z = Math.sin(t * 0.5) * 0.05;
    this.head.rotation.x = Math.sin(t * 0.9) * 0.08 - this.bend * 0.75;
    this.head.rotation.y = Math.sin(t * 0.45) * 0.4 * (1 - this.bend);
  }
}

export class Zebra extends Animal {
  graze = 0;
  private nod = 0;
  constructor(scene: THREE.Object3D, racer = false) {
    super(scene, 1.15);
    this.radius = 0.8; this.tall = 2.9;
    const W = '#fff7ea', K = '#33242e';
    const bands = (size: number) => (c: THREE.Vector3) => (Math.abs(Math.floor(c.y / size)) % 2 ? K : W);
    this.body.add(mesh([
      // poles lie along the spine, so rings of latitude become stripes
      part(sphere(0.56, 16, 17), bands(0.09), { p: [0, 1.45, 0], r: [Math.PI / 2, 0, 0], s: [0.9, 1.5, 0.95] }),
      part(tube(0.03, 0.045, 0.6, 5), W, { p: [0, 1.4, -0.95], r: [0.3, 0, 0] }),
      part(sphere(0.1), K, { p: [0, 1.08, -1.05], s: [1, 1.7, 1] }),
    ]));
    this.addLegs(0.28, 1.15, 0.5, () => [
      part(tube(0.15, 0.09, 1, 9, 8), bands(0.125), { p: [0, -0.5, 0] }),
      part(tube(0.1, 0.13, 0.18, 8), K, { p: [0, -1.07, 0.02] }),
    ]);
    const neck = group(this.body, 0, 1.7, 0.62);
    neck.add(mesh([
      part(tube(0.2, 0.33, 0.95, 10, 7), bands(0.135), { p: [0, 0.32, 0.12], r: [0.45, 0, 0] }),
      ...[0, 1, 2, 3, 4, 5].map((i) => part(cone(0.1, 0.32, 4), i % 2 ? W : K, { p: [0, 0.12 + i * 0.17, -0.16 + i * 0.075], r: [-0.5, 0, 0], s: [0.6, 1, 1] })),
      ...(racer ? [part(new THREE.TorusGeometry(0.31, 0.085, 7, 16), '#ff7f6b', { p: [0, 0.18, 0.06], r: [Math.PI / 2 + 0.45, 0, 0] })] : []),
    ]));
    this.head = group(neck, 0, 0.88, 0.36);
    this.head.add(mesh([
      part(sphere(0.31, 14, 13), bands(0.075), { r: [Math.PI / 2, 0, 0], s: [0.92, 1.1, 1] }),
      part(sphere(0.21), '#574049', { p: [0, -0.1, 0.4], s: [1, 0.85, 1.05] }),
      ...eyes(0.23, 0.08, 0.17, 0.105, 0.75),
      ...[-1, 1].flatMap((s) => [
        part(cone(0.1, 0.32, 7), W, { p: [s * 0.18, 0.38, -0.08], r: [0, 0, -s * 0.25], s: [1, 1, 0.5] }),
        part(sphere(0.03, 5, 4), INK, { p: [s * 0.08, -0.05, 0.61] }),
      ]),
    ]));
  }
  override update(dt: number) {
    super.update(dt);
    this.nod += (this.graze - this.nod) * damp(2, dt);
    this.head.parent!.rotation.x = this.nod * 1.5 + Math.sin(this.clock * 1.1) * 0.05;
    this.head.rotation.x = -this.nod * 0.5 + Math.sin(this.clock * 6) * 0.05 * this.nod;
  }
}

export class Hyena extends Animal {
  state: 'prowl' | 'chase' | 'gloat' | 'flee' = 'prowl';
  timer = 0;
  dizzy = 0;
  goal = new THREE.Vector2();
  private jaw: THREE.Group;
  constructor(scene: THREE.Object3D) {
    super(scene, 1.5);
    this.radius = 0.6; this.tall = 1.9;
    const F = '#a08a78', D = '#4c3a42', L = '#c9b096';
    const spots = (_: THREE.Vector3, i: number) => (hash(Math.floor(i / 2), 3) > 0.8 ? D : F);
    this.body.add(mesh([
      part(sphere(0.46, 16, 12), spots, { p: [0, 0.98, 0.05], s: [0.9, 0.95, 1.5], r: [-0.2, 0, 0] }),
      ...[0, 1, 2, 3, 4, 5].map((i) => part(cone(0.1, 0.34, 4), D, { p: [0, 1.62 - i * 0.075, 0.62 - i * 0.18], r: [-0.55, 0, 0] })),
      part(cone(0.1, 0.55, 6), D, { p: [0, 0.75, -0.75], r: [-2.4, 0, 0] }),
    ]));
    this.addLegs(0.24, 0.72, 0.4, (f) => [
      part(tube(0.13, 0.08, f ? 0.7 : 0.6, 8), F, { p: [0, f ? -0.3 : -0.35, 0] }),
      part(sphere(0.12, 8, 6), D, { p: [0, -0.66, 0.05], s: [1, 0.6, 1.3] }),
    ]);
    this.head = group(this.body, 0, 1.42, 0.78);
    this.head.add(mesh([
      part(sphere(0.35), F),
      part(sphere(0.23), D, { p: [0, -0.06, 0.33], s: [0.9, 0.75, 1.2] }),
      part(sphere(0.07, 8, 6), INK, { p: [0, 0.03, 0.6] }),
      part(sphere(0.3), L, { p: [0, 0.06, 0.08], s: [0.95, 0.95, 0.95] }),
      ...[-1, 1].flatMap((s) => [
        part(sphere(0.1, 10, 8), '#ffe35c', { p: [s * 0.16, 0.13, 0.28] }),
        part(sphere(0.05, 8, 6), INK, { p: [s * 0.15, 0.12, 0.36] }),
        part(sphere(0.09, 6, 5), D, { p: [s * 0.16, 0.24, 0.29], s: [1.4, 0.35, 0.7], r: [0, 0, s * 0.45] }),
        part(sphere(0.17, 10, 8), D, { p: [s * 0.27, 0.36, -0.05], s: [1, 1.1, 0.45] }),
        part(sphere(0.11, 8, 6), '#d88f8a', { p: [s * 0.27, 0.36, 0.02], s: [1, 1.1, 0.4] }),
      ]),
    ]));
    this.jaw = group(this.head, 0, -0.16, 0.2);
    this.jaw.add(mesh([
      part(sphere(0.17, 10, 8), D, { p: [0, -0.02, 0.16], s: [0.95, 0.4, 1.3] }),
      part(sphere(0.12, 8, 6), '#ff7d86', { p: [0, 0.03, 0.18], s: [0.8, 0.3, 1.3] }),
      ...[-1, 1].map((s) => part(cone(0.035, 0.12, 5), '#ffffff', { p: [s * 0.1, 0.08, 0.3] })),
    ]));
  }
  override update(dt: number) {
    super.update(dt);
    this.dizzy = Math.max(0, this.dizzy - dt);
    const laugh = this.state === 'gloat' ? 0.35 + Math.abs(Math.sin(this.clock * 14)) * 0.35 : this.state === 'chase' ? 0.3 : 0.08;
    this.jaw.rotation.x = laugh;
    this.head.rotation.x = this.state === 'gloat' ? -0.35 : this.state === 'prowl' ? 0.28 : 0;
    this.head.rotation.z = this.dizzy > 0 ? Math.sin(this.clock * 12) * 0.3 : 0;
    this.head.rotation.y = this.state === 'prowl' ? Math.sin(this.clock * 0.9) * 0.4 : 0;
  }
}

export class Meerkat {
  root = new THREE.Group();
  private kat: THREE.Group;
  private head: THREE.Group;
  private up = 0;
  private clock = Math.random() * 9;
  joy = 0;
  constructor(scene: THREE.Object3D, x: number, z: number, y: number, facing: number) {
    this.root.position.set(x, y, z);
    this.root.rotation.y = facing;
    scene.add(this.root);
    this.root.add(mesh([
      part(tube(0.42, 0.75, 0.3, 10), '#c98658', { p: [0, 0.08, 0] }),
      part(tube(0.34, 0.34, 0.04, 10), '#4a2a22', { p: [0, 0.23, 0] }),
    ], true));
    this.kat = group(this.root);
    const F = '#d9a066', L = '#ffe6bd', D = '#5f3b2c';
    this.kat.add(mesh([
      part(sphere(0.23, 12, 10), F, { p: [0, 0.4, 0], s: [0.9, 1.75, 0.85] }),
      part(sphere(0.19, 12, 10), L, { p: [0, 0.4, 0.07], s: [0.8, 1.6, 0.8] }),
      ...[-1, 1].map((s) => part(tube(0.045, 0.045, 0.3, 6), F, { p: [s * 0.13, 0.55, 0.17], r: [0.9, 0, -s * 0.35] })),
    ]));
    this.head = group(this.kat, 0, 0.92, 0.02);
    this.head.add(mesh([
      part(sphere(0.21, 14, 10), F),
      part(sphere(0.1), L, { p: [0, -0.05, 0.18], s: [1, 0.8, 1.3] }),
      part(sphere(0.035, 6, 5), INK, { p: [0, -0.02, 0.31] }),
      ...[-1, 1].flatMap((s) => [
        part(sphere(0.085, 8, 6), D, { p: [s * 0.095, 0.05, 0.14], s: [1, 1, 0.7] }),
        part(sphere(0.055, 8, 6), '#ffffff', { p: [s * 0.095, 0.055, 0.18] }),
        part(sphere(0.036, 8, 6), INK, { p: [s * 0.095, 0.055, 0.21] }),
        part(sphere(0.06, 8, 6), D, { p: [s * 0.2, 0.08, -0.02], s: [0.5, 1, 1] }),
      ]),
    ]));
  }
  update(dt: number, player: THREE.Vector3, playerSpeed: number) {
    this.clock += dt;
    this.joy = Math.max(0, this.joy - dt);
    const p = this.root.position, d = Math.hypot(player.x - p.x, player.z - p.z);
    const hide = this.joy <= 0 && (d < 1.4 || (d < 6 && playerSpeed > 8) || Math.sin(this.clock * 0.5 + p.x * 3) < -0.93);
    this.up += ((hide ? 0 : 1) - this.up) * damp(hide ? 16 : 6, dt);
    this.kat.visible = this.up > 0.05;
    this.kat.position.y = -1.1 * (1 - this.up) + 0.2 + (this.joy > 0 ? Math.abs(Math.sin(this.joy * 10)) * 0.45 : 0);
    const look = d < 14 ? angleDelta(this.root.rotation.y, Math.atan2(player.x - p.x, player.z - p.z)) : Math.sin(this.clock * 0.8) * 1.1;
    this.head.rotation.y += (clamp(look, -1.6, 1.6) - this.head.rotation.y) * damp(9, dt);
    this.kat.rotation.y = this.head.rotation.y * 0.35;
  }
}

/** Wading flamingos that lift off together when Sheru splashes too close. */
export class Flamingo {
  root = new THREE.Group();
  private home: THREE.Vector3;
  private neck: THREE.Group;
  private wings: THREE.Group[] = [];
  private fly = 0;
  private clock = Math.random() * 9;
  constructor(scene: THREE.Object3D, x: number, z: number) {
    this.home = new THREE.Vector3(x, Math.max(height(x, z), -0.8), z);
    this.root.position.copy(this.home);
    this.root.rotation.y = Math.random() * TAU;
    scene.add(this.root);
    const P = '#ff8fa3', H = '#ff6f8b';
    this.root.add(mesh([
      part(sphere(0.3, 12, 9), P, { p: [0, 1.35, 0], s: [0.8, 0.8, 1.25] }),
      part(cone(0.17, 0.45, 6), H, { p: [0, 1.36, -0.45], r: [-1.75, 0, 0] }),
      part(tube(0.025, 0.025, 1.15, 5), H, { p: [-0.07, 0.6, 0] }),
      part(tube(0.025, 0.025, 1.15, 5), H, { p: [0.07, 0.6, 0] }),
    ]));
    this.neck = group(this.root, 0, 1.45, 0.28);
    this.neck.add(mesh([
      part(new THREE.TorusGeometry(0.2, 0.05, 6, 10, Math.PI), P, { p: [0, 0.18, 0.05], r: [0, Math.PI / 2, -Math.PI / 2], s: 0.9 }),
      part(tube(0.045, 0.05, 0.45, 6), P, { p: [0, 0.55, 0.02], r: [0.15, 0, 0] }),
      part(sphere(0.11, 10, 8), P, { p: [0, 0.8, 0.09] }),
      part(cone(0.055, 0.2, 6), INK, { p: [0, 0.73, 0.22], r: [2.4, 0, 0] }),
      part(sphere(0.022, 5, 4), INK, { p: [-0.09, 0.83, 0.13] }), part(sphere(0.022, 5, 4), INK, { p: [0.09, 0.83, 0.13] }),
    ]));
    for (const s of [-1, 1]) {
      const w = group(this.root, s * 0.18, 1.45, 0);
      w.add(mesh([part(sphere(0.3, 8, 6), H, { p: [s * 0.28, 0, -0.05], s: [1.2, 0.12, 0.8] }), part(sphere(0.2, 8, 6), INK, { p: [s * 0.62, 0, -0.1], s: [1, 0.1, 0.8] })]));
      this.wings.push(w);
    }
  }
  update(dt: number, player: THREE.Vector3) {
    this.clock += dt;
    if (Math.hypot(player.x - this.home.x, player.z - this.home.z) < 5.5) this.fly = 5;
    this.fly = Math.max(0, this.fly - dt);
    const p = this.root.position, on = this.fly > 0.8, t = this.clock;
    const y = this.home.y + (on ? 6 + Math.sin(t * 2) * 0.5 : 0);
    p.y += (y - p.y) * damp(on ? 1.6 : 1.8, dt);
    const h = clamp((p.y - this.home.y) / 2);
    const tx = this.home.x + Math.cos(t * 0.9) * 5 * h, tz = this.home.z + Math.sin(t * 0.9) * 5 * h;
    p.x += (tx - p.x) * damp(3, dt);
    p.z += (tz - p.z) * damp(3, dt);
    if (h > 0.3) this.root.rotation.y = -t * 0.9;
    this.wings.forEach((w, i) => {
      const s = i ? 1 : -1;
      w.rotation.z = h > 0.04 ? s * Math.sin(t * 13) * 0.9 : -s * 1.25;
    });
    this.neck.rotation.x = h > 0.1 ? 0.9 : Math.max(0, Math.sin(t * 0.5)) ** 3 * 1.9;
  }
}
