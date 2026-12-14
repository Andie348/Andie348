import * as THREE from "three";
import { AIR, type BlockId } from "./blocks";
import { getAtlasTexture, tileIndexFor, tileUVs } from "./textures";
import type { Inventory } from "./inventory";
import { playPickup } from "./audio";

interface Drop {
  id: BlockId;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

function makeDropMesh(id: BlockId): THREE.Mesh {
  const tile = tileIndexFor(id, id === 1 || id === 5 || id === 8 ? "side" : "top");
  const uvs = tileUVs(tile);
  const geo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  // Remap box UVs roughly to the tile (all faces same preview)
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
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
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
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, 2.2 + Math.random(), (Math.random() - 0.5) * 1.5),
      life: 45,
    });
  }

  update(dt: number, playerPos: THREE.Vector3, inv: Inventory, onPickup: () => void): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      d.life -= dt;
      d.vel.y -= 14 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.y += dt * 2.2;
      // bounce on ground-ish
      if (d.mesh.position.y < 0.2) {
        d.mesh.position.y = 0.2;
        d.vel.y *= -0.35;
        d.vel.x *= 0.7;
        d.vel.z *= 0.7;
      }

      const dist = d.mesh.position.distanceTo(playerPos.clone().setY(playerPos.y + 0.9));
      if (dist < 1.35) {
        const left = inv.add(d.id, 1);
        if (left === 0) {
          playPickup();
          onPickup();
          this.scene.remove(d.mesh);
          d.mesh.geometry.dispose();
          (d.mesh.material as THREE.Material).dispose();
          this.drops.splice(i, 1);
          continue;
        }
      }

      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
        this.drops.splice(i, 1);
      }
    }
  }
}
