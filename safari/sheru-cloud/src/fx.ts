import * as THREE from 'three';
import { TAU } from './util';

interface Bit { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; size: number; gravity: number; drag: number }

let glowTex: THREE.CanvasTexture | undefined;
/** Soft additive glow sprite, drawn once and shared. */
export function glow(color: THREE.ColorRepresentation, size: number, opacity = 0.8) {
  if (!glowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.3, 'rgba(255,255,255,.45)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}

/** Vertical light shaft that fades out toward the top. */
export function beam(color: THREE.ColorRepresentation, h = 26, r = 0.55) {
  const g = new THREE.CylinderGeometry(r * 1.5, r, h, 14, 1, true);
  g.translate(0, h / 2, 0);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, a: { value: 1 } },
    vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float y; uniform vec3 c; uniform float a; void main(){ gl_FragColor = vec4(c, pow(1.0 - y, 1.8) * 0.55 * a); }',
  }));
}

export class Fx {
  private static MAX = 420;
  private bits: Bit[] = [];
  private im: THREE.InstancedMesh;
  private next = 0;
  private rings: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; max: number; size: number }[] = [];
  private motes: THREE.Points;
  private birds: { g: THREE.Group; r: number; h: number; s: number; o: number }[] = [];
  private flies: { g: THREE.Group; home: THREE.Vector3; o: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  shake = 0;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, ground: (x: number, z: number) => number) {
    this.scene = scene;
    this.im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), Fx.MAX);
    this.im.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < Fx.MAX; i++) {
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 0, gravity: 0, drag: 0 });
      this.im.setMatrixAt(i, zero);
      this.im.setColorAt(i, this.c.set('#fff'));
    }
    scene.add(this.im);

    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.rings.push({ m, t: 1, max: 1, size: 1 });
    }

    // Golden dust hanging in the light around the camera.
    const n = 130, pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = Math.random() * 40;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffeab0', size: 0.09, transparent: true, opacity: 0.75, depthWrite: false }));
    this.motes.frustumCulled = false;
    scene.add(this.motes);

    const wing = (s: number, w: number, d: number) => {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, d, 0, 0, -d, s * w, 0, -d * 0.4], 3));
      return b;
    };
    const flap = (w: number, d: number, mat: THREE.Material) => {
      const b = new THREE.Group();
      for (const s of [-1, 1]) b.add(new THREE.Mesh(wing(s, w, d), mat));
      scene.add(b);
      return b;
    };
    const dark = new THREE.MeshBasicMaterial({ color: '#5a4150', side: THREE.DoubleSide });
    for (let i = 0; i < 11; i++) this.birds.push({ g: flap(1.3, 0.35, dark), r: 34 + (i % 4) * 9, h: 20 + (i % 3) * 5, s: 0.09 + (i % 3) * 0.02, o: i * 0.7 });
    ['#ffcf4a', '#ff8a6b', '#fff1d0', '#7fd4c8', '#e58ad0', '#ffcf4a', '#ff8a6b', '#fff1d0', '#7fd4c8', '#e58ad0'].forEach((c, i) => {
      const a = i * 2.4, r = 10 + i * 4.5, x = Math.cos(a) * r, z = 14 + Math.sin(a) * r;
      this.flies.push({ g: flap(0.2, 0.14, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })), home: new THREE.Vector3(x, ground(x, z) + 1.3, z), o: i * 1.7 });
    });
  }

  burst(at: THREE.Vector3, colors: string[], n: number, { speed = 5, size = 0.13, life = 0.9, gravity = 11, up = 3, drag = 1.5, spread = 0.2 } = {}) {
    for (let i = 0; i < n; i++) {
      const k = this.next++ % Fx.MAX, b = this.bits[k], a = Math.random() * TAU, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u);
      b.p.copy(at).add(this.s.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread * 2));
      b.v.set(Math.cos(a) * r, u, Math.sin(a) * r).multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      b.v.y += up;
      b.life = b.max = life * (0.6 + Math.random() * 0.5);
      b.size = size * (0.6 + Math.random() * 0.8);
      b.gravity = gravity;
      b.drag = drag;
      this.im.setColorAt(k, this.c.set(colors[i % colors.length]));
    }
    this.im.instanceColor!.needsUpdate = true;
  }
  dust(at: THREE.Vector3, n = 2, big = 1) {
    this.burst(at, ['#f0cf98', '#e2b87c'], n, { speed: 1.1 * big, size: 0.13 * big, life: 0.55, gravity: -0.8, up: 0.5, drag: 3 });
  }
  splash(at: THREE.Vector3, n = 5) {
    this.burst(at, ['#e9fbf5', '#8fdcd2', '#ffffff'], n, { speed: 1.8, size: 0.08, life: 0.6, gravity: 9, up: 2.4 });
  }
  ring(at: THREE.Vector3, color: string, size: number, life = 0.7) {
    const r = this.rings.reduce((a, b) => (a.t / a.max > b.t / b.max ? a : b));
    r.t = 0; r.max = life; r.size = size;
    r.m.position.copy(at);
    r.m.position.y += 0.25;
    r.m.material.color.set(color);
    r.m.visible = true;
  }

  update(dt: number, t: number, cam: THREE.Vector3) {
    this.shake = Math.max(0, this.shake - dt * 1.8);
    for (let i = 0; i < Fx.MAX; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      b.v.y -= b.gravity * dt;
      b.v.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      this.q.setFromEuler(this.e.set(t * 4 + i, t * 3 + i, 0));
      this.im.setMatrixAt(i, this.m.compose(b.p, this.q, this.s.setScalar(Math.max(0, b.size * Math.sin(Math.min(1, Math.max(0, b.life / b.max) * 1.4) * Math.PI * 0.5)))));
    }
    this.im.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.max);
      r.m.scale.setScalar(0.3 + r.size * (1 - (1 - k) ** 3));
      r.m.material.opacity = (1 - k) * 0.85;
      if (k >= 1) r.m.visible = false;
    }
    const a = this.motes.geometry.attributes.position as THREE.BufferAttribute, wrap = (v: number, c: number, s: number) => c - s / 2 + ((((v - c + s / 2) % s) + s) % s);
    for (let i = 0; i < a.count; i++) {
      a.setXYZ(i,
        wrap(a.getX(i) + dt * (0.5 + Math.sin(t + i) * 0.3), cam.x, 40),
        wrap(a.getY(i) + Math.sin(t * 0.7 + i) * dt * 0.3, cam.y, 14),
        wrap(a.getZ(i) + dt * 0.25, cam.z, 40));
    }
    a.needsUpdate = true;
    for (const b of this.birds) {
      const k = b.o + t * b.s, f = Math.sin(t * 5 + b.o * 3) * 0.55 * Math.max(0.15, Math.sin(t * 0.5 + b.o));
      b.g.position.set(Math.cos(k) * b.r, b.h + Math.sin(t * 0.4 + b.o) * 1.5, Math.sin(k) * b.r - 10);
      b.g.rotation.y = -k;
      b.g.children[0].rotation.z = -f - 0.15;
      b.g.children[1].rotation.z = f + 0.15;
    }
    for (const b of this.flies) {
      const k = t * 0.6 + b.o, f = Math.sin(t * 18 + b.o) * 1.1;
      b.g.position.set(b.home.x + Math.cos(k) * 1.8, b.home.y + Math.sin(k * 2.3) * 0.45, b.home.z + Math.sin(k * 1.4) * 1.8);
      b.g.rotation.y = -k * 1.2;
      b.g.children[0].rotation.z = -f;
      b.g.children[1].rotation.z = f;
    }
  }
  clear() { for (const b of this.bits) b.life = Math.min(b.life, 0.01); }
  add(o: THREE.Object3D) { this.scene.add(o); return o; }
}
