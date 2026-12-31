import * as THREE from 'three';
import { buildWorld, WORLD_RADIUS, WATER_CENTER, WATER_RADIUS } from './world';
import type { World } from './world';
import { createLion } from './lion';
import type { Lion } from './lion';
import { Zebra, Buffalo, Crocodile, Giraffe } from './animals';
import type { Animal } from './animals';
import { createTreasures, animateTreasures } from './treasures';
import type { Treasure } from './treasures';
import { Effects } from './effects';
import { Input } from './input';
import { UI } from './ui';
import type { GamePhase } from './ui';
import { AudioFx } from './audio';

const TOTAL_TREASURES = 12;
const ENERGY_MAX = 100;
const HUNGER_RATE = 1.15;       // energy lost per second
const PLAYER_SPEED = 8.6;
const BERRY_RESTORE = 22;

interface DamageSpec { amount: number; label: string }
const DAMAGE: Record<Animal['kind'], DamageSpec> = {
  zebra: { amount: 10, label: 'Zebra kick! -10' },
  buffalo: { amount: 16, label: 'Buffalo charge! -16' },
  crocodile: { amount: 24, label: 'Crocodile snap! -24' },
  giraffe: { amount: 0, label: '' },
};

function bestKey(): string {
  // Namespace by the app's base path, e.g. /safari/sheru-local/
  return `${window.location.pathname}best-score`;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private world: World;
  private lion: Lion;
  private effects: Effects;
  private input: Input;
  private ui: UI;
  private audio = new AudioFx();

  private animals: Animal[] = [];
  private treasures: Treasure[] = [];
  private treasureGroup: THREE.Group;

  private phase: GamePhase = 'title';
  private pos = new THREE.Vector3(0, 0, 6);
  private vel = new THREE.Vector3();
  private yaw = 0;
  private energy = ENERGY_MAX;
  private score = 0;
  private collected = 0;
  private elapsed = 0;
  private knockback = new THREE.Vector3();
  private shake = 0;
  private stepTimer = 0;
  private camOffset = new THREE.Vector3(0, 22.5, 16.5);
  private lookTarget = new THREE.Vector3();
  private clock = new THREE.Clock();

  constructor() {
    const canvas = document.getElementById('scene') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
    this.scene.background = new THREE.Color(0xffd9a0);
    this.scene.fog = new THREE.Fog(0xffd9a0, 70, 190);

    // ---- Lighting: warm golden-hour savanna ----
    const hemi = new THREE.HemisphereLight(0xfff0cf, 0x9a7844, 0.9);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffe6b8, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -38;
    this.sun.shadow.camera.right = 38;
    this.sun.shadow.camera.top = 38;
    this.sun.shadow.camera.bottom = -38;
    this.sun.shadow.camera.far = 130;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);

    // A big soft "sun" disc near the horizon for atmosphere.
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(9, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe9b0, fog: false })
    );
    sunDisc.position.set(-110, 34, -130);
    this.scene.add(sunDisc);

    // A few drifting clouds.
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfff6e6, transparent: true, opacity: 0.85, fog: false });
    for (let i = 0; i < 7; i++) {
      const cloud = new THREE.Group();
      const n = 3 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(4 + Math.random() * 3, 8, 6), cloudMat);
        puff.position.set(j * 5 - n * 2, Math.random() * 2, Math.random() * 3);
        puff.scale.y = 0.55;
        cloud.add(puff);
      }
      cloud.position.set((Math.random() - 0.5) * 320, 46 + Math.random() * 18, (Math.random() - 0.5) * 320);
      this.scene.add(cloud);
    }

    // ---- Content ----
    this.world = buildWorld();
    this.scene.add(this.world.group);

    ({ group: this.treasureGroup, treasures: this.treasures } = createTreasures());
    this.scene.add(this.treasureGroup);

    this.lion = createLion();
    this.lion.group.position.copy(this.pos);
    this.scene.add(this.lion.group);

    // Animals: 3 zebras, 2 buffalo, 1 giraffe, 1 crocodile at the waterhole.
    const spawn = (a: Animal, x: number, z: number) => {
      a.pos.set(x, z);
      a.group.position.set(x, 0, z);
      this.scene.add(a.group);
      this.animals.push(a);
    };
    spawn(new Zebra(14, -18), 14, -18);
    spawn(new Zebra(-20, -10), -20, -10);
    spawn(new Zebra(8, 22), 8, 22);
    spawn(new Buffalo(30, 8), 30, 8);
    spawn(new Buffalo(-12, 38), -12, 38);
    spawn(new Giraffe(-38, -28), -38, -28);
    // The crocodile places itself on the waterhole shore in its constructor.
    const croc = new Crocodile();
    this.scene.add(croc.group);
    this.animals.push(croc);

    this.effects = new Effects(this.scene);
    this.input = new Input(document.getElementById('joystick')!, document.getElementById('joystick-knob')!);
    this.input.onFirstMove = () => this.audio.unlock();
    this.ui = new UI({
      onStart: () => this.start(),
      onRestart: () => this.start(),
      onToggleMute: () => { this.audio.setMuted(!this.audio.muted); return this.audio.muted; },
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();

    const best = this.loadBest();
    this.ui.showTitle(best);
    this.renderer.setAnimationLoop(() => this.frame());
    // ?autostart jumps straight into the game; ?debug exposes the instance (used for testing).
    const params = new URLSearchParams(window.location.search);
    if (params.has('autostart')) this.start();
    if (params.has('debug')) (window as unknown as { __sheru?: Game }).__sheru = this;
  }

  private loadBest(): number | null {
    try {
      const v = localStorage.getItem(bestKey());
      return v == null ? null : Number(v);
    } catch { return null; }
  }

  private saveBest(score: number) {
    try {
      const cur = this.loadBest();
      if (cur == null || score > cur) localStorage.setItem(bestKey(), String(score));
    } catch { /* ignore */ }
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Pull the camera back a little on tall/narrow (mobile portrait) screens.
    this.camera.fov = h > w ? 58 : 50;
    this.camera.updateProjectionMatrix();
  }

  private start() {
    this.audio.unlock();
    this.phase = 'playing';
    this.pos.set(0, 0, 6);
    this.vel.set(0, 0, 0);
    this.knockback.set(0, 0, 0);
    this.yaw = 0; // face the camera on spawn
    this.energy = ENERGY_MAX;
    this.score = 0;
    this.collected = 0;
    this.elapsed = 0;
    for (const tr of this.treasures) {
      tr.collected = false;
      tr.group.visible = true;
    }
    for (const b of this.world.bushes) {
      b.taken = false;
      b.berries.visible = true;
    }
    for (const a of this.animals) a.cooldown = 0;
    this.ui.startGame(TOTAL_TREASURES);
    this.ui.toast('Find all 12 treasures!');
  }

  private end(won: boolean) {
    this.phase = won ? 'won' : 'lost';
    if (won) {
      const timeBonus = Math.max(0, Math.round(2400 - this.elapsed * 6));
      const energyBonus = Math.round(this.energy * 8);
      this.score += timeBonus + energyBonus;
      this.audio.win();
    } else {
      this.audio.lose();
    }
    this.saveBest(this.score);
    const best = this.loadBest();
    setTimeout(() => this.ui.endGame(won, this.score, this.collected, TOTAL_TREASURES, this.elapsed, best), won ? 900 : 600);
  }

  // ================= game loop =================

  private frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    this.world.update(t);
    animateTreasures(this.treasures, t);

    if (this.phase === 'playing') {
      this.updatePlayer(dt, t);
      this.checkPickups();
      this.checkAnimalHits();
      this.elapsed += dt;
      this.energy -= HUNGER_RATE * dt;
      this.ui.setEnergy(this.energy);
      this.ui.setTimer(this.elapsed);
      if (this.energy <= 0) {
        this.energy = 0;
        this.ui.setEnergy(0);
        this.end(false);
      }
    }

    for (const a of this.animals) a.update(t, dt, this.pos);
    this.lion.update(t, dt, Math.min(1, this.vel.length() / PLAYER_SPEED));
    this.effects.update(dt);
    this.updateCamera(t, dt);

    // Sun & its shadow box follow the player for crisp local shadows.
    this.sun.position.set(this.pos.x + 22, 34, this.pos.z + 14);
    this.sun.target.position.set(this.pos.x, 0, this.pos.z);

    this.renderer.render(this.scene, this.camera);
  }

  private updatePlayer(dt: number, t: number) {
    this.input.poll();
    const dirX = this.input.dir.x;
    const dirZ = this.input.dir.z;
    const inWater =
      Math.hypot(this.pos.x - WATER_CENTER.x, this.pos.y - WATER_CENTER.y) < WATER_RADIUS;
    const speed = PLAYER_SPEED * (inWater ? 0.6 : 1);

    const targetVX = dirX * speed;
    const targetVZ = dirZ * speed;
    const accel = 1 - Math.exp(-dt * 10);
    this.vel.x += (targetVX - this.vel.x) * accel;
    this.vel.z += (targetVZ - this.vel.z) * accel;

    // Knockback decays quickly.
    this.knockback.multiplyScalar(Math.exp(-dt * 5));

    this.pos.x += (this.vel.x + this.knockback.x) * dt;
    this.pos.z += (this.vel.z + this.knockback.z) * dt;

    // Obstacles: push Sheru out of trees & rocks.
    for (const ob of this.world.obstacles) {
      const dx = this.pos.x - ob.pos.x;
      const dz = this.pos.z - ob.pos.y;
      const d = Math.hypot(dx, dz);
      const min = ob.radius + 0.7;
      if (d < min && d > 0.001) {
        this.pos.x = ob.pos.x + (dx / d) * min;
        this.pos.z = ob.pos.y + (dz / d) * min;
      }
    }

    // World bounds.
    const cr = Math.hypot(this.pos.x, this.pos.z);
    const maxR = WORLD_RADIUS - 2;
    if (cr > maxR) {
      this.pos.x *= maxR / cr;
      this.pos.z *= maxR / cr;
    }

    // Face movement direction.
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (hSpeed > 0.5) {
      const targetYaw = Math.atan2(this.vel.x, this.vel.z);
      let d = targetYaw - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * 10);
    }
    this.lion.group.position.set(this.pos.x, 0, this.pos.z);
    this.lion.group.rotation.y = this.yaw;

    // Footstep dust + ripples.
    this.stepTimer -= dt;
    if (hSpeed > 3 && this.stepTimer <= 0) {
      this.stepTimer = 0.32;
      const foot = new THREE.Vector3(this.pos.x, 0.15, this.pos.z);
      if (inWater) {
        this.effects.burst(foot, 0x9fd4e8, 5, { speed: 1.6, up: 2.4, life: 0.45, gravity: 10, scale: 0.7 });
        this.audio.step();
      } else {
        this.effects.burst(foot, 0xd9b877, 4, { speed: 1.4, up: 1.8, life: 0.5, gravity: 9, scale: 0.55 });
      }
    }
    void t;
  }

  private checkPickups() {
    // Treasures
    for (const tr of this.treasures) {
      if (tr.collected) continue;
      const d = Math.hypot(this.pos.x - tr.pos.x, this.pos.z - tr.pos.y);
      if (d < 1.5) {
        tr.collected = true;
        tr.group.visible = false;
        this.collected++;
        this.score += 100;
        this.ui.setScore(this.score);
        this.ui.setTreasures(this.collected, TOTAL_TREASURES);
        this.effects.burst(tr.group.position, 0xffd166, 16, { speed: 4.5, up: 5, life: 0.9 });
        this.effects.burst(tr.group.position, 0xfff6e3, 8, { speed: 2.5, up: 6, life: 1.1, scale: 0.7 });
        this.audio.treasure();
        this.ui.toast(this.collected === TOTAL_TREASURES ? 'All treasures found!' : `Treasure ${this.collected} / ${TOTAL_TREASURES}! +100`);
        if (this.collected >= TOTAL_TREASURES) {
          this.effects.burst(new THREE.Vector3(this.pos.x, 1.5, this.pos.z), 0xffd166, 30, { speed: 6, up: 8, life: 1.4 });
          this.end(true);
          return;
        }
      }
    }
    // Berry bushes
    for (const b of this.world.bushes) {
      if (b.taken) continue;
      const dd = Math.hypot(this.pos.x - b.pos.x, this.pos.z - b.pos.y);
      if (dd < 1.7 && this.energy < ENERGY_MAX - 5) {
        b.taken = true;
        b.berries.visible = false;
        this.energy = Math.min(ENERGY_MAX, this.energy + BERRY_RESTORE);
        this.score += 20;
        this.ui.setEnergy(this.energy);
        this.ui.setScore(this.score);
        this.effects.burst(new THREE.Vector3(b.pos.x, 1, b.pos.y), 0xd63b5f, 10, { speed: 3, up: 4, life: 0.7 });
        this.effects.burst(new THREE.Vector3(b.pos.x, 1, b.pos.y), 0x7bd957, 8, { speed: 2.5, up: 4, life: 0.7, scale: 0.8 });
        this.audio.berry();
        this.ui.toast(`Yummy berries! +${BERRY_RESTORE} energy`);
      }
    }
  }

  private checkAnimalHits() {
    for (const a of this.animals) {
      if (a.cooldown > 0) continue;
      const spec = DAMAGE[a.kind];
      const d = Math.hypot(this.pos.x - a.pos.x, this.pos.z - a.pos.y);
      if (d < a.radius + 0.75) {
        a.react(this.pos);
        a.cooldown = a.kind === 'crocodile' ? 2.6 : 2.0;
        if (spec.amount > 0) {
          this.energy -= spec.amount;
          this.ui.setEnergy(this.energy);
          // Knock Sheru away from the animal.
          const dx = this.pos.x - a.pos.x;
          const dz = this.pos.z - a.pos.y;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          this.knockback.set((dx / len) * 16, 0, (dz / len) * 16);
          this.lion.setMood('hurt');
          this.effects.burst(new THREE.Vector3(this.pos.x, 1.2, this.pos.z), 0xe05d3a, 12, { speed: 4, up: 4, life: 0.6 });
          this.ui.damageFlash();
          this.ui.toast(spec.label);
          this.audio.hurt();
          this.shake = 0.45;
        } else {
          // Gentle nudge from the giraffe.
          const dx = this.pos.x - a.pos.x;
          const dz = this.pos.z - a.pos.y;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          this.knockback.set((dx / len) * 6, 0, (dz / len) * 6);
        }
      }
    }
  }

  private updateCamera(t: number, dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    if (this.phase === 'title') {
      // Slow cinematic orbit around Sheru on the title screen.
      const a = t * 0.22;
      this.camera.position.set(Math.cos(a) * 13, 7.5, Math.sin(a) * 13 + 6);
      this.lookTarget.set(0, 1.6, 6);
      this.camera.lookAt(this.lookTarget);
      return;
    }
    const desired = new THREE.Vector3(
      this.pos.x + this.camOffset.x,
      this.camOffset.y,
      this.pos.z + this.camOffset.z
    );
    const lerp = 1 - Math.exp(-dt * 5);
    this.camera.position.lerp(desired, lerp);
    if (this.shake > 0) {
      const s = this.shake * 0.7;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }
    this.lookTarget.set(this.pos.x, 1.2, this.pos.z);
    this.camera.lookAt(this.lookTarget);
  }
}
