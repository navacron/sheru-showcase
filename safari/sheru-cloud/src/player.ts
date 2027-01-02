import * as THREE from 'three';
import { Sheru } from './sheru';
import { BOUND, type Collider, colliders, height, WATER } from './terrain';
import { angleDelta, clamp, damp } from './util';

export const WALK = 6.6, RUN = 11;
const GRAVITY = 25, JUMP = 11.2, RADIUS = 0.45;

export interface Move { x: number; z: number; run: boolean }

/** Movement, jumping, rock-hopping and swimming. */
export class Player {
  cub = new Sheru();
  pos = this.cub.root.position;
  vel = new THREE.Vector3();
  heading = 0;
  grounded = true;
  swim = false;
  /** Fall speed of the landing that happened this frame, else 0. */
  landed = 0;
  private coyote = 0;
  private buffer = 0;
  private turn = 0;

  reset(x: number, z: number, heading: number) {
    this.pos.set(x, height(x, z), z);
    this.vel.set(0, 0, 0);
    this.heading = this.cub.root.rotation.y = heading;
    this.grounded = true;
    this.swim = false;
    this.cub.sitting = this.cub.sleeping = 0;
    this.cub.mood = 'calm';
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  wantJump() { this.buffer = 0.13; }

  /** Returns true on the frame a jump starts. */
  step(dt: number, move: Move, movers: Collider[]) {
    const p = this.pos, v = this.vel, mag = Math.min(1, Math.hypot(move.x, move.z));
    const top = (move.run ? RUN : WALK) * (this.swim ? 0.62 : 1) * mag, k = damp(this.grounded ? 11 : 4.5, dt);
    v.x += ((mag ? (move.x / mag) * top : 0) - v.x) * k;
    v.z += ((mag ? (move.z / mag) * top : 0) - v.z) * k;
    let turn = 0;
    if (mag > 0.05) {
      const d = angleDelta(this.heading, Math.atan2(move.x, move.z));
      this.heading += d * damp(13, dt);
      turn = clamp(d * 1.6, -1, 1);
    }
    this.turn = turn;

    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    this.buffer -= dt;
    let jumped = false;
    if (this.buffer > 0 && this.coyote > 0) {
      v.y = JUMP * (this.swim ? 0.85 : 1);
      this.buffer = this.coyote = 0;
      this.grounded = false;
      jumped = true;
      this.cub.hop();
    }
    const before = p.y;
    v.y -= GRAVITY * dt;
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;

    const r = Math.hypot(p.x, p.z);
    if (r > BOUND) { p.x *= BOUND / r; p.z *= BOUND / r; }

    const wet = Math.hypot(p.x - WATER.x, p.z - WATER.z) < 18;
    let floor = height(p.x, p.z);
    this.swim = false;
    if (wet && floor < -0.62) { floor = -0.62; this.swim = true; }
    const feet = Math.max(before, p.y);
    const solve = (c: Collider) => {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d >= c.r + RADIUS) return;
      if (feet >= c.top - 0.4) {
        if (d < c.r + 0.2) floor = Math.max(floor, c.top);
      } else if (p.y + 1.3 > c.bottom) {
        const n = (c.r + RADIUS) / (d || 1);
        p.x = c.x + (dx || 1) * n;
        p.z = c.z + dz * n;
      }
    };
    colliders.forEach(solve);
    movers.forEach(solve);
    if (floor > -0.6) this.swim = false;

    this.landed = 0;
    // keep paws planted when trotting downhill
    const snap = this.grounded && v.y <= 0 ? 0.35 : 0;
    if (p.y <= floor + snap && v.y <= 0) {
      if (!this.grounded) {
        this.landed = -v.y;
        this.cub.land(-v.y);
      }
      p.y = p.y < floor ? p.y + (floor - p.y) * (floor - p.y > 0.6 ? 1 : damp(30, dt)) : floor;
      if (floor - p.y > 0.12) p.y = floor - 0.12;
      v.y = 0;
      this.grounded = true;
    } else this.grounded = false;
    return jumped;
  }

  animate(dt: number) {
    this.cub.root.rotation.y += angleDelta(this.cub.root.rotation.y, this.heading) * damp(18, dt);
    this.cub.update(dt, { speed: this.speed, grounded: this.grounded, vy: this.vel.y, turn: this.turn, swim: this.swim });
  }
}
