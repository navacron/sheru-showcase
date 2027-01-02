import * as THREE from 'three';
import { instanced } from './flora';
import { beam, glow } from './fx';
import { COLONY, colliders, DEN, height, TRAILS, WATER } from './terrain';
import { box, clamp, cone, group, mesh, part, solidMat, sphere, tube } from './util';

export const GEM_COLORS = ['#35cfe3', '#ff4f55', '#ffd23a', '#6fdc55', '#ff86d2', '#a583ff', '#ff8f2e'];
export const G = { Island: 0, Den: 1, Kopje: 2, Twiga: 3, Zuri: 4, Tembo: 5, Colony: 6 } as const;

/** Walkable height, including the tops of rocks. */
export function surface(x: number, z: number) {
  let y = height(x, z);
  for (const c of colliders) if (c.top < 90 && Math.hypot(c.x - x, c.z - z) < c.r) y = Math.max(y, c.top);
  return y;
}

export class Gem {
  root = new THREE.Group();
  state: 'locked' | 'out' | 'found' = 'locked';
  pos = new THREE.Vector3();
  /** Seconds since it popped out of a quest; drives the arc from `from` to `pos`. */
  private pop = 9;
  private from = new THREE.Vector3();
  private crystal: THREE.Mesh;
  private shaft;
  reveal = 0;
  near = false;
  color: string;
  constructor(scene: THREE.Scene, i: number) {
    this.color = GEM_COLORS[i];
    const c = new THREE.Color(this.color), geo = new THREE.OctahedronGeometry(0.5, 0);
    geo.scale(1, 1.35, 1);
    this.crystal = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.1, flatShading: true }));
    this.crystal.castShadow = true;
    this.root.add(this.crystal, glow(c, 3.4, 0.7));
    const core = glow('#ffffff', 0.9, 0.55);
    core.position.y = 0.2;
    this.root.add(core);
    this.shaft = beam(c);
    this.shaft.position.y = -1;
    this.root.add(this.shaft);
    scene.add(this.root);
  }
  reset(x?: number, z?: number) {
    this.reveal = 0;
    this.pop = 9;
    this.near = false;
    this.state = x === undefined ? 'locked' : 'out';
    if (x !== undefined) this.pos.set(x, surface(x, z!) + 1.15, z!);
    this.root.visible = this.state === 'out';
  }
  release(from: THREE.Vector3, x: number, z: number) {
    this.state = 'out';
    this.from.copy(from);
    this.pos.set(x, surface(x, z) + 1.15, z);
    this.pop = 0;
    this.root.visible = true;
  }
  get ready() { return this.state === 'out' && this.pop > 0.9; }
  update(dt: number, t: number) {
    if (this.state !== 'out') return;
    this.pop += dt;
    this.reveal = Math.max(0, this.reveal - dt);
    const k = clamp(this.pop / 0.9);
    this.root.position.lerpVectors(this.from, this.pos, k);
    if (k >= 1) this.root.position.copy(this.pos);
    this.root.position.y += Math.sin(k * Math.PI) * 2.5 + (k >= 1 ? Math.sin(t * 2) * 0.14 : 0);
    this.crystal.rotation.y = t * 1.6;
    this.shaft.material.uniforms.a.value = this.reveal > 0 ? 1.5 + Math.sin(t * 6) * 0.4 : 0.75;
  }
}

/** Every coin in one draw call. */
export class Coins {
  list: { p: THREE.Vector3; got: boolean; pull: number; at: THREE.Vector3 }[] = [];
  private im: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private s = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    const add = (x: number, z: number) => {
      if (this.list.every((c) => Math.hypot(c.p.x - x, c.p.z - z) > 1.7) && !colliders.some((c) => c.top > 90 && Math.hypot(c.x - x, c.z - z) < c.r + 0.8)) {
        const p = new THREE.Vector3(x, surface(x, z) + 0.85, z);
        this.list.push({ p, got: false, pull: 0, at: p.clone() });
      }
    };
    TRAILS.forEach((t) => {
      for (let i = 1; i < t.length; i++) {
        const [ax, az] = t[i - 1], [bx, bz] = t[i], len = Math.hypot(bx - ax, bz - az);
        // short runs of coins with gaps between them make better streaks than an even trickle
        for (let d = 5; d < len - 1; d += 2.6) if (d % 15 < 8.5) add(ax + ((bx - ax) * d) / len, az + ((bz - az) * d) / len);
      }
    });
    for (const [x, z] of [[6, -38], [11.5, -42], [14, -48], [11, -54], [0, -46], [47, -2], [50, -7.5], [57, -1], [-9, -52]]) add(x, z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(WATER.x + Math.cos(a) * 6.5, WATER.z + Math.sin(a) * 6.5);
    }
    for (const c of this.list) if (height(c.p.x, c.p.z) < -0.5) { c.p.y = 0.55; c.at.y = 0.55; }
    this.im = instanced(mesh([
      part(tube(0.42, 0.42, 0.1, 18), '#ffc62e', { r: [Math.PI / 2, 0, 0] }),
      part(tube(0.3, 0.3, 0.14, 18), '#ffe27a', { r: [Math.PI / 2, 0, 0] }),
      part(sphere(0.1, 8, 6), '#f0951c', { p: [0, -0.05, 0], s: [1.3, 1, 0.9] }),
      ...[-1, 0, 1].map((i) => part(sphere(0.05, 6, 5), '#f0951c', { p: [i * 0.11, 0.11 - Math.abs(i) * 0.04, 0], s: [1, 1, 1.7] })),
    ]).geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15, emissive: '#ff9d00', emissiveIntensity: 0.28 }), this.list.map(() => new THREE.Matrix4()));
    this.im.castShadow = true;
    this.im.frustumCulled = false;
    scene.add(this.im);
  }
  reset() { for (const c of this.list) { c.got = false; c.pull = 0; c.at.copy(c.p); } }
  /** Coins drift toward Sheru when close; returns those collected this frame. */
  update(dt: number, t: number, player: THREE.Vector3 | null) {
    const hit: THREE.Vector3[] = [];
    this.list.forEach((c, i) => {
      if (!c.got && player) {
        const dx = player.x - c.at.x, dy = player.y + 0.8 - c.at.y, dz = player.z - c.at.z, d = Math.hypot(dx, dy, dz);
        if (d < 2.4) c.pull = 1;
        if (c.pull) {
          const v = Math.min(1, (dt * 15) / Math.max(d, 0.01));
          c.at.set(c.at.x + dx * v, c.at.y + dy * v, c.at.z + dz * v);
          if (d < 0.85) { c.got = true; hit.push(c.at); }
        }
      }
      this.q.setFromAxisAngle(this.up, t * 2.6 + i * 0.4);
      this.s.setScalar(c.got ? 0 : 1);
      this.im.setMatrixAt(i, this.m.compose(c.at, this.q, this.s));
      if (!c.pull) this.m.elements[13] += Math.sin(t * 2.4 + i * 0.5) * 0.1;
      this.im.setMatrixAt(i, this.m);
    });
    this.im.instanceMatrix.needsUpdate = true;
    return hit;
  }
}

export class Fruit {
  root = new THREE.Group();
  wait = 0;
  kind: 'mango' | 'marula';
  private item: THREE.Group;
  constructor(scene: THREE.Scene, kind: 'mango' | 'marula', x: number, z: number) {
    this.kind = kind;
    this.root.position.set(x, surface(x, z), z);
    this.item = group(this.root, 0, 0.75, 0);
    this.item.add(kind === 'mango'
      ? mesh([
        part(sphere(0.36, 14, 11), (c) => (c.x + c.y > 0.17 ? '#ff6a3d' : c.y > -0.1 ? '#ffa62e' : '#ffc83d'), { s: [0.95, 1.12, 0.85], r: [0, 0, -0.4] }),
        part(tube(0.03, 0.03, 0.2, 5), '#6d3b28', { p: [0.14, 0.42, 0] }),
        part(sphere(0.2, 8, 6), '#5fa04c', { p: [0.34, 0.5, 0], s: [1.2, 0.2, 0.6], r: [0, 0, 0.3] }),
      ])
      : mesh([
        ...[[-0.18, 0, 0], [0.18, 0, 0.05], [0, 0.26, 0]].map(([a, b, c]) => part(sphere(0.23, 12, 9), '#b45be0', { p: [a, b, c] })),
        part(sphere(0.2, 8, 6), '#7ed069', { p: [0.16, 0.5, 0], s: [1.2, 0.2, 0.6], r: [0, 0, 0.3] }),
      ]), glow(kind === 'mango' ? '#ffb03a' : '#c97bff', 2, 0.4));
    scene.add(this.root);
  }
  reset(on = true) { this.wait = on ? 0 : Infinity; this.root.visible = on; }
  take(respawn: number) { this.wait = respawn; this.root.visible = false; }
  update(dt: number, t: number) {
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.root.visible = true; }
    this.item.position.y = 0.75 + Math.sin(t * 2.2 + this.root.position.x) * 0.12;
    this.item.rotation.y = t * 0.9;
  }
}

export class Chest {
  root = new THREE.Group();
  open = false;
  private lid: THREE.Group;
  private shine = glow('#ffd35c', 3, 0.35);
  constructor(scene: THREE.Scene, x: number, z: number, face: number) {
    this.root.position.set(x, surface(x, z), z);
    this.root.rotation.y = face;
    const W = '#9a5a34', B = '#ffc62e';
    this.root.add(mesh([
      part(box(1.3, 0.62, 0.86), (_, i) => (i % 4 < 2 ? W : '#87492a'), { p: [0, 0.31, 0] }),
      ...[-0.5, 0.5].map((q) => part(box(0.13, 0.66, 0.92), B, { p: [q, 0.32, 0] })),
      part(sphere(0.5, 10, 6), B, { p: [0, 0.52, 0], s: [1.05, 0.38, 0.65] }),
    ], true, solidMat));
    this.lid = group(this.root, 0, 0.64, -0.43);
    this.lid.add(mesh([
      part(new THREE.CylinderGeometry(0.44, 0.44, 1.32, 12, 1, false, 0, Math.PI), W, { p: [0, 0, 0.43], r: [0, 0, Math.PI / 2], s: [0.85, 1, 1] }),
      ...[-0.5, 0.5].map((q) => part(new THREE.CylinderGeometry(0.47, 0.47, 0.13, 12, 1, false, 0, Math.PI), B, { p: [q, 0, 0.43], r: [0, 0, Math.PI / 2], s: [0.88, 1, 1] })),
      part(box(0.22, 0.28, 0.1), B, { p: [0, 0, 0.9] }),
    ], true, solidMat));
    this.shine.position.y = 0.8;
    this.root.add(this.shine);
    scene.add(this.root);
  }
  reset() { this.open = false; }
  update(dt: number, t: number) {
    this.lid.rotation.x += ((this.open ? -1.9 : 0) - this.lid.rotation.x) * Math.min(1, dt * 9);
    this.shine.material.opacity = this.open ? 0.12 : 0.35 + Math.sin(t * 3) * 0.12;
  }
}

/** The meerkats' suspiciously sparkly pile of earth: three good stomps open it. */
export class Mound {
  root = new THREE.Group();
  hits = 0;
  private pile: THREE.Mesh;
  private shine = glow(GEM_COLORS[G.Colony], 2.6, 0.6);
  constructor(scene: THREE.Scene) {
    this.root.position.set(COLONY.x, height(COLONY.x, COLONY.z + 2), COLONY.z + 2);
    this.pile = mesh([
      part(sphere(1.35, 11, 7), (_, i) => (i % 3 ? '#b8703f' : '#cf8a50'), { s: [1, 0.55, 1] }),
      part(cone(0.3, 0.5, 5), '#cf8a50', { p: [1.2, 0.1, 0.5] }), part(cone(0.35, 0.5, 5), '#b8703f', { p: [-1.1, 0.1, 0.8] }),
    ], true, solidMat);
    this.shine.position.y = 0.9;
    this.root.add(this.pile, this.shine);
    scene.add(this.root);
  }
  reset() { this.hits = 0; }
  update(dt: number, t: number) {
    const k = 1 - this.hits * 0.3;
    this.pile.scale.y += (k - this.pile.scale.y) * Math.min(1, dt * 12);
    this.shine.visible = this.hits < 3;
    this.shine.material.opacity = 0.45 + Math.sin(t * 4) * 0.25;
  }
}

/** Race gates, only shown while running against Zuri. */
export class Gate {
  root = new THREE.Group();
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private halo = glow('#ffb22e', 6, 0.35);
  constructor(scene: THREE.Scene, x: number, z: number, face: number) {
    this.ring = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.TorusGeometry(2.1, 0.17, 10, 32), new THREE.MeshBasicMaterial({ transparent: true }));
    this.root.position.set(x, height(x, z) + 1.7, z);
    this.root.rotation.y = face;
    this.root.add(this.ring, this.halo);
    this.root.visible = false;
    scene.add(this.root);
  }
  show(rank: number, t: number) {
    this.root.visible = rank >= 0;
    const next = rank === 0;
    this.ring.material.color.set(next ? '#ffb22e' : '#fff3d9');
    this.ring.material.opacity = next ? 1 : 0.4;
    this.halo.visible = next;
    this.ring.scale.setScalar(next ? 1 + Math.sin(t * 7) * 0.05 : 0.85);
  }
}

export const DEN_GEM: [number, number] = [DEN.x - 1, DEN.z - 2.5];
