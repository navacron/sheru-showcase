import * as THREE from 'three';
import { clamp, fbm, hash, lerp, noise, ss, TAU } from './util';

export const BOUND = 80;
export const WATER = { x: -30, z: 10, r: 13 };
export const PRIDE = { x: 0, z: -58, top: 8.5 };
export const DEN = { x: -46, z: -36 };
export const KOPJE = { x: 52, z: -5 };
export const BAOBAB = { x: -32, z: 48 };
export const COLONY = { x: 0, z: 57 };
export const RACE: [number, number][] = [[43, 33], [46, 46], [34, 56], [20, 51], [17, 38], [28, 29]];
/** Bare-earth trails that lead the eye between landmarks. */
export const TRAILS: [number, number][][] = [
  [[0, 22], [6, 6], [18, -8], [24, -12]],
  [[0, 22], [-8, 14], [-14, 6]],
  [[6, 6], [2, -14], [4, -32], [6, -36]],
  [[0, 22], [14, 26], [28, 28]],
  [[0, 22], [-1, 40], [0, 54]],
  [[24, -12], [36, -7], [45, -2]],
  [[2, -14], [-18, -24], [-38, -32]],
  [[-1, 40], [-14, 44], [-26, 46]],
];

const flats = [
  { x: 2, z: -54, r: 22, h: 1 },
  { x: KOPJE.x, z: KOPJE.z, r: 11, h: 0.8 },
  { x: DEN.x, z: DEN.z, r: 9, h: 0.6 },
  { x: COLONY.x, z: COLONY.z, r: 8, h: 1 },
];

export function height(x: number, z: number) {
  const r = Math.hypot(x, z);
  let h = 0.4 + fbm(x * 0.03 + 5, z * 0.03 + 5) * 4.6;
  const dw = Math.hypot(x - WATER.x, z - WATER.z) + (noise(x * 0.2, z * 0.2) - 0.5) * 3;
  h = lerp(h, 0.7, ss(28, 16, dw));
  h -= ss(16.5, 7, dw) * 2.7;
  for (const f of flats) h = lerp(h, f.h, ss(f.r * 1.6, f.r, Math.hypot(x - f.x, z - f.z)));
  h += ss(80, 125, r) * (4 + fbm(x * 0.02, z * 0.02) * 22) * ss(420, 180, r);
  return h;
}

export function segDist(x: number, z: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function trailDist(x: number, z: number) {
  let d = 99;
  for (const t of TRAILS) for (let i = 1; i < t.length; i++) d = Math.min(d, segDist(x, z, t[i - 1], t[i]));
  return d;
}

export interface Collider { x: number; z: number; r: number; top: number; bottom: number }
export const colliders: Collider[] = [];

const C = (h: string) => new THREE.Color(h);
const GOLD = C('#e0a83f'), HAY = C('#eec566'), OCHRE = C('#cf8436'), GREEN = C('#8fae45'), LUSH = C('#5f9a48');
const DIRT = C('#d9925a'), SAND = C('#f0d096'), MUD = C('#8a6a4c'), HILL = C('#c08a52');

export function groundColor(x: number, z: number, out: THREE.Color) {
  const n = fbm(x * 0.06 + 20, z * 0.06);
  out.copy(GOLD).lerp(HAY, ss(0.45, 0.7, n)).lerp(OCHRE, ss(0.42, 0.25, n) * 0.6);
  out.lerp(GREEN, ss(0.5, 0.72, fbm(x * 0.035 + 50, z * 0.035 + 11)) * 0.8);
  const dw = Math.hypot(x - WATER.x, z - WATER.z);
  out.lerp(LUSH, ss(27, 17, dw) * 0.85);
  const h = height(x, z);
  if (dw < 22) out.lerp(SAND, ss(0.55, 0.2, h)).lerp(MUD, ss(-0.1, -1.4, h));
  out.lerp(DIRT, ss(2.3, 1.1, trailDist(x, z) + (n - 0.5) * 2) * 0.85);
  for (const f of flats) out.lerp(DIRT, ss(f.r, f.r * 0.55, Math.hypot(x - f.x, z - f.z)) * 0.55);
  out.lerp(HILL, ss(95, 170, Math.hypot(x, z)) * 0.7);
  return out;
}

export function buildTerrain() {
  const n = 164, warp = (i: number) => {
    const u = (i / n) * 2 - 1, a = Math.abs(u);
    const d = a < 0.8 ? (a / 0.8) * 100 : 100 + ((a - 0.8) / 0.2) ** 2 * 380;
    return Math.sign(u) * d;
  };
  const pos: number[] = [], col: number[] = [], c = new THREE.Color();
  const pts: number[][] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = warp(i), z = warp(j);
    pts.push([x, height(x, z), z]);
  }
  const tri = (a: number[], b: number[], d: number[]) => {
    pos.push(...a, ...b, ...d);
    const x = (a[0] + b[0] + d[0]) / 3, z = (a[2] + b[2] + d[2]) / 3;
    groundColor(x, z, c).multiplyScalar(0.95 + hash(x, z) * 0.1);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = pts[j * (n + 1) + i], b = pts[j * (n + 1) + i + 1];
    const d = pts[(j + 1) * (n + 1) + i], e = pts[(j + 1) * (n + 1) + i + 1];
    if ((i + j) % 2) { tri(a, d, b); tri(b, d, e); } else { tri(a, d, e); tri(a, e, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.receiveShadow = true;
  return m;
}

export const time = { value: 0 };
export const SUN_DIR = new THREE.Vector3(-0.72, 0.5, -0.5).normalize();

const outChunks = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const glNoise = `float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }`;

export function buildSky() {
  const u = {
    uTime: time, uSun: { value: SUN_DIR.clone() },
    uTop: { value: C('#3f97cf') }, uMid: { value: C('#a6dcec') }, uLow: { value: C('#ffdf9e') },
    uGlow: { value: C('#fff0b8') },
  };
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 vD; uniform vec3 uSun, uTop, uMid, uLow, uGlow; uniform float uTime;
        ${glNoise}
        void main(){
          vec3 d = normalize(vD); float y = max(d.y, 0.0);
          vec3 c = mix(uLow, uMid, smoothstep(0.02, 0.2, y));
          c = mix(c, uTop, smoothstep(0.16, 0.7, y));
          float s = max(dot(d, uSun), 0.0);
          c = mix(c, uGlow, pow(s, 7.0) * 0.55);
          vec2 p = d.xz / (max(d.y, 0.0) + 0.18) * 1.5 + uTime * 0.006;
          float k = n(p) * 0.55 + n(p*2.3) * 0.3 + n(p*5.0) * 0.15;
          float cl = smoothstep(0.52, 0.6, k) * smoothstep(0.03, 0.2, d.y);
          float shade = smoothstep(0.55, 0.78, k);
          c = mix(c, mix(vec3(1.0, 0.97, 0.9), mix(uMid, vec3(1.0, 0.86, 0.72), 0.6), shade), cl * 0.8);
          c = mix(c, vec3(1.0, 0.98, 0.86), smoothstep(0.9965, 0.9972, s));
          gl_FragColor = vec4(c, 1.0);
          ${outChunks}
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -10;
  return { mesh: m, u };
}

/** A snow-capped mountain and layered ridges, painted flat like stage scenery. */
export function buildBackdrop() {
  const g = new THREE.Group();
  const ridge = (radius: number, base: number, amp: number, seed: number) => {
    const pos: number[] = [], n = 90;
    const at = (i: number) => {
      const a = ((i % n) / n) * TAU;
      return [Math.cos(a) * radius, base + fbm(Math.cos(a) * 5 + seed, Math.sin(a) * 5 + seed) * amp, Math.sin(a) * radius];
    };
    for (let i = 0; i < n; i++) {
      const a = at(i), b = at(i + 1);
      pos.push(a[0], -20, a[2], b[0], -20, b[2], ...a, ...a, b[0], -20, b[2], ...b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(geo, mat));
    return mat;
  };
  const far = ridge(760, 0, 95, 3), near = ridge(620, -12, 80, 12);
  const mg = new THREE.CylinderGeometry(34, 330, 190, 26, 7, true).toNonIndexed();
  const p = mg.attributes.position, col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 0.86 + noise(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + y * 0.02) * 0.3;
    p.setXYZ(i, x * k, y + (noise(Math.cos(a) * 5 + 30, Math.sin(a) * 5 + y) - 0.5) * 8, z * k);
  }
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, x = (p.getX(i) + p.getX(i + 1)) / 2;
    const snow = y + hash(i, 3) * 30 > 58;
    const c = C(snow ? '#fff6ea' : '#a78fb0').lerp(C(snow ? '#c9c4e4' : '#8d7aa6'), x > 0 ? 0.8 : 0.1);
    c.lerp(C('#f3cfa4'), ss(-20, -95, y) * 0.9);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mountain = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mm = new THREE.Mesh(mg, mountain);
  mm.scale.setScalar(0.62);
  mm.position.set(150, 52, -560);
  g.add(mm);
  return { group: g, far, near, mountain };
}

export function buildWater() {
  const g = new THREE.RingGeometry(0.1, 18, 72, 26);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, depth = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) depth[i] = -height(p.getX(i) + WATER.x, p.getZ(i) + WATER.z);
  g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
  const u = { uTime: time, uSky: { value: C('#bfe6dc') }, uPlayer: { value: new THREE.Vector3() } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, uniforms: u,
    vertexShader: `attribute float depth; varying float vDepth; varying vec3 vW; uniform float uTime;
      void main(){ vDepth = depth; vec4 w = modelMatrix * vec4(position, 1.0);
        w.y += sin(w.x * 0.9 + uTime * 1.4) * 0.03 + sin(w.z * 1.2 - uTime * 1.1) * 0.03;
        vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    // uPlayer = (x, z, ripple strength)
    fragmentShader: `varying float vDepth; varying vec3 vW; uniform float uTime; uniform vec3 uSky; uniform vec3 uPlayer;
      ${glNoise}
      void main(){
        vec2 p = vW.xz;
        float w = n(p * 0.9 + vec2(uTime * 0.35, uTime * 0.2)) + n(p * 1.7 - vec2(uTime * 0.3, -uTime * 0.25));
        vec3 c = mix(vec3(0.10, 0.60, 0.58), vec3(0.02, 0.27, 0.38), smoothstep(0.1, 1.8, vDepth));
        vec3 v = normalize(cameraPosition - vW);
        c = mix(c, uSky, pow(1.0 - max(v.y, 0.0), 2.5) * 0.75);
        c += (1.0 - smoothstep(0.0, 0.03, abs(w - 1.0))) * 0.22;
        c += smoothstep(1.5, 1.62, w) * vec3(1.0, 0.9, 0.6) * 0.8;
        float edge = vDepth + (w - 1.0) * 0.12;
        float foam = 1.0 - smoothstep(0.12, 0.17, edge) + (1.0 - smoothstep(0.0, 0.05, abs(edge - 0.36 - sin(uTime * 0.9) * 0.07))) * 0.6;
        float d = length(p - uPlayer.xy);
        foam += uPlayer.z * (1.0 - smoothstep(0.0, 0.12, abs(fract(d * 0.7 - uTime * 0.9) - 0.5))) * (1.0 - smoothstep(0.6, 3.4, d));
        c = mix(c, vec3(1.0, 0.98, 0.9), clamp(foam, 0.0, 1.0) * 0.85);
        gl_FragColor = vec4(c, clamp(0.72 + vDepth * 0.2 + foam, 0.0, 0.96) * smoothstep(-0.03, 0.03, vDepth));
        ${outChunks}
      }`,
  }));
  m.position.set(WATER.x, 0, WATER.z);
  return { mesh: m, u };
}
