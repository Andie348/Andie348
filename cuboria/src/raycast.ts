import type { World } from "./world";
import { AIR, BLOCKS, WATER } from "./blocks";
import type { Player } from "./player";

export interface Hit {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  distance: number;
}

/** DDA voxel raycast from player eye. Skips the cell the eye starts inside. */
export function raycast(world: World, player: Player, maxDist = 5.5): Hit | null {
  const origin = player.eye;
  const dir = player.direction();
  if (dir.lengthSq() < 1e-8) return null;

  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
  const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
  const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;

  const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
  const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
  const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);

  let tMaxX =
    stepX === 0
      ? Infinity
      : (stepX > 0 ? x + 1 - origin.x : origin.x - x) / Math.abs(dir.x);
  let tMaxY =
    stepY === 0
      ? Infinity
      : (stepY > 0 ? y + 1 - origin.y : origin.y - y) / Math.abs(dir.y);
  let tMaxZ =
    stepZ === 0
      ? Infinity
      : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) / Math.abs(dir.z);

  let px = x;
  let py = y;
  let pz = z;
  let dist = 0;
  let skippedStart = false;

  for (let i = 0; i < 48; i++) {
    const block = world.get(x, y, z);
    // Skip air and fluids so you can aim through water
    const passThrough = block === AIR || block === WATER || !(BLOCKS[block]?.solid);
    if (!passThrough) {
      // Never break the voxel the camera is currently inside — advance once.
      if (!skippedStart && i === 0) {
        skippedStart = true;
      } else {
        return { x, y, z, px, py, pz, distance: dist };
      }
    } else {
      skippedStart = true;
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        dist = tMaxX;
        if (dist > maxDist) return null;
        px = x;
        py = y;
        pz = z;
        x += stepX;
        tMaxX += tDeltaX;
      } else {
        dist = tMaxZ;
        if (dist > maxDist) return null;
        px = x;
        py = y;
        pz = z;
        z += stepZ;
        tMaxZ += tDeltaZ;
      }
    } else if (tMaxY < tMaxZ) {
      dist = tMaxY;
      if (dist > maxDist) return null;
      px = x;
      py = y;
      pz = z;
      y += stepY;
      tMaxY += tDeltaY;
    } else {
      dist = tMaxZ;
      if (dist > maxDist) return null;
      px = x;
      py = y;
      pz = z;
      z += stepZ;
      tMaxZ += tDeltaZ;
    }
  }

  return null;
}
