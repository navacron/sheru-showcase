import * as THREE from 'three';

export const WORLD_RADIUS = 58;
export const WATER_CENTER = new THREE.Vector2(-34, 30);
export const WATER_RADIUS = 11;

export interface TreeObstacle { pos: THREE.Vector2; radius: number }
export interface BerryBush { mesh: THREE.Group; berries: THREE.Group; taken: boolean; pos: THREE.Vector2 }

/** Deterministic pseudo-random so the savanna layout is stable. */
function makeRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function inWater(x: number, z: number, pad = 3): boolean {
  const dx = x - WATER_CENTER.x;
  const dz = z - WATER_CENTER.y;
  return dx * dx + dz * dz < (WATER_RADIUS + pad) * (WATER_RADIUS + pad);
}

function scatter(rng: () => number, count: number, minR: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  let guard = 0;
  while (pts.length < count && guard++ < count * 60) {
    const a = rng() * Math.PI * 2;
    const r = minR + Math.sqrt(rng()) * (WORLD_RADIUS - 4 - minR);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (inWater(x, z)) continue;
    pts.push(new THREE.Vector2(x, z));
  }
  return pts;
}

function makeAcacia(rng: () => number, scale: number): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5e8c3a, roughness: 1, flatShading: true });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.42 * scale, 3.4 * scale, 5), trunkMat);
  trunk.position.y = 1.7 * scale;
  trunk.rotation.z = (rng() - 0.5) * 0.25;
  trunk.castShadow = true;
  tree.add(trunk);

  // Acacia's signature flat, spreading crown: stacked squashed discs.
  const crownMat = rng() > 0.5 ? leafMat : new THREE.MeshStandardMaterial({ color: 0x74a343, roughness: 1, flatShading: true });
  const tiers = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < tiers; i++) {
    const w = (2.6 - i * 0.6) * scale * (0.9 + rng() * 0.3);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(w, w * 0.75, 0.55 * scale, 7), crownMat);
    crown.position.set((rng() - 0.5) * 0.8 * scale, (3.3 + i * 0.5) * scale, (rng() - 0.5) * 0.8 * scale);
    crown.castShadow = true;
    tree.add(crown);
  }
  return tree;
}

function makeRock(rng: () => number, s: number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x8d8272, roughness: 1, flatShading: true,
  });
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat);
  rock.scale.set(1, 0.65 + rng() * 0.4, 0.8 + rng() * 0.4);
  rock.rotation.y = rng() * Math.PI;
  rock.castShadow = true;
  rock.receiveShadow = true;
  return rock;
}

const grassBladeGeo = new THREE.ConeGeometry(0.06, 0.9, 3);
const grassBladeMat = new THREE.MeshStandardMaterial({ color: 0xc9b458, roughness: 1, flatShading: true });
const grassBladeMatGreen = new THREE.MeshStandardMaterial({ color: 0x86a83e, roughness: 1, flatShading: true });

function makeGrassTuft(rng: () => number): THREE.Group {
  const tuft = new THREE.Group();
  const blades = 4 + Math.floor(rng() * 3);
  for (let i = 0; i < blades; i++) {
    const blade = new THREE.Mesh(grassBladeGeo, rng() > 0.5 ? grassBladeMat : grassBladeMatGreen);
    const a = rng() * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.25, 0.4, Math.sin(a) * 0.25);
    blade.rotation.set((rng() - 0.5) * 0.5, rng() * Math.PI, (rng() - 0.5) * 0.5);
    blade.scale.setScalar(0.7 + rng() * 0.7);
    tuft.add(blade);
  }
  return tuft;
}

function makeBerryBush(rng: () => number): BerryBush {
  const bush = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7031, roughness: 1, flatShading: true });
  for (let i = 0; i < 3; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85 - i * 0.15, 0), leafMat);
    blob.position.set((rng() - 0.5) * 0.7, 0.6 + rng() * 0.35, (rng() - 0.5) * 0.7);
    blob.castShadow = true;
    bush.add(blob);
  }
  const berries = new THREE.Group();
  const berryMat = new THREE.MeshStandardMaterial({ color: 0xd63b5f, roughness: 0.5, flatShading: true, emissive: 0x571022 });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), berryMat);
    const a = rng() * Math.PI * 2;
    const r = 0.55 + rng() * 0.3;
    b.position.set(Math.cos(a) * r, 0.75 + rng() * 0.5, Math.sin(a) * r);
    berries.add(b);
  }
  bush.add(berries);
  return { mesh: bush, berries, taken: false, pos: new THREE.Vector2() };
}

export interface World {
  group: THREE.Group;
  obstacles: TreeObstacle[];
  bushes: BerryBush[];
  water: THREE.Mesh;
  update(t: number): void;
}

export function buildWorld(): World {
  const rng = makeRng(20241231);
  const group = new THREE.Group();
  const obstacles: TreeObstacle[] = [];

  // ---- Ground: warm sand with gentle vertex-color patches ----
  const groundGeo = new THREE.CircleGeometry(WORLD_RADIUS + 14, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const gColors: number[] = [];
  const sand = new THREE.Color(0xd9b877);
  const dry = new THREE.Color(0xc7a35f);
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const patch = (Math.sin(x * 0.16) + Math.cos(z * 0.13) + Math.sin((x + z) * 0.07)) * 0.25 + 0.5;
    const c = dry.clone().lerp(sand, Math.min(1, Math.max(0, patch)));
    gColors.push(c.r, c.g, c.b);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(gColors, 3));
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  );
  ground.receiveShadow = true;
  group.add(ground);

  // Distant plateau ring so the horizon doesn't look cut off.
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(WORLD_RADIUS + 13, 2.4, 6, 48),
    new THREE.MeshStandardMaterial({ color: 0xb08c50, roughness: 1, flatShading: true })
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = -0.6;
  group.add(rim);

  // ---- Waterhole ----
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(WATER_RADIUS, 28),
    new THREE.MeshStandardMaterial({
      color: 0x3f8fa8, roughness: 0.15, metalness: 0.1,
      transparent: true, opacity: 0.92,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(WATER_CENTER.x, 0.06, WATER_CENTER.y);
  water.receiveShadow = true;
  group.add(water);

  const mud = new THREE.Mesh(
    new THREE.RingGeometry(WATER_RADIUS, WATER_RADIUS + 1.6, 28),
    new THREE.MeshStandardMaterial({ color: 0x8a6b45, roughness: 1 })
  );
  mud.rotation.x = -Math.PI / 2;
  mud.position.set(WATER_CENTER.x, 0.045, WATER_CENTER.y);
  group.add(mud);

  // ---- Trees ----
  const treeSpots = scatter(rng, 26, 8);
  for (const p of treeSpots) {
    const s = 0.8 + rng() * 0.8;
    const tree = makeAcacia(rng, s);
    tree.position.set(p.x, 0, p.y);
    tree.rotation.y = rng() * Math.PI * 2;
    group.add(tree);
    obstacles.push({ pos: p.clone(), radius: 0.7 * s });
  }

  // ---- Rocks ----
  for (const p of scatter(rng, 22, 6)) {
    const rock = makeRock(rng, 0.5 + rng() * 1.1);
    rock.position.set(p.x, 0.2, p.y);
    group.add(rock);
    obstacles.push({ pos: p.clone(), radius: 0.9 });
  }

  // ---- Grass tufts (instanced-ish via shared geometry, plain meshes) ----
  for (const p of scatter(rng, 110, 2)) {
    const tuft = makeGrassTuft(rng);
    tuft.position.set(p.x, 0, p.y);
    group.add(tuft);
  }

  // ---- Berry bushes ----
  const bushes: BerryBush[] = [];
  for (const p of scatter(rng, 9, 6)) {
    const bush = makeBerryBush(rng);
    bush.mesh.position.set(p.x, 0, p.y);
    bush.pos.set(p.x, p.y);
    bushes.push(bush);
    group.add(bush.mesh);
  }

  const update = (t: number) => {
    // Gentle shimmer on the water.
    water.position.y = 0.06 + Math.sin(t * 1.3) * 0.02;
  };

  return { group, obstacles, bushes, water, update };
}