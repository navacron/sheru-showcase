import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  spin: number;
}

/** Tiny pooled particle system for sparkles, dust and leaves. */
export class Effects {
  private scene: THREE.Scene;
  private pool: Particle[] = [];
  private active: Particle[] = [];
  private geos = [
    new THREE.TetrahedronGeometry(0.14),
    new THREE.OctahedronGeometry(0.12),
    new THREE.BoxGeometry(0.14, 0.14, 0.14),
  ];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (let i = 0; i < 90; i++) {
      const mesh = new THREE.Mesh(
        this.geos[i % this.geos.length],
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 1, spin: 0 });
    }
  }

  burst(pos: THREE.Vector3, color: number, count: number, opts: {
    speed?: number; up?: number; life?: number; gravity?: number; scale?: number;
  } = {}) {
    const { speed = 4, up = 4, life = 0.7, gravity = 12, scale = 1 } = opts;
    for (let i = 0; i < count; i++) {
      const p = this.pool.pop();
      if (!p) return;
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      p.mesh.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * speed;
      p.vel.set(Math.cos(a) * r, up * (0.5 + Math.random() * 0.8), Math.sin(a) * r);
      p.life = p.maxLife = life * (0.6 + Math.random() * 0.6);
      p.spin = (Math.random() - 0.5) * 14;
      p.mesh.scale.setScalar(scale * (0.6 + Math.random() * 0.8));
      p.mesh.visible = true;
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      (p.mesh.userData as { gravity?: number }).gravity = gravity;
      this.active.push(p);
    }
  }

  update(dt: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        this.active.splice(i, 1);
        this.pool.push(p);
        continue;
      }
      const g = (p.mesh.userData as { gravity?: number }).gravity ?? 12;
      p.vel.y -= g * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.05) { p.mesh.position.y = 0.05; p.vel.y *= -0.3; p.vel.x *= 0.7; p.vel.z *= 0.7; }
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.7 * dt;
      const k = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, p.mesh.scale.x * (0.92 + 0.08 * k)));
    }
  }
}
