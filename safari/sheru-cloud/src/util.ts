import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smoothstep that also accepts reversed edges. */
export const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent smoothing factor. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const angleDelta = (from: number, to: number) => {
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (x: number, y: number, z = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hash(ix, iz), hash(ix + 1, iz), u),
    lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u),
    v,
  );
}
export const fbm = (x: number, z: number) =>
  noise(x, z) * 0.55 + noise(x * 2.1 + 9, z * 2.1 + 4) * 0.3 + noise(x * 4.3 + 2, z * 4.3 + 7) * 0.15;

type V3 = [number, number, number];
export type Paint = THREE.ColorRepresentation | ((centre: THREE.Vector3, face: number) => THREE.ColorRepresentation);
export interface Place { p?: V3; r?: V3; s?: V3 | number }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _c = new THREE.Color(), _v = new THREE.Vector3();

/** Bake a colour (flat or per-face) and a transform into a primitive so parts can be merged. */
export function part(src: THREE.BufferGeometry, paint: Paint, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place = {}) {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.deleteAttribute('uv');
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    if (typeof paint === 'function') {
      _v.set(
        (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
        (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
        (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
      );
      _c.set(paint(_v, i / 3));
    } else _c.set(paint);
    for (let k = 0; k < 3; k++) _c.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sc = typeof s === 'number' ? [s, s, s] : s;
  g.applyMatrix4(_m.compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(sc[0], sc[1], sc[2])));
  return g;
}

export function merge(parts: THREE.BufferGeometry[], flat = false) {
  const g = mergeGeometries(parts);
  if (flat) g.computeVertexNormals();
  return g;
}

/** Push vertices around consistently (shared corners stay welded). */
export function jitter(g: THREE.BufferGeometry, amount: number, seed = 0) {
  const p = g.attributes.position;
  const k = (n: number) => Math.round(n * 50) / 50 + seed;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i,
      x + (hash(k(x), k(y), k(z)) - 0.5) * amount,
      y + (hash(k(y), k(z), k(x)) - 0.5) * amount,
      z + (hash(k(z), k(x), k(y)) - 0.5) * amount);
  }
  return g;
}

export const sphere = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
export const cone = (r: number, h: number, seg = 7) => new THREE.ConeGeometry(r, h, seg);
export const tube = (a: number, b: number, h: number, seg = 10, rows = 1) => new THREE.CylinderGeometry(a, b, h, seg, rows);
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/** Shared animal material: vertex colours with a warm rim so silhouettes read against the grass. */
export const furMat = new THREE.MeshLambertMaterial({ vertexColors: true });
furMat.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
     outgoingLight += (diffuseColor.rgb * 0.7 + 0.12) * rim * vec3(1.0, 0.74, 0.42) * 0.75;
     #include <opaque_fragment>`,
  );
};
export const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });

export function mesh(parts: THREE.BufferGeometry[], flat = false, mat: THREE.Material = furMat) {
  const m = new THREE.Mesh(merge(parts, flat), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
export function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
