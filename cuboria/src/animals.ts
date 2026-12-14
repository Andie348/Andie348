import * as THREE from "three";
import type { World } from "./world";
import { SEA_LEVEL } from "./world";

export type AnimalKind = "cow" | "pig" | "chicken";

export interface Animal {
  kind: AnimalKind;
  mesh: THREE.Group;
  hp: number;
  yaw: number;
  speed: number;
  timer: number;
  vx: number;
  vz: number;
}

function box(w: number, h: number, d: number, color: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color }),
  );
}

function makeCow(): THREE.Group {
  const g = new THREE.Group();
  const body = box(0.9, 0.6, 1.3, 0x6b4a32);
  body.position.y = 0.7;
  g.add(body);
  const head = box(0.45, 0.4, 0.45, 0x7a563c);
  head.position.set(0, 0.95, 0.75);
  g.add(head);
  for (const [x, z] of [
    [-0.28, 0.4],
    [0.28, 0.4],
    [-0.28, -0.4],
    [0.28, -0.4],
  ] as const) {
    const leg = box(0.18, 0.55, 0.18, 0x3d2a1c);
    leg.position.set(x, 0.28, z);
    g.add(leg);
  }
  return g;
}

function makePig(): THREE.Group {
  const g = new THREE.Group();
  const body = box(0.7, 0.5, 1.0, 0xe8a0b0);
  body.position.y = 0.55;
  g.add(body);
  const head = box(0.4, 0.35, 0.4, 0xf0b0be);
  head.position.set(0, 0.7, 0.55);
  g.add(head);
  for (const [x, z] of [
    [-0.22, 0.28],
    [0.22, 0.28],
    [-0.22, -0.28],
    [0.22, -0.28],
  ] as const) {
    const leg = box(0.14, 0.35, 0.14, 0xd08090);
    leg.position.set(x, 0.18, z);
    g.add(leg);
  }
  return g;
}

function makeChicken(): THREE.Group {
  const g = new THREE.Group();
  const body = box(0.35, 0.3, 0.45, 0xf2f2f2);
  body.position.y = 0.4;
  g.add(body);
  const head = box(0.22, 0.22, 0.22, 0xffffff);
  head.position.set(0, 0.62, 0.22);
  g.add(head);
  const beak = box(0.1, 0.08, 0.14, 0xf0a020);
  beak.position.set(0, 0.58, 0.36);
  g.add(beak);
  return g;
}

function groundY(world: World, x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  for (let y = world.height - 1; y >= 0; y--) {
    if (world.isSolid(ix, y, iz)) return y + 1;
  }
  return SEA_LEVEL + 1;
}

export class AnimalSystem {
  readonly animals: Animal[] = [];
  private scene: THREE.Scene;
  private world: World;

  constructor(scene: THREE.Scene, world: World) {
    this.scene = scene;
    this.world = world;
    this.spawnInitial();
  }

  private spawnInitial(): void {
    const kinds: AnimalKind[] = ["cow", "pig", "chicken"];
    // Spawn near world center so we don't force-load the whole map
    const cx = this.world.size * 0.5;
    const cz = this.world.size * 0.5;
    let placed = 0;
    for (let i = 0; i < 100 && placed < 16; i++) {
      const x = cx - 48 + Math.random() * 96;
      const z = cz - 48 + Math.random() * 96;
      const y = groundY(this.world, x, z);
      if (y <= SEA_LEVEL + 1) continue;
      if (this.world.get(Math.floor(x), y - 1, Math.floor(z)) !== 1) continue;
      this.spawn(kinds[placed % 3]!, x, y, z);
      placed++;
    }
  }

  spawn(kind: AnimalKind, x: number, y: number, z: number): void {
    const mesh = kind === "cow" ? makeCow() : kind === "pig" ? makePig() : makeChicken();
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.animals.push({
      kind,
      mesh,
      hp: kind === "cow" ? 10 : kind === "pig" ? 8 : 4,
      yaw: Math.random() * Math.PI * 2,
      speed: kind === "chicken" ? 2.4 : 1.5,
      timer: Math.random() * 3,
      vx: 0,
      vz: 0,
    });
  }

  update(dt: number): void {
    for (const a of this.animals) {
      a.timer -= dt;
      if (a.timer <= 0) {
        a.timer = 1.5 + Math.random() * 3;
        if (Math.random() < 0.7) {
          a.yaw = Math.random() * Math.PI * 2;
          a.vx = Math.sin(a.yaw) * a.speed;
          a.vz = Math.cos(a.yaw) * a.speed;
        } else {
          a.vx = 0;
          a.vz = 0;
        }
      }
      a.mesh.position.x += a.vx * dt;
      a.mesh.position.z += a.vz * dt;
      // Keep animals in a roam radius so chunk generation stays local
      const cx = this.world.size * 0.5;
      const cz = this.world.size * 0.5;
      a.mesh.position.x = Math.max(cx - 80, Math.min(cx + 80, a.mesh.position.x));
      a.mesh.position.z = Math.max(cz - 80, Math.min(cz + 80, a.mesh.position.z));
      a.mesh.position.y = groundY(this.world, a.mesh.position.x, a.mesh.position.z);
      a.mesh.rotation.y = a.yaw;
    }
  }

  /** Ray vs animals from eye along dir. */
  raycast(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist = 4,
  ): { animal: Animal; distance: number } | null {
    let best: { animal: Animal; distance: number } | null = null;
    for (const a of this.animals) {
      const center = a.mesh.position.clone().add(new THREE.Vector3(0, 0.6, 0));
      const to = center.clone().sub(origin);
      const t = to.dot(dir);
      if (t < 0 || t > maxDist) continue;
      const closest = origin.clone().addScaledVector(dir, t);
      const dist = closest.distanceTo(center);
      if (dist < 0.85 && (!best || t < best.distance)) {
        best = { animal: a, distance: t };
      }
    }
    return best;
  }

  hurt(animal: Animal, dmg: number): boolean {
    animal.hp -= dmg;
    animal.vx = -Math.sin(animal.yaw) * 3;
    animal.vz = -Math.cos(animal.yaw) * 3;
    animal.timer = 0.4;
    if (animal.hp <= 0) {
      this.remove(animal);
      return true; // caller should spawn drops using prior position
    }
    return false;
  }

  remove(animal: Animal): void {
    const i = this.animals.indexOf(animal);
    if (i < 0) return;
    this.scene.remove(animal.mesh);
    animal.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.animals.splice(i, 1);
  }
}
