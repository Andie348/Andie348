import { AIR, BLOCKS, WATER, type BlockId } from "./blocks";
import { fbm2, valueNoise2 } from "./noise";

/** Chunk edge length in blocks. */
export const CHUNK = 16;
/** Map is 60×60 chunks = 960×960 — ~10× the old 96-wide world. */
export const MAP_CHUNKS = 60;
export const WORLD_SIZE = CHUNK * MAP_CHUNKS; // 960
export const WORLD_HEIGHT = 64;
export const SEA_LEVEL = 18;
/** How far from the player to keep chunks loaded/meshed. */
export const VIEW_CHUNKS = 5;

export type ChunkKey = string;

export function chunkKey(cx: number, cz: number): ChunkKey {
  return `${cx},${cz}`;
}

export function worldToChunk(x: number): number {
  return Math.floor(x / CHUNK);
}

export class World {
  readonly size = WORLD_SIZE;
  readonly height = WORLD_HEIGHT;
  readonly seed: number;
  /** Generation profile — varies per seed so each map feels custom. */
  readonly profile: {
    hillScale: number;
    treeChance: number;
    seaBias: number;
    lakeAmp: number;
    name: string;
  };

  private chunks = new Map<ChunkKey, Uint8Array>();
  private dirtyChunks = new Set<ChunkKey>();

  constructor(seed = (Math.random() * 1e9) | 0) {
    this.seed = seed;
    const r = valueNoise2(seed % 1000, (seed / 1000) % 1000, 7);
    this.profile = {
      hillScale: 8 + r * 10,
      treeChance: 0.045 + r * 0.05,
      seaBias: -1 + r * 2.5,
      lakeAmp: 3.5 + r * 3,
      name: ["Ebenen", "Hügelreich", "Seenland", "Küstenland", "Bergwald"][Math.floor(r * 5)]!,
    };
  }

  private chunkIndex(lx: number, y: number, lz: number): number {
    return (y * CHUNK + lz) * CHUNK + lx;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < WORLD_SIZE && y < WORLD_HEIGHT && z < WORLD_SIZE;
  }

  ensureChunk(cx: number, cz: number): Uint8Array | null {
    if (cx < 0 || cz < 0 || cx >= MAP_CHUNKS || cz >= MAP_CHUNKS) return null;
    const key = chunkKey(cx, cz);
    let data = this.chunks.get(key);
    if (!data) {
      data = new Uint8Array(CHUNK * WORLD_HEIGHT * CHUNK);
      this.generateChunk(cx, cz, data);
      this.chunks.set(key, data);
      this.dirtyChunks.add(key);
    }
    return data;
  }

  get(x: number, y: number, z: number): BlockId {
    if (!this.inBounds(x, y, z)) return AIR;
    const cx = worldToChunk(x);
    const cz = worldToChunk(z);
    const data = this.ensureChunk(cx, cz);
    if (!data) return AIR;
    const lx = x - cx * CHUNK;
    const lz = z - cz * CHUNK;
    return data[this.chunkIndex(lx, y, lz)]!;
  }

  set(x: number, y: number, z: number, id: BlockId): boolean {
    if (!this.inBounds(x, y, z)) return false;
    const cx = worldToChunk(x);
    const cz = worldToChunk(z);
    const data = this.ensureChunk(cx, cz);
    if (!data) return false;
    const lx = x - cx * CHUNK;
    const lz = z - cz * CHUNK;
    data[this.chunkIndex(lx, y, lz)] = id;
    this.markDirty(cx, cz);
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CHUNK - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CHUNK - 1) this.markDirty(cx, cz + 1);
    return true;
  }

  isSolid(x: number, y: number, z: number): boolean {
    const id = this.get(x, y, z);
    return BLOCKS[id]?.solid ?? false;
  }

  markDirty(cx: number, cz: number): void {
    if (cx < 0 || cz < 0 || cx >= MAP_CHUNKS || cz >= MAP_CHUNKS) return;
    this.dirtyChunks.add(chunkKey(cx, cz));
  }

  takeDirty(): ChunkKey[] {
    const list = [...this.dirtyChunks];
    this.dirtyChunks.clear();
    return list;
  }

  loadAround(wx: number, wz: number, radius = VIEW_CHUNKS): void {
    const pcx = worldToChunk(wx);
    const pcz = worldToChunk(wz);
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        this.ensureChunk(pcx + dx, pcz + dz);
      }
    }
  }

  /**
   * Local-scale height so grass/hills/lakes appear within a short walk
   * (noise freqs tuned like the old ~96 map, not stretched across 960).
   */
  private heightAt(x: number, z: number): number {
    const n1 = fbm2(x * 0.018 + this.seed * 0.0001, z * 0.018, this.seed, 5);
    const n2 = fbm2(x * 0.055, z * 0.055, this.seed + 7, 3);
    const ridge = Math.abs(fbm2(x * 0.03, z * 0.03, this.seed + 19, 3) - 0.5) * 2;
    // Lakes: soft basins carved into the land
    const lake = fbm2(x * 0.014, z * 0.014, this.seed + 91, 4);
    const basin = lake > 0.55 ? (lake - 0.55) * this.profile.lakeAmp * 5 : 0;

    const h = Math.floor(
      SEA_LEVEL +
        this.profile.seaBias +
        n1 * this.profile.hillScale +
        n2 * 4.5 +
        ridge * 3.5 -
        3 -
        basin,
    );
    return Math.max(3, Math.min(WORLD_HEIGHT - 8, h));
  }

  private generateChunk(cx: number, cz: number, data: Uint8Array): void {
    const ox = cx * CHUNK;
    const oz = cz * CHUNK;
    const heights = new Int16Array(CHUNK * CHUNK);

    for (let lz = 0; lz < CHUNK; lz++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const x = ox + lx;
        const z = oz + lz;
        const h = this.heightAt(x, z);
        heights[lz * CHUNK + lx] = h;

        for (let y = 0; y <= h; y++) {
          let id: BlockId = 3;
          if (y === h) {
            if (h < SEA_LEVEL) id = 4; // lake/ocean floor sand
            else if (h <= SEA_LEVEL + 1) id = 4; // beach
            else if (h >= SEA_LEVEL + 18) id = 8; // snow peaks
            else id = 1; // grass
          } else if (y >= h - 3) {
            id = h <= SEA_LEVEL + 1 ? 4 : 2; // sand or dirt
          } else {
            id = 3;
          }
          data[this.chunkIndex(lx, y, lz)] = id;
        }

        // Fill water up to sea level (oceans + lakes)
        if (h < SEA_LEVEL) {
          for (let y = h + 1; y <= SEA_LEVEL; y++) {
            data[this.chunkIndex(lx, y, lz)] = WATER;
          }
        }

        // Carve caves through stone (keep a crust under the surface)
        for (let y = 2; y < h - 3; y++) {
          const idx = this.chunkIndex(lx, y, lz);
          if (data[idx] !== 3) continue;
          // Wormy 3D-ish caves via stacked 2D noise
          const a = valueNoise2(x * 0.07, z * 0.07 + y * 0.11, this.seed + 200);
          const b = valueNoise2(x * 0.11 + y * 0.08, z * 0.09, this.seed + 211);
          const c = valueNoise2(x * 0.04, y * 0.14 + z * 0.04, this.seed + 223);
          const cave = a * 0.45 + b * 0.35 + c * 0.2;
          // Slightly more open lower down
          const open = y < 12 ? 0.58 : y < 22 ? 0.62 : 0.66;
          if (cave > open) data[idx] = AIR;
        }

        // Ores in remaining stone (richer near caves)
        for (let y = 2; y < h - 2; y++) {
          const idx = this.chunkIndex(lx, y, lz);
          if (data[idx] !== 3) continue;
          let nearCave = false;
          for (const [dy, dx, dz] of [
            [1, 0, 0],
            [-1, 0, 0],
            [0, 1, 0],
            [0, -1, 0],
            [0, 0, 1],
            [0, 0, -1],
          ] as const) {
            const ny = y + dy;
            const nx = lx + dx;
            const nz = lz + dz;
            if (ny < 0 || ny >= WORLD_HEIGHT || nx < 0 || nx >= CHUNK || nz < 0 || nz >= CHUNK) continue;
            if (data[this.chunkIndex(nx, ny, nz)] === AIR) {
              nearCave = true;
              break;
            }
          }
          const n = valueNoise2(x * 0.21, y * 0.17 + z * 0.19, this.seed + 11);
          const boost = nearCave ? 0.035 : 0;
          // Rarest first so coal does not swallow iron/gold/diamond
          if (n > 0.987 - boost && y < 14) data[idx] = 14; // diamond
          else if (n > 0.97 - boost && y < 20) data[idx] = 13; // gold
          else if (n > 0.94 - boost && y < 32) data[idx] = 12; // iron
          else if (n > 0.9 - boost && y < 44) data[idx] = 11; // coal
        }
      }
    }

    // Trees on grass — denser, local noise
    for (let lz = 2; lz < CHUNK - 2; lz++) {
      for (let lx = 2; lx < CHUNK - 2; lx++) {
        const x = ox + lx;
        const z = oz + lz;
        const h = heights[lz * CHUNK + lx]!;
        if (h <= SEA_LEVEL + 1 || h >= SEA_LEVEL + 16) continue;
        if (data[this.chunkIndex(lx, h, lz)] !== 1) continue;
        const n = valueNoise2(x * 0.9, z * 0.9, this.seed + 42);
        if (n > this.profile.treeChance) continue;
        // Slight clustering
        const cluster = valueNoise2(x * 0.05, z * 0.05, this.seed + 77);
        if (cluster < 0.35 && n > this.profile.treeChance * 0.45) continue;
        this.placeTreeInChunk(data, lx, h + 1, lz);
      }
    }
  }

  private placeTreeInChunk(data: Uint8Array, lx: number, y: number, lz: number): void {
    const trunk = 4 + ((lx * 13 + lz * 7 + this.seed) % 3);
    for (let i = 0; i < trunk; i++) {
      if (y + i >= WORLD_HEIGHT) break;
      data[this.chunkIndex(lx, y + i, lz)] = 5;
    }
    const top = y + trunk;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 4) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          const x = lx + dx;
          const yy = top + dy;
          const z = lz + dz;
          if (x < 0 || z < 0 || x >= CHUNK || z >= CHUNK || yy < 0 || yy >= WORLD_HEIGHT) continue;
          const idx = this.chunkIndex(x, yy, z);
          if (data[idx] === AIR) data[idx] = 6;
        }
      }
    }
  }

  findSpawn(): { x: number; y: number; z: number } {
    const cx = (MAP_CHUNKS / 2) | 0;
    const cz = (MAP_CHUNKS / 2) | 0;
    this.loadAround(cx * CHUNK + 8, cz * CHUNK + 8, 2);
    const wx = cx * CHUNK + 8;
    const wz = cz * CHUNK + 8;
    for (let r = 0; r < 60; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = wx + dx;
          const z = wz + dz;
          if (!this.inBounds(x, 0, z)) continue;
          for (let y = WORLD_HEIGHT - 2; y >= 1; y--) {
            if (this.isSolid(x, y, z) && !this.isSolid(x, y + 1, z) && !this.isSolid(x, y + 2, z)) {
              const surface = this.get(x, y, z);
              // Prefer grass inland, not beach/water
              if (y > SEA_LEVEL && surface === 1) return { x: x + 0.5, y: y + 2.1, z: z + 0.5 };
            }
          }
        }
      }
    }
    // Fallback any dry land
    for (let r = 0; r < 80; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = wx + dx;
          const z = wz + dz;
          if (!this.inBounds(x, 0, z)) continue;
          for (let y = WORLD_HEIGHT - 2; y >= 1; y--) {
            if (this.isSolid(x, y, z) && !this.isSolid(x, y + 1, z) && this.get(x, y + 1, z) !== WATER) {
              if (y >= SEA_LEVEL) return { x: x + 0.5, y: y + 2.1, z: z + 0.5 };
            }
          }
        }
      }
    }
    return { x: wx + 0.5, y: WORLD_HEIGHT - 2, z: wz + 0.5 };
  }
}
