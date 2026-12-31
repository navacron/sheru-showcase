import * as THREE from 'three';
import { WORLD_RADIUS, WATER_CENTER, WATER_RADIUS } from './world';

export interface Treasure {
  group: THREE.Group;
  pos: THREE.Vector2;
  collected: boolean;
}

/** 12 golden treasures hidden around the savanna. */
export function createTreasures(): { group: THREE.Group; treasures: Treasure[] } {
  const group = new THREE.Group();
  const treasures: Treasure[] = [];

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd166, metalness: 0.6, roughness: 0.25,
    emissive: 0x7a5200, emissiveIntensity: 0.5, flatShading: true,
  });
  const gemMats = [0x59d98e, 0x5ab4e8, 0xe86ab4].map((c) =>
    new THREE.MeshStandardMaterial({
      color: c, metalness: 0.3, roughness: 0.15,
      emissive: c, emissiveIntensity: 0.25, flatShading: true,
    })
  );
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.3 });

  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 2) * 0.35;
    const r = i % 3 === 0 ? 16 + (i % 4) * 9 : 26 + (i % 5) * 6;
    let x = Math.cos(a) * r;
    let z = Math.sin(a) * r;
    // Nudge out of the waterhole.
    const dw = Math.hypot(x - WATER_CENTER.x, z - WATER_CENTER.y);
    if (dw < WATER_RADIUS + 4) {
      const k = (WATER_RADIUS + 5) / Math.max(0.01, dw);
      x = WATER_CENTER.x + (x - WATER_CENTER.x) * k;
      z = WATER_CENTER.y + (z - WATER_CENTER.y) * k;
    }
    const cr = Math.hypot(x, z);
    if (cr > WORLD_RADIUS - 5) { x *= (WORLD_RADIUS - 6) / cr; z *= (WORLD_RADIUS - 6) / cr; }

    const item = new THREE.Group();
    if (i % 4 === 3) {
      // A tiny golden crown for variety.
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 8, 1, true), goldMat);
      item.add(band);
      for (let s = 0; s < 5; s++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 4), goldMat);
        const sa = (s / 5) * Math.PI * 2;
        spike.position.set(Math.cos(sa) * 0.42, 0.3, Math.sin(sa) * 0.42);
        item.add(spike);
      }
    } else {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), i % 2 ? goldMat : gemMats[i % 3]);
      gem.scale.y = 1.3;
      item.add(gem);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 5, 14), goldMat);
      ring.rotation.x = Math.PI / 2;
      item.add(ring);
    }
    item.add(new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), glowMat));

    item.position.set(x, 1.1, z);
    group.add(item);
    treasures.push({ group: item, pos: new THREE.Vector2(x, z), collected: false });
  }

  return { group, treasures };
}

/** Spin & bob animation for uncollected treasures. */
export function animateTreasures(treasures: Treasure[], t: number) {
  treasures.forEach((tr, i) => {
    if (tr.collected) return;
    tr.group.rotation.y = t * 1.6 + i;
    tr.group.position.y = 1.1 + Math.sin(t * 2 + i * 1.7) * 0.18;
  });
}