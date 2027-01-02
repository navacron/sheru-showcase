import * as THREE from 'three';
import { BAOBAB, colliders, DEN, groundColor, height, KOPJE, PRIDE, RACE, segDist, time, trailDist, WATER } from './terrain';
import { box, cone, fbm, hash, jitter, merge, mesh, part, rng, solidMat, sphere, ss, TAU, tube } from './util';

const rand = rng(20240611);
export const playerPos = { value: new THREE.Vector3() };

/** Vegetation sways a little more the higher it is above its base. */
const floraMat = new THREE.MeshLambertMaterial({ vertexColors: true });
floraMat.onBeforeCompile = (s) => {
  s.uniforms.uTime = time;
  s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2;
      transformed.x += sin(uTime * 1.1 + ph + position.y * 0.3) * 0.004 * position.y * position.y;
      transformed.y += sin(uTime * 1.7 + ph + position.x) * 0.008 * position.y;
    #endif`);
};

type P3 = [number, number, number];
const BARK = '#7d5138', BARK_D = '#5f3b2c';
const leaf = (seed: number, lo: string, hi: string) => {
  const a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color();
  return (p: THREE.Vector3, i: number) => c.copy(a).lerp(b, ss(-0.6, 0.9, p.y) * 0.8 + hash(i, seed) * 0.25);
};
const blob = (seed: number, detail = 2) => jitter(new THREE.IcosahedronGeometry(1, detail), 0.2, seed);

function limb(a: P3, b: P3, r0: number, r1: number, color = BARK) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return part(tube(r1, r0, len, 6), (_, i) => (i % 3 ? color : BARK_D), {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z],
  });
}

function acacia(v: number) {
  const parts = [limb([0, -0.6, 0], [0.25, 2.3, 0.1], 0.36, 0.25)];
  const tops: [number, number, number, number][] = v === 0
    ? [[2, 5.4, 0.4, 2.5], [-1.7, 5.9, -0.6, 2.7], [0.2, 6.6, 1.3, 2.1], [0.4, 5.6, -2.1, 1.9]]
    : v === 1 ? [[-1.4, 4.9, 0.9, 2.3], [1.5, 5.6, -0.7, 2.6], [0, 6.2, 0.2, 1.9]]
      : [[0.9, 6.5, 0.5, 2.9], [-1.6, 7.2, -0.4, 2.4], [0.2, 7.9, 0, 1.6]];
  tops.forEach(([x, y, z, r], i) => {
    parts.push(limb([0.25, 2.2, 0.1], [x * 0.75, y - 0.2, z * 0.75], 0.22, 0.09));
    parts.push(part(blob(i + v * 7), leaf(i, v === 1 ? '#6f7f2c' : '#4f7a35', v === 1 ? '#c3b548' : '#a3b84a'), { p: [x, y, z], s: [r, r * 0.27, r] }));
  });
  return merge(parts, true);
}

function baobab() {
  const parts = [part(jitter(tube(1.5, 2.3, 7, 11, 5), 0.35), (c, i) => (hash(i, 2) > 0.6 ? '#a87b63' : c.y > 1 ? '#b98a6e' : '#9c6f5a'), { p: [0, 3, 0] })];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, l = 2 + hash(i, 1) * 1.4, y = 7.4 + hash(i, 5) * 2;
    const tip: P3 = [Math.cos(a) * l * 1.5, y, Math.sin(a) * l * 1.5];
    parts.push(limb([Math.cos(a) * 0.9, 6, Math.sin(a) * 0.9], tip, 0.5, 0.14, '#a87b63'));
    parts.push(part(blob(i, 1), leaf(i, '#55803a', '#a9bf52'), { p: [tip[0], tip[1] + 0.3, tip[2]], s: [1.5, 0.75, 1.5] }));
  }
  return merge(parts, true);
}

const bushGeo = () => merge([0, 1, 2].map((i) => part(blob(i, 1), leaf(i, '#5b7a30', '#b2b84b'), {
  p: [(i - 1) * 0.75, 0.4 + (i === 1 ? 0.25 : 0), (i % 2) * 0.4], s: i === 1 ? 0.95 : 0.7,
})), true);

const flowerGeo = () => merge([
  part(tube(0.02, 0.03, 0.5, 4), '#c9ef8a', { p: [0, 0.25, 0] }),
  ...[0, 1, 2, 3, 4].map((i) => part(sphere(0.09, 5, 3), '#ffffff', { p: [Math.cos(i * 1.257) * 0.11, 0.52, Math.sin(i * 1.257) * 0.11], s: [1, 0.5, 1] })),
  part(sphere(0.07, 5, 4), '#ffb52e', { p: [0, 0.55, 0] }),
], true);

const aloeGeo = () => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, t = 0.35 + (i % 3) * 0.28;
    parts.push(part(cone(0.13, 1.2, 4), i % 2 ? '#5f9a6a' : '#79ad70', { p: [Math.sin(a) * t * 0.55, 0.45, Math.cos(a) * t * 0.55], r: [Math.cos(a) * t, 0, -Math.sin(a) * t] }));
  }
  parts.push(part(tube(0.04, 0.05, 1.5, 5), '#8a5a3c', { p: [0, 0.9, 0] }), part(cone(0.16, 0.8, 6), '#f2603a', { p: [0, 1.85, 0] }));
  return merge(parts, true);
};

const termiteGeo = () => merge([
  part(jitter(cone(0.95, 3, 7), 0.3), '#c0703f', { p: [0, 1.3, 0] }),
  part(jitter(cone(0.6, 1.9, 6), 0.25, 3), '#ad6238', { p: [0.7, 0.75, 0.3] }),
], true);

const boulderGeo = () => merge([part(blob(5, 1), (c, i) => (c.y > 0.45 ? '#dba673' : hash(i, 9) > 0.5 ? '#b87c58' : '#a66d50'), { s: [1, 0.75, 1] })], true);

const reedGeo = () => merge([0, 1, 2, 3].flatMap((i) => {
  const x = (i - 1.5) * 0.2, h = 1.2 + (i % 2) * 0.5;
  return [
    part(cone(0.05, h, 4), '#6f9a45', { p: [x, h / 2, (i % 3) * 0.15] }),
    part(tube(0.07, 0.07, 0.32, 5), '#7a4a2c', { p: [x, h * 0.85, (i % 3) * 0.15] }),
  ];
}), true);

const lilyGeo = () => merge([
  part(new THREE.CylinderGeometry(1, 1, 0.05, 11, 1, false, 0.3, 5.7), '#5fa04c'),
  part(cone(0.28, 0.3, 6), '#ff9fb8', { p: [0.25, 0.15, 0.1] }),
], true);

export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[]) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  m.count = list.length;
  list.forEach((x, i) => m.setMatrixAt(i, x));
  colors?.forEach((c, i) => m.setColorAt(i, c));
  m.computeBoundingSphere();
  return m;
}
const UP = new THREE.Vector3(0, 1, 0);
const place = (x: number, z: number, s: number, sy = s, y = height(x, z)) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, rand() * TAU), new THREE.Vector3(s, sy, s));

/** Space kept open for landmarks, characters, trails and the race track. */
function reserved(x: number, z: number, pad: number) {
  const near = (px: number, pz: number, r: number) => Math.hypot(x - px, z - pz) < r + pad;
  if (near(WATER.x, WATER.z, 15) || near(-13, 3, 5) || near(PRIDE.x + 2, PRIDE.z + 4, 23) || near(KOPJE.x, KOPJE.z, 11)) return true;
  if (near(DEN.x, DEN.z, 9) || near(BAOBAB.x, BAOBAB.z, 8) || near(0, 57, 8) || near(0, 22, 7) || near(26, -15, 6) || near(31, 25, 6)) return true;
  if (trailDist(x, z) < 1.8 + pad) return true;
  return RACE.some((p, i) => segDist(x, z, p, RACE[(i + 1) % RACE.length]) < 2.6 + pad);
}

/** Flat-topped sandstone pillar: what you see is exactly what you can stand on. */
function pillar(x: number, z: number, r: number, top: number, seed: number) {
  const base = height(x, z) - 1, h = top - base;
  const g = tube(r, r * 1.14, h, 11, Math.max(2, Math.round(h / 0.9)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), px = p.getX(i), pz = p.getZ(i);
    if (y > h / 2 - 0.01) continue;
    const k = 0.98 + hash(Math.round(px * 20), Math.round(y * 20) + seed, Math.round(pz * 20)) * 0.13;
    p.setXYZ(i, px * k, y, pz * k);
  }
  colliders.push({ x, z, r, top, bottom: -9 });
  const bands = ['#b5714c', '#c98658', '#a8644a', '#d69763'];
  return part(g, (c, i) => (c.y > h / 2 - 0.02 ? '#efc083' : bands[Math.floor(hash(Math.floor(c.y * 1.1), seed) * 3.2 + hash(i, seed) * 0.8)]), { p: [x, base + h / 2, z] });
}

function buildRocks() {
  const rock: THREE.BufferGeometry[] = [];
  // x, z, radius, absolute top
  const pillars: [number, number, number, number][] = [
    [6, -38, 3.5, 2.4], [11.3, -41.6, 3.5, 3.8], [13.6, -47.5, 3.6, 5.3], [11, -53.5, 3.8, 6.9], [PRIDE.x, PRIDE.z, 8, PRIDE.top],
    [-2, -70, 7, 14], [-10, -63, 6, 6], [9, -67, 5, 10.5], [-9, -52, 3, 3.6],
    [47, -2, 3, 2.2], [50, -7.5, 3.1, 3.7], [56, -8, 3, 5.3], [57, -1, 3.2, 3.4],
    [WATER.x, WATER.z, 1.9, 0.75],
    [-51, -41, 2.4, 3.6], [-46, -43.5, 2, 2.6], [-54, -35.5, 2, 2.4], [-41, -42, 1.5, 1.8],
  ];
  pillars.forEach(([x, z, r, t], i) => rock.push(pillar(x, z, r, t, i)));
  // The overhanging prow of Pride Rock.
  const prow = jitter(new THREE.CylinderGeometry(2.7, 1.2, 11, 7, 4), 0.35);
  rock.push(part(prow, (_, i) => (i % 2 ? '#c98658' : '#b5714c'), { p: [0, PRIDE.top - 1.55, -48.5], r: [Math.PI / 2, 0, 0], s: [0.85, 1, 0.5] }));
  rock.push(part(box(3.8, 0.4, 10.5), '#efc083', { p: [0, PRIDE.top - 0.2, -48.2] }));
  for (const z of [-50.5, -48.5, -46.5, -44.8]) colliders.push({ x: 0, z, r: 2, top: PRIDE.top, bottom: PRIDE.top - 1.8 });
  // Bones scattered around the hyena den.
  const bone = (x: number, z: number, a: number, s = 1) => {
    const y = height(x, z) + 0.14, sx = Math.sin(a) * 0.5 * s, cz = Math.cos(a) * 0.5 * s;
    rock.push(limb([x - sx, y, z - cz], [x + sx, y, z + cz], 0.07 * s, 0.07 * s, '#fff0d5'));
    for (const k of [-1, 1]) rock.push(part(sphere(0.14 * s, 6, 5), '#fff0d5', { p: [x + sx * k, y, z + cz * k] }));
  };
  bone(-43, -33, 0.6); bone(-49, -32, 2.1, 1.3); bone(-41, -37, 1.2); bone(-46, -30.5, 2.8, 0.9);
  for (let i = 0; i < 5; i++) {
    rock.push(part(new THREE.TorusGeometry(1, 0.08, 5, 8, 2.4), '#fff0d5', { p: [-52 + i * 0.6, 0.5, -30.5], r: [0, Math.PI / 2, 0], s: 1.1 - Math.abs(i - 2) * 0.14 }));
  }
  return mesh(rock, true, solidMat);
}

export function buildFlora(scene: THREE.Scene, low: boolean) {
  scene.add(buildRocks());
  const add = (geo: THREE.BufferGeometry, list: THREE.Matrix4[], shadow = true) => {
    const m = instanced(geo, floraMat, list);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
  };

  const trees: THREE.Matrix4[][] = [[], [], []];
  const spots: [number, number][] = [[29.5, -18], [66, 22], [-66, -8], [28, -50]];
  const free = (x: number, z: number, d: number) => spots.every((s) => Math.hypot(s[0] - x, s[1] - z) > d);
  trees[0].push(place(29.5, -18, 1.05));
  colliders.push({ x: 29.5, z: -18, r: 0.5, top: 99, bottom: -9 });
  for (let t = 0, n = 0; t < 900 && n < 34; t++) {
    const a = rand() * TAU, r = 8 + Math.sqrt(rand()) * 70, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (reserved(x, z, 1.5) || !free(x, z, 9)) continue;
    const s = 0.8 + rand() * 0.45;
    spots.push([x, z]);
    trees[n % 3].push(place(x, z, s));
    colliders.push({ x, z, r: 0.42 * s, top: 99, bottom: -9 });
    n++;
  }
  for (let i = 0; i < 80; i++) {
    const a = rand() * TAU, r = 90 + rand() * 90;
    trees[i % 3].push(place(Math.cos(a) * r, Math.sin(a) * r, 0.9 + rand() * 0.8));
  }
  trees.forEach((l, i) => add(acacia(i), l));
  const bao: P3[] = [[BAOBAB.x, BAOBAB.z, 1.25], [66, 22, 0.9], [-66, -8, 0.95], [28, -50, 0.85]];
  add(baobab(), bao.map(([x, z, s]) => place(x, z, s)));
  bao.forEach(([x, z, s]) => colliders.push({ x, z, r: 2.15 * s, top: 99, bottom: -9 }));

  const scatter = (n: number, gap: number, pad: number, fn: (x: number, z: number) => void) => {
    for (let t = 0, k = 0; t < n * 8 && k < n; t++) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * 86, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (reserved(x, z, pad) || !free(x, z, gap)) continue;
      fn(x, z);
      k++;
    }
  };
  const bushes: THREE.Matrix4[] = [], aloes: THREE.Matrix4[] = [], mounds: THREE.Matrix4[] = [], stones: THREE.Matrix4[] = [];
  scatter(75, 3, 0.5, (x, z) => bushes.push(place(x, z, 0.6 + rand() * 0.7)));
  scatter(26, 3, 0.3, (x, z) => aloes.push(place(x, z, 0.8 + rand() * 0.5)));
  scatter(12, 4, 1, (x, z) => {
    const s = 0.7 + rand() * 0.6;
    mounds.push(place(x, z, s));
    spots.push([x, z]);
    colliders.push({ x, z, r: 0.95 * s, top: 99, bottom: -9 });
  });
  scatter(46, 3, 0.6, (x, z) => {
    const s = 0.35 + rand() ** 2 * 1.3, y = height(x, z) + s * 0.2;
    stones.push(place(x, z, s, s, y));
    if (s > 0.6) colliders.push({ x, z, r: s * 0.85, top: y + s * 0.68, bottom: -9 });
  });
  add(bushGeo(), bushes);
  add(aloeGeo(), aloes);
  add(termiteGeo(), mounds);
  add(boulderGeo(), stones);

  const reeds: THREE.Matrix4[] = [], lilies: THREE.Matrix4[] = [];
  for (let i = 0; i < 130; i++) {
    const a = rand() * TAU, r = 11 + rand() * 4.5, x = WATER.x + Math.cos(a) * r, z = WATER.z + Math.sin(a) * r, h = height(x, z);
    // leave the elephant's shore open
    if (h > -0.5 && h < 0.35 && Math.cos(a) < 0.7) reeds.push(place(x, z, 0.8 + rand() * 0.6));
  }
  for (let i = 0; i < 16; i++) {
    const a = rand() * TAU, r = 4 + rand() * 6;
    lilies.push(place(WATER.x + Math.cos(a) * r, WATER.z + Math.sin(a) * r, 0.5 + rand() * 0.5, 1, 0.06));
  }
  add(reedGeo(), reeds);
  add(lilyGeo(), lilies, false);

  const flowers: THREE.Matrix4[] = [], tint: THREE.Color[] = [];
  const hues = ['#ff7f6b', '#fff1d0', '#ffcf4a', '#e58ad0', '#ff9f45'];
  scatter(low ? 200 : 460, 1, 0, (x, z) => {
    if (fbm(x * 0.09, z * 0.09) < 0.47) return;
    flowers.push(place(x, z, 0.8 + rand() * 0.6));
    tint.push(new THREE.Color(hues[Math.floor(fbm(x * 0.07 + 3, z * 0.07) * 14) % 5]));
  });
  scene.add(instanced(flowerGeo(), floraMat, flowers, tint));

  buildGrass(scene, low ? 15000 : 44000);
}

function buildGrass(scene: THREE.Scene, count: number) {
  const pos: number[] = [], col: number[] = [], nor: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.9, r = 0.1 + hash(i, 1) * 0.22, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const w = 0.075, dx = Math.cos(a * 1.7) * w, dz = Math.sin(a * 1.7) * w, h = 0.6 + hash(i, 3) * 0.55;
    pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + Math.cos(a) * 0.22, h, z + Math.sin(a) * 0.22);
    col.push(0.72, 0.68, 0.6, 0.72, 0.68, 0.6, 1.25, 1.2, 1.05);
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.uniforms.uPlayer = playerPos;
    s.vertexShader = 'uniform float uTime; uniform vec3 uPlayer;\n' + s.vertexShader.replace('#include <project_vertex>', `
      vec4 gp = instanceMatrix * vec4(transformed, 1.0);
      vec3 root = instanceMatrix[3].xyz;
      float bend = position.y * position.y;
      float gust = sin(uTime * 1.6 + root.x * 0.16 + root.z * 0.11);
      gp.x += (gust * 0.16 + sin(uTime * 3.7 + root.x + root.z) * 0.05) * bend;
      gp.z += gust * 0.08 * bend;
      vec2 away = root.xz - uPlayer.xz;
      float dist = length(away);
      float push = (1.0 - smoothstep(0.2, 1.5, dist)) * step(abs(uPlayer.y - root.y), 1.2) * position.y;
      gp.xz += away / (dist + 0.01) * push * 0.6;
      gp.y -= push * 0.45;
      // flatten blades that would otherwise fill the lens
      gp.y = mix(root.y, gp.y, smoothstep(2.0, 5.0, distance(cameraPosition, root)));
      vec4 mvPosition = modelViewMatrix * gp;
      gl_Position = projectionMatrix * mvPosition;`);
    // Blades are lit like the ground beneath them, whichever side faces the camera.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };

  const cells = new Map<string, { m: THREE.Matrix4[]; c: THREE.Color[] }>();
  for (let i = 0; i < count; i++) {
    const a = rand() * TAU, r = Math.sqrt(rand()) * 96, x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    const dense = fbm(x * 0.07 + 31, z * 0.07);
    if (rand() > ss(0.28, 0.6, dense) + 0.12 || trailDist(x, z) < 1.7) continue;
    if (Math.hypot(x - WATER.x, z - WATER.z) < 20 && h < 0.4) continue;
    if (colliders.some((c) => c.top < 90 && Math.hypot(c.x - x, c.z - z) < c.r + 0.1)) continue;
    const key = `${Math.floor(x / 32)},${Math.floor(z / 32)}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { m: [], c: [] }));
    const s = 0.7 + rand() * 0.6;
    cell.m.push(place(x, z, s, s * (0.6 + dense * 0.9), h - 0.04));
    cell.c.push(groundColor(x, z, new THREE.Color()).multiplyScalar(1 + rand() * 0.18));
  }
  for (const { m, c } of cells.values()) {
    const g = instanced(geo, mat, m, c);
    g.receiveShadow = true;
    scene.add(g);
  }
}
