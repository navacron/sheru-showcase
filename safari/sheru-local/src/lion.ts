import * as THREE from 'three';

export interface Lion {
  group: THREE.Group;
  /** Advance walk/tail animations. speed01 = current speed as 0..1. */
  update(t: number, dt: number, speed01: number): void;
  setMood(mood: 'happy' | 'hurt'): void;
}

const FUR = 0xe8a33d;
const FUR_DARK = 0xc9822e;
const CREAM = 0xf7e3c0;
const MANE = 0xb5651d;

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...opts });
}

/**
 * Sheru — a chunky, expressive low-poly lion cub.
 * Faces +Z direction (matches yaw=0 forward convention).
 */
export function createLion(): Lion {
  const group = new THREE.Group();
  const body = new THREE.Group(); // everything that bobs while walking
  group.add(body);

  const furMat = mat(FUR);
  const furDarkMat = mat(FUR_DARK);
  const creamMat = mat(CREAM);

  // ---- Torso ----
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 0.75, 3, 8), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.95;
  torso.castShadow = true;
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.6, 3, 8), creamMat);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, 0.78, 0);
  body.add(belly);

  // ---- Head ----
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0.78);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), furMat);
  skull.scale.set(1, 0.95, 0.95);
  skull.castShadow = true;
  head.add(skull);

  // Little cub mane — a shaggy collar, not a full lion's mane.
  const maneMat = mat(MANE);
  const mane = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.16, 6, 10), maneMat);
  mane.position.set(0, -0.18, -0.25);
  mane.rotation.x = 0.35;
  head.add(mane);

  // Muzzle
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), creamMat);
  muzzle.scale.set(1.25, 0.8, 0.9);
  muzzle.position.set(0, -0.14, 0.42);
  head.add(muzzle);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(0x6b3a2a));
  nose.position.set(0, -0.05, 0.66);
  head.add(nose);

  // Eyes (big and cute)
  const eyeWhite = mat(0xffffff, { roughness: 0.3 });
  const pupilMat = mat(0x2b1a10, { roughness: 0.2 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), eyeWhite);
    eye.position.set(0.22 * side, 0.1, 0.44);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), pupilMat);
    pupil.position.set(0.23 * side, 0.1, 0.53);
    head.add(pupil);
    // Sparkle
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), eyeWhite);
    spark.position.set(0.2 * side, 0.15, 0.56);
    head.add(spark);
  }

  // Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), furDarkMat);
    ear.scale.set(1, 1.1, 0.5);
    ear.position.set(0.34 * side, 0.45, -0.05);
    ear.castShadow = true;
    head.add(ear);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(0xf2b8a0));
    inner.scale.set(1, 1.1, 0.4);
    inner.position.set(0.34 * side, 0.45, 0.03);
    head.add(inner);
  }

  // ---- Legs (pivot at hip so they can swing) ----
  const legs: THREE.Group[] = [];
  const legGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.72, 6);
  legGeo.translate(0, -0.36, 0);
  const pawGeo = new THREE.SphereGeometry(0.19, 8, 6);
  const offsets: [number, number][] = [
    [-0.32, 0.42], [0.32, 0.42], [-0.32, -0.42], [0.32, -0.42],
  ];
  for (const [x, z] of offsets) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.78, z);
    const leg = new THREE.Mesh(legGeo, furMat);
    leg.castShadow = true;
    hip.add(leg);
    const paw = new THREE.Mesh(pawGeo, creamMat);
    paw.position.y = -0.68;
    hip.add(paw);
    body.add(hip);
    legs.push(hip);
  }

  // ---- Tail ----
  const tail = new THREE.Group();
  tail.position.set(0, 1.15, -0.72);
  const tailBone = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.7, 5), furMat);
  tailBone.position.y = 0.3;
  tail.add(tailBone);
  const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), maneMat);
  tailTuft.position.y = 0.72;
  tail.add(tailTuft);
  tail.rotation.x = -0.9;
  body.add(tail);

  // ---- Animation state ----
  let walkPhase = 0;
  let hurtUntil = 0;
  let hurtRequested = false;

  const update = (t: number, dt: number, speed01: number) => {
    if (hurtRequested) { hurtUntil = t + 0.5; hurtRequested = false; }
    walkPhase += dt * (6 + speed01 * 9);
    const swing = Math.sin(walkPhase) * (0.12 + speed01 * 0.75);

    // Diagonal gait: FL+BR vs FR+BL
    legs[0].rotation.x = swing;
    legs[3].rotation.x = swing;
    legs[1].rotation.x = -swing;
    legs[2].rotation.x = -swing;

    // Body bob & breathing
    const bob = Math.abs(Math.sin(walkPhase)) * 0.09 * speed01 + Math.sin(t * 2.2) * 0.02;
    body.position.y = bob;
    body.rotation.z = Math.sin(walkPhase) * 0.03 * speed01;
    body.rotation.x = Math.sin(walkPhase * 2) * 0.02 * speed01;

    // Head: slight counter-bob, curious tilt when idle
    head.rotation.z = Math.sin(t * 0.9) * 0.06 * (1 - speed01);
    head.position.y = 1.62 + Math.sin(walkPhase * 2 + 0.4) * 0.03;

    // Tail wag — faster when moving
    tail.rotation.y = Math.sin(t * (2 + speed01 * 8)) * (0.25 + speed01 * 0.35);
    tail.rotation.x = -0.9 + Math.sin(t * 1.4) * 0.08;

    // Squash flash when hurt
    if (t < hurtUntil) {
      const s = 1 + Math.sin((hurtUntil - t) * 25) * 0.08;
      body.scale.set(s, 2 - s, s);
    } else {
      body.scale.setScalar(1);
    }
  };

  const setMood = (mood: 'happy' | 'hurt') => {
    if (mood === 'hurt') hurtRequested = true;
  };

  return { group, update, setMood };
}