import { AIR, type BlockId } from "./blocks";
import { fbm2, valueNoise2 } from "./noise";

export const WORLD_SIZE = 96;
export const WORLD_HEIGHT = 48;
export const SEA_LEVEL = 14;

export class World {
  readonly size = WORLD_SIZE;
  readonly height = WORLD_HEIGHT;
  readonly blocks: Uint8Array;
  readonly seed: number;

  constructor(seed = (Math.random() * 1e9) | 0) {
    this.seed = seed;
    this.blocks = new Uint8Array(WORLD_SIZE * WORLD_HEIGHT * WORLD_SIZE);
    this.generate();
  }

  index(x: number, y: number, z: number): number {
    return (y * WORLD_SIZE + z) * WORLD_SIZE + x;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return (
      x >= 0 &&
      y >= 0 &&
      z >= 0 &&
      x < WORLD_SIZE &&
      y < WORLD_HEIGHT &&
      z < WORLD_SIZE
    );
  }

  get(x: number, y: number, z: number): BlockId {
    if (!this.inBounds(x, y, z)) return AIR;
    return this.blocks[this.index(x, y, z)]!;
  }

  set(x: number, y: number, z: number, id: BlockId): boolean {
    if (!this.inBounds(x, y, z)) return false;
    this.blocks[this.index(x, y, z)] = id;
    return true;
  }

  isSolid(x: number, y: number, z: number): boolean {
    return this.get(x, y, z) !== AIR;
  }

  private generate(): void {
    const heights = new Int16Array(WORLD_SIZE * WORLD_SIZE);

    for (let z = 0; z < WORLD_SIZE; z++) {
      for (let x = 0; x < WORLD_SIZE; x++) {
        const nx = x / WORLD_SIZE;
        const nz = z / WORLD_SIZE;
        const continent = fbm2(nx * 2.2, nz * 2.2, this.seed, 5);
        const detail = fbm2(nx * 8, nz * 8, this.seed + 7, 3);
        const ridge = Math.abs(fbm2(nx * 3.5, nz * 3.5, this.seed + 19, 3) - 0.5) * 2;

        let h =
          SEA_LEVEL +
          Math.floor(continent * 12 + detail * 5 + ridge * 4 - 4);
        h = Math.max(3, Math.min(WORLD_HEIGHT - 6, h));
        heights[z * WORLD_SIZE + x] = h;

        for (let y = 0; y <= h; y++) {
          let id: BlockId = 3;
          if (y === h) {
            if (h <= SEA_LEVEL + 1) id = 4;
            else if (h >= 28) id = 8;
            else id = 1;
          } else if (y >= h - 3) {
            id = h <= SEA_LEVEL + 1 ? 4 : 2;
          } else {
            id = 3;
          }
          this.set(x, y, z, id);
        }

      }
    }

    // Trees
    for (let z = 3; z < WORLD_SIZE - 3; z++) {
      for (let x = 3; x < WORLD_SIZE - 3; x++) {
        const h = heights[z * WORLD_SIZE + x]!;
        if (h <= SEA_LEVEL + 1 || h >= 27) continue;
        if (this.get(x, h, z) !== 1) continue;
        const n = valueNoise2(x * 0.37, z * 0.37, this.seed + 42);
        if (n < 0.84) continue;
        if (valueNoise2(x, z, this.seed + 99) < 0.55) continue;
        this.placeTree(x, h + 1, z);
      }
    }

    this.scatterOres(heights);
  }

  private scatterOres(heights: Int16Array): void {
    const veins: Array<{ id: BlockId; chance: number; minY: number; maxY: number; size: number }> = [
      { id: 11, chance: 0.12, minY: 2, maxY: 40, size: 5 }, // coal
      { id: 12, chance: 0.07, minY: 2, maxY: 28, size: 4 }, // iron
      { id: 13, chance: 0.035, minY: 2, maxY: 18, size: 3 }, // gold
      { id: 14, chance: 0.015, minY: 2, maxY: 12, size: 3 }, // diamond
    ];

    for (let z = 1; z < WORLD_SIZE - 1; z++) {
      for (let x = 1; x < WORLD_SIZE - 1; x++) {
        const surface = heights[z * WORLD_SIZE + x]!;
        for (const vein of veins) {
          const n = valueNoise2(x * 0.19 + vein.id, z * 0.19, this.seed + vein.id * 17);
          if (n > vein.chance) continue;
          const y0 = vein.minY + Math.floor(n * (Math.min(vein.maxY, surface - 4) - vein.minY));
          if (y0 < vein.minY || y0 >= surface - 3) continue;
          for (let i = 0; i < vein.size; i++) {
            const ox = x + ((i * 3) % 3) - 1;
            const oy = y0 + ((i * 5) % 3) - 1;
            const oz = z + ((i * 7) % 3) - 1;
            if (this.get(ox, oy, oz) === 3) this.set(ox, oy, oz, vein.id);
          }
        }
      }
    }
  }

  private placeTree(x: number, y: number, z: number): void {
    const trunk = 4 + ((x * 13 + z * 7 + this.seed) % 3);
    for (let i = 0; i < trunk; i++) {
      this.set(x, y + i, z, 5);
    }
    const top = y + trunk;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 4) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          const lx = x + dx;
          const ly = top + dy;
          const lz = z + dz;
          if (this.get(lx, ly, lz) === AIR) this.set(lx, ly, lz, 6);
        }
      }
    }
  }

  findSpawn(): { x: number; y: number; z: number } {
    const cx = (WORLD_SIZE / 2) | 0;
    const cz = (WORLD_SIZE / 2) | 0;
    for (let r = 0; r < WORLD_SIZE / 2; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = cx + dx;
          const z = cz + dz;
          if (!this.inBounds(x, 0, z)) continue;
          for (let y = WORLD_HEIGHT - 2; y >= 1; y--) {
            if (this.isSolid(x, y, z) && !this.isSolid(x, y + 1, z) && !this.isSolid(x, y + 2, z)) {
              if (y > SEA_LEVEL) return { x: x + 0.5, y: y + 2.1, z: z + 0.5 };
            }
          }
        }
      }
    }
    return { x: cx + 0.5, y: WORLD_HEIGHT - 2, z: cz + 0.5 };
  }
}
