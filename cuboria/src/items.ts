import * as THREE from "three";
import { AIR, type BlockId } from "./blocks";
import { getAtlasTexture, tileIndexFor, tileUVs } from "./textures";
import type { Inventory } from "./inventory";
import type { World } from "./world";
import { playPickup } from "./audio";

const HALF = 0.14;
const GRAVITY = 18;

interface Drop {
  id: BlockId;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  grounded: boolean;
}

function makeDropMesh(id: BlockId): THREE.Mesh {
  const tile = tileIndexFor(id, id === 1 || id === 5 || id === 8 ? "side" : "top");
  const uvs = tileUVs(tile);
  const geo = new THREE.BoxGeometry(HALF * 2, HALF * 2, HALF * 2);
  const uvAttr = geo.attributes.uv!;
  for (let i = 0; i < uvAttr.count; i++) {
    const corner = i % 4;
    const uv = uvs[corner]!;
    uvAttr.setXY(i, uv[0], uv[1]);
  }
  uvAttr.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial({
    map: getAtlasTexture(),
    transparent: true,
    alphaTest: 0.1,
  });
  return new THREE.Mesh(geo, mat);
}

/** Highest solid top surface at/below fromY under (x,z). */
function groundTop(world: World, x: number, z: number, fromY: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  let y = Math.floor(fromY);
  for (let i = 0; i < 64; i++, y--) {
    if (y < 0) return 0;
    if (world.isSolid(ix, y, iz)) return y + 1;
  }
  return 0;
}

function blocked(world: World, x: number, y: number, z: number): boolean {
  const minX = Math.floor(x - HALF);
  const maxX = Math.floor(x + HALF);
  const minY = Math.floor(y - HALF);
  const maxY = Math.floor(y + HALF);
  const minZ = Math.floor(z - HALF);
  const maxZ = Math.floor(z + HALF);
  for (let by = minY; by <= maxY; by++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        if (world.isSolid(bx, by, bz)) return true;
      }
    }
  }
  return false;
}

export class ItemDrops {
  private drops: Drop[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  spawn(id: BlockId, x: number, y: number, z: number): void {
    if (id === AIR) return;
    const mesh = makeDropMesh(id);
    mesh.position.set(x + 0.5, y + 0.55, z + 0.5);
    this.scene.add(mesh);
    this.drops.push({
      id,
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.8 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2),
      life: 60,
      grounded: false,
    });
  }

  update(dt: number, playerPos: THREE.Vector3, inv: Inventory, world: World, onPickup: () => void): void {
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    const stepDt = dt / steps;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      d.life -= dt;

      for (let s = 0; s < steps; s++) {
        if (!d.grounded) d.vel.y -= GRAVITY * stepDt;
        else {
          d.vel.x *= Math.pow(0.05, stepDt);
          d.vel.z *= Math.pow(0.05, stepDt);
          if (Math.hypot(d.vel.x, d.vel.z) < 0.05) {
            d.vel.x = 0;
            d.vel.z = 0;
          }
        }

        // Horizontal
        this.moveAxis(d, world, "x", d.vel.x * stepDt);
        this.moveAxis(d, world, "z", d.vel.z * stepDt);

        // Vertical + land on blocks
        const beforeY = d.mesh.position.y;
        d.mesh.position.y += d.vel.y * stepDt;
        if (blocked(world, d.mesh.position.x, d.mesh.position.y, d.mesh.position.z)) {
          d.mesh.position.y = beforeY;
          if (d.vel.y < 0) {
            const top = groundTop(world, d.mesh.position.x, d.mesh.position.z, beforeY + HALF + 0.01);
            d.mesh.position.y = top + HALF + 0.001;
            d.vel.y = 0;
            d.vel.x *= 0.55;
            d.vel.z *= 0.55;
            d.grounded = true;
          } else {
            d.vel.y = 0;
            d.grounded = false;
          }
        } else {
          const top = groundTop(world, d.mesh.position.x, d.mesh.position.z, d.mesh.position.y);
          if (d.mesh.position.y - HALF <= top + 0.002 && d.vel.y <= 0) {
            d.mesh.position.y = top + HALF + 0.001;
            d.vel.y = 0;
            d.grounded = true;
          } else {
            d.grounded = false;
          }
        }
      }

      d.mesh.rotation.y += dt * (d.grounded ? 1.2 : 2.2);

      const dist = d.mesh.position.distanceTo(playerPos.clone().setY(playerPos.y + 0.9));
      if (dist < 1.5) {
        const left = inv.add(d.id, 1);
        if (left === 0) {
          playPickup();
          onPickup();
          this.removeAt(i);
          continue;
        }
      }

      if (d.life <= 0 || d.mesh.position.y < -4) {
        this.removeAt(i);
      }
    }
  }

  private moveAxis(d: Drop, world: World, axis: "x" | "z", delta: number): void {
    if (delta === 0) return;
    const p = d.mesh.position;
    const before = p[axis];
    p[axis] += delta;
    if (blocked(world, p.x, p.y, p.z)) {
      p[axis] = before;
      d.vel[axis] *= -0.2;
    }
  }

  private removeAt(i: number): void {
    const d = this.drops[i]!;
    this.scene.remove(d.mesh);
    d.mesh.geometry.dispose();
    (d.mesh.material as THREE.Material).dispose();
    this.drops.splice(i, 1);
  }
}
