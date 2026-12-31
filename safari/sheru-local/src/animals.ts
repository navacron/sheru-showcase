import * as THREE from 'three';
import { WORLD_RADIUS, WATER_CENTER, WATER_RADIUS } from './world';

export type AnimalKind = 'zebra' | 'buffalo' | 'crocodile' | 'giraffe';

export interface Animal {
  kind: AnimalKind;
  group: THREE.Group;
  pos: THREE.Vector2;
  radius: number;
  /** AI + animation. The game checks collisions by distance. */
  update(t: number, dt: number, sheruPos: THREE.Vector3): void;
  /** Knock an animal away after it bumped into Sheru. */
  react(fromPos: THREE.Vector3): void;
  /** Cooldown after a hit so it can't instantly re-hit. */
  cooldown: number;
}

function mat(color: number) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });
}

const F = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Common walking legs for quadrupeds; returns hip pivots. */
function addLegs(root: THREE.Group, legMat: THREE.Material, hoofMat: THREE.Material,
  w: number, h: number, d: number, thick: number, y = 0): THREE.Group[] {
  const geo = F(thick, h, thick);
  geo.translate(0, -h / 2, 0);
  const hoof = F(thick * 1.15, h * 0.18, thick * 1.15);
  const hips: THREE.Group[] = [];
  for (const [x, z] of [[-w, d], [w, d], [-w, -d], [w, -d]] as const) {
    const hip = new THREE.Group();
    hip.position.set(x, h + y, z);
    const leg = new THREE.Mesh(geo, legMat);
    leg.castShadow = true;
    hip.add(leg);
    const foot = new THREE.Mesh(hoof, hoofMat);
    foot.position.y = -h * 0.95;
    hip.add(foot);
    root.add(hip);
    hips.push(hip);
  }
  return hips;
}

class Quadruped implements Animal {
  kind: AnimalKind;
  group = new THREE.Group();
  pos = new THREE.Vector2();
  cooldown = 0;
  radius = 1.1;
  protected hips: THREE.Group[];
  protected home = new THREE.Vector2();
  protected wanderTarget = new THREE.Vector2();
  protected phase = Math.random() * 10;
  protected fleeing = 0;
  protected rest = 0;

  constructor(kind: AnimalKind, x: number, z: number, hips: THREE.Group[], public speed: number) {
    this.kind = kind;
    this.pos.set(x, z);
    this.home.set(x, z);
    this.hips = hips;
    this.group.position.set(x, 0, z);
    this.pickWander();
  }

  protected pickWander() {
    const a = Math.random() * Math.PI * 2;
    const r = 4 + Math.random() * 8;
    this.wanderTarget.set(
      THREE.MathUtils.clamp(this.home.x + Math.cos(a) * r, -WORLD_RADIUS + 3, WORLD_RADIUS - 3),
      THREE.MathUtils.clamp(this.home.y + Math.sin(a) * r, -WORLD_RADIUS + 3, WORLD_RADIUS - 3)
    );
  }

  react(fromPos: THREE.Vector3) {
    this.fleeing = 2.5;
    this.wanderTarget.set(this.pos.x + (this.pos.x - fromPos.x), this.pos.y + (this.pos.y - fromPos.z));
  }

  protected moveToward(target: THREE.Vector2, sp: number, dt: number): boolean {
    const dx = target.x - this.pos.x;
    const dz = target.y - this.pos.y;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.3) { this.pickWander(); return false; }
    const step = Math.min(sp * dt, dist);
    this.pos.x += (dx / dist) * step;
    this.pos.y += (dz / dist) * step;
    // Face movement direction (model faces +Z)
    const targetYaw = Math.atan2(dx, dz);
    let d = targetYaw - this.group.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.group.rotation.y += d * Math.min(1, dt * 6);
    return true;
  }

  protected animateLegs(dt: number, moving: boolean) {
    this.phase += dt * (moving ? 9 : 2);
    const amp = moving ? 0.65 : 0.08;
    const s = Math.sin(this.phase) * amp;
    this.hips[0].rotation.x = s;
    this.hips[3].rotation.x = s;
    this.hips[1].rotation.x = -s;
    this.hips[2].rotation.x = -s;
    this.group.position.set(this.pos.x, 0, this.pos.y);
  }

  update(_t: number, _dt: number, _sheru: THREE.Vector3): void {}
}

/** Zebra: wanders, kicks Sheru when bumped, then flees. */
export class Zebra extends Quadruped {
  radius = 1.1;
  private flashMat: THREE.MeshStandardMaterial;

  constructor(x: number, z: number) {
    const g = new THREE.Group();
    const bodyMat = mat(0xf2f2ee);
    const darkMat = mat(0x2c2c2c);

    const torso = new THREE.Mesh(F(0.8, 0.85, 1.9), bodyMat);
    torso.position.y = 1.35;
    torso.castShadow = true;
    g.add(torso);
    // Stripes
    for (let i = -2; i <= 2; i++) {
      const stripe = new THREE.Mesh(F(0.84, 0.88, 0.14), darkMat);
      stripe.position.set(0, 1.35, i * 0.38);
      g.add(stripe);
    }
    const neck = new THREE.Mesh(F(0.4, 0.75, 0.45), bodyMat);
    neck.position.set(0, 1.95, 0.95);
    neck.rotation.x = 0.5;
    neck.castShadow = true;
    g.add(neck);
    const head = new THREE.Mesh(F(0.42, 0.42, 0.75), bodyMat);
    head.position.set(0, 2.3, 1.3);
    head.castShadow = true;
    g.add(head);
    const muzzle = new THREE.Mesh(F(0.36, 0.3, 0.2), darkMat);
    muzzle.position.set(0, 2.22, 1.7);
    g.add(muzzle);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 4), darkMat);
      ear.position.set(0.15 * s, 2.65, 1.15);
      g.add(ear);
    }
    // Mane crest
    const mane = new THREE.Mesh(F(0.1, 0.35, 0.6), darkMat);
    mane.position.set(0, 2.35, 0.85);
    mane.rotation.x = 0.5;
    g.add(mane);
    // Tail
    const tail = new THREE.Mesh(F(0.08, 0.7, 0.08), darkMat);
    tail.position.set(0, 1.45, -1);
    g.add(tail);

    const hips = addLegs(g, bodyMat, darkMat, 0.26, 0.95, 0.62, 0.16);
    super('zebra', x, z, hips, 2.6);
    this.group.add(g);
    this.flashMat = bodyMat;
  }

  override react(fromPos: THREE.Vector3) {
    super.react(fromPos);
    this.speed = 5.2; // gallop away
  }

  override update(t: number, dt: number, sheru: THREE.Vector3): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.fleeing = Math.max(0, this.fleeing - dt);
    if (this.fleeing <= 0 && this.speed > 2.6) this.speed = 2.6;

    let moving = false;
    if (this.fleeing > 0) {
      moving = this.moveToward(this.wanderTarget, this.speed, dt);
    } else {
      // Occasional pause to graze
      const graze = Math.sin(t * 0.35 + this.phase) > 0.75;
      if (!graze) moving = this.moveToward(this.wanderTarget, this.speed, dt);
      else this.phase += dt * 2;
    }
    this.animateLegs(dt, moving);
  }
}

/** Buffalo: slow wanderer that charges Sheru when he comes close. */
export class Buffalo extends Quadruped {
  kind = 'buffalo' as const;
  radius = 1.4;
  private charging = false;
  private chargeT = 0;

  constructor(x: number, z: number) {
    const g = new THREE.Group();
    const bodyMat = mat(0x4a3527);
    const darkMat = mat(0x2e2018);
    const hornMat = mat(0xd8cbb2);

    const torso = new THREE.Mesh(F(1.15, 1.15, 2.2), bodyMat);
    torso.position.y = 1.5;
    torso.castShadow = true;
    g.add(torso);
    // Hump
    const hump = new THREE.Mesh(F(0.8, 0.5, 0.8), bodyMat);
    hump.position.set(0, 2.2, 0.55);
    g.add(hump);
    const head = new THREE.Mesh(F(0.7, 0.65, 0.8), darkMat);
    head.position.set(0, 1.85, 1.35);
    head.castShadow = true;
    g.add(head);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 5, 8, Math.PI), hornMat);
      horn.position.set(0.4 * s, 2.15, 1.35);
      horn.rotation.z = s * (Math.PI / 2 + 0.4);
      g.add(horn);
      const ear = new THREE.Mesh(F(0.22, 0.12, 0.1), darkMat);
      ear.position.set(0.42 * s, 1.95, 1.25);
      g.add(ear);
    }
    const tail = new THREE.Mesh(F(0.09, 0.8, 0.09), darkMat);
    tail.position.set(0, 1.6, -1.15);
    g.add(tail);

    const hips = addLegs(g, darkMat, darkMat, 0.35, 1.0, 0.7, 0.22);
    super('buffalo', x, z, hips, 2.0);
    this.group.add(g);
  }

  override update(t: number, dt: number, sheru: THREE.Vector3): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.rest = Math.max(0, this.rest - dt);
    const toSheru = new THREE.Vector2(sheru.x - this.pos.x, sheru.z - this.pos.y);
    const dist = toSheru.length();

    let moving = false;
    let speed = this.speed;
    if (this.rest > 0) {
      speed = 0.6; // sullen post-charge graze
    } else if (dist < 15 && this.cooldown <= 0 && this.rest <= 0) {
      this.charging = true;
      this.chargeT = 3.5; // a charge lasts a bounded burst
    }
    if (this.charging && this.cooldown <= 0) {
      speed = 7.4;
      this.chargeT -= dt;
      moving = this.moveToward(new THREE.Vector2(sheru.x, sheru.z), speed, dt);
      if (this.chargeT <= 0 || dist > 24) {
        this.charging = false;
        this.rest = 2.5;
        this.home.copy(this.pos);
        this.pickWander();
      }
    } else {
      this.charging = false;
      moving = this.moveToward(this.wanderTarget, speed, dt);
    }

    this.animateLegs(dt, moving && speed > 1);
  }

  override react(fromPos: THREE.Vector3) {
    super.react(fromPos);
    this.charging = false;
    this.rest = 3.5;
    this.wanderTarget.set(this.pos.x + (this.pos.x - fromPos.x) * 2, this.pos.y + (this.pos.y - fromPos.z) * 2);
  }
}

/** Crocodile: lurks at the waterhole and snaps at anything too close. */
export class Crocodile implements Animal {
  kind: AnimalKind = 'crocodile';
  group = new THREE.Group();
  pos = new THREE.Vector2();
  radius = 1.5;
  cooldown = 0;
  private jaw: THREE.Group;
  private yaw = 0;
  private lunge = 0;

  constructor() {
    const g = new THREE.Group();
    const skinMat = mat(0x5b7a3a);
    const bellyMat = mat(0xa8b878);
    const teethMat = mat(0xf5f0dc);

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 2.2, 3, 8), skinMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.42;
    body.scale.set(1, 1, 0.72);
    body.castShadow = true;
    g.add(body);

    // Back scutes
    for (let i = -3; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 4), skinMat);
      spike.position.set(0, 0.82, i * 0.35);
      g.add(spike);
    }

    // Head + jaw (jaw pivots open)
    const head = new THREE.Group();
    head.position.set(0, 0.42, 1.7);
    g.add(head);
    const skull = new THREE.Mesh(F(0.62, 0.34, 0.9), skinMat);
    skull.position.z = 0.25;
    skull.castShadow = true;
    head.add(skull);
    for (const s of [-1, 1]) {
      const eyeBump = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), skinMat);
      eyeBump.position.set(0.2 * s, 0.22, 0.05);
      head.add(eyeBump);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), mat(0xe8c832));
      eye.position.set(0.2 * s, 0.28, 0.08);
      head.add(eye);
    }
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.08, -0.1);
    head.add(jaw);
    const jawMesh = new THREE.Mesh(F(0.55, 0.16, 1.15), bellyMat);
    jawMesh.position.set(0, 0, 0.55);
    jaw.add(jawMesh);
    for (let i = 0; i < 5; i++) {
      for (const s of [-1, 1]) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), teethMat);
        tooth.position.set(0.26 * s, 0.1, 0.25 + i * 0.2);
        jaw.add(tooth);
      }
    }

    // Tail: tapered segments
    let prev: THREE.Object3D = g;
    let segW = 0.5;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      seg.position.z = i === 0 ? -1.5 : -0.5;
      const m = new THREE.Mesh(F(segW, 0.3, 0.6), skinMat);
      m.position.z = -0.25;
      seg.add(m);
      prev.add(seg);
      prev = seg;
      segW *= 0.7;
    }

    // Stubby legs
    const legMat = mat(0x4a6330);
    for (const [x, z] of [[-0.45, 0.8], [0.45, 0.8], [-0.45, -0.7], [0.45, -0.7]] as const) {
      const leg = new THREE.Mesh(F(0.2, 0.35, 0.24), legMat);
      leg.position.set(x, 0.18, z);
      g.add(leg);
    }

    this.jaw = jaw;
    this.group.add(g);

    // Patrol point on the shore of the waterhole.
    const a = Math.PI * 0.75;
    this.pos.set(WATER_CENTER.x + Math.cos(a) * (WATER_RADIUS + 2.5), WATER_CENTER.y + Math.sin(a) * (WATER_RADIUS + 2.5));
    this.yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
    this.group.position.set(this.pos.x, 0, this.pos.y);
    this.group.rotation.y = this.yaw;
  }

  react(fromPos: THREE.Vector3): void {
    this.lunge = 0;
    this.cooldown = 3;
    // Slither back into the shallows.
    this.pos.set(
      this.pos.x + (this.pos.x - fromPos.x) * 0.6,
      this.pos.y + (this.pos.y - fromPos.z) * 0.6
    );
    const cl = Math.hypot(this.pos.x, this.pos.y);
    if (cl > WORLD_RADIUS - 3) this.pos.multiplyScalar((WORLD_RADIUS - 3) / cl);
  }

  update(t: number, dt: number, sheru: THREE.Vector3): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const toSheru = new THREE.Vector2(sheru.x - this.pos.x, sheru.z - this.pos.y);
    const dist = toSheru.length();
    const nearWater = Math.hypot(this.pos.x - WATER_CENTER.x, this.pos.y - WATER_CENTER.y) < WATER_RADIUS + 5;

    if (this.lunge > 0) {
      // Snap forward then recoil.
      this.lunge -= dt;
      const open = this.lunge > 0.25 ? 1 : Math.max(0, this.lunge / 0.25);
      this.jaw.rotation.x = open * 0.8;
      this.group.position.set(this.pos.x, -open * 0.15, this.pos.y);
      return;
    }
    this.jaw.rotation.x = Math.max(0, Math.sin(t * 1.1) > 0.96 ? 0.5 : 0);

    // Slowly turn to face Sheru when he is in the ambush zone, else patrol.
    let targetYaw = this.yaw + Math.sin(t * 0.4) * 0.15;
    let speed = 0.9;
    if (dist < 7 && nearWater && this.cooldown <= 0) {
      targetYaw = Math.atan2(toSheru.x, toSheru.y);
      speed = 2.6;
      if (dist < 2.6) {
        this.lunge = 0.5;
        return;
      }
    }
    let d = targetYaw - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, dt * 2.5);
    this.pos.x += Math.sin(this.yaw) * speed * dt;
    this.pos.y += Math.cos(this.yaw) * speed * dt;
    // Stay near the waterhole.
    const dw = Math.hypot(this.pos.x - WATER_CENTER.x, this.pos.y - WATER_CENTER.y);
    if (dw > WATER_RADIUS + 6) {
      const back = Math.atan2(WATER_CENTER.x - this.pos.x, WATER_CENTER.y - this.pos.y);
      this.yaw += (((back - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 3);
    }
    this.group.position.set(this.pos.x, 0, this.pos.y);
    this.group.rotation.y = this.yaw;
  }
}

/** Giraffe: gentle ambient giant that strolls between the trees. */
export class Giraffe extends Quadruped {
  radius = 1.5;

  constructor(x: number, z: number) {
    const g = new THREE.Group();
    const skinMat = mat(0xe0b464);
    const spotMat = mat(0x8a5a2b);
    const hoofMat = mat(0x3c2a1a);

    const torso = new THREE.Mesh(F(0.9, 1.0, 2.0), skinMat);
    torso.position.y = 2.6;
    torso.castShadow = true;
    g.add(torso);
    // Patches
    for (let i = 0; i < 7; i++) {
      const patch = new THREE.Mesh(F(0.94, 0.3, 0.4), spotMat);
      patch.position.set(0, 2.3 + (i % 3) * 0.3, -0.7 + (i % 4) * 0.45);
      g.add(patch);
    }
    // Long neck
    const neck = new THREE.Mesh(F(0.42, 2.4, 0.42), skinMat);
    neck.position.set(0, 4.1, 1.05);
    neck.rotation.x = 0.35;
    neck.castShadow = true;
    g.add(neck);
    const head = new THREE.Mesh(F(0.4, 0.4, 0.8), skinMat);
    head.position.set(0, 5.15, 1.55);
    head.castShadow = true;
    g.add(head);
    const snout = new THREE.Mesh(F(0.3, 0.26, 0.25), spotMat);
    snout.position.set(0, 5.08, 2.0);
    g.add(snout);
    for (const s of [-1, 1]) {
      const ossicone = new THREE.Mesh(F(0.09, 0.3, 0.09), spotMat);
      ossicone.position.set(0.14 * s, 5.5, 1.4);
      g.add(ossicone);
      const ear = new THREE.Mesh(F(0.26, 0.1, 0.14), skinMat);
      ear.position.set(0.3 * s, 5.35, 1.45);
      g.add(ear);
    }
    const tail = new THREE.Mesh(F(0.09, 1.0, 0.09), spotMat);
    tail.position.set(0, 2.4, -1.05);
    g.add(tail);

    const hips = addLegs(g, skinMat, hoofMat, 0.3, 2.1, 0.7, 0.2);
    super('giraffe', x, z, hips, 1.2);
    this.group.add(g);
  }

  override update(t: number, dt: number, _sheru: THREE.Vector3): void {
    // Graze cycle: long pauses nibbling treetops, then a slow stroll.
    const strolling = Math.sin(t * 0.25 + this.phase) > -0.2;
    const moving = strolling ? this.moveToward(this.wanderTarget, this.speed, dt) : false;
    // Neck sway while grazing
    this.group.children[0].rotation.z = strolling ? 0 : Math.sin(t * 0.8) * 0.08;
    this.animateLegs(dt, moving);
  }
}
