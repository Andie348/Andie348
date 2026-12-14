import * as THREE from "three";
import { AIR, WATER, type BlockId } from "./blocks";
import { getAtlasTexture, tileIndexFor, tileUVs, type FaceKind } from "./textures";
import { CHUNK, chunkKey, type ChunkKey, type World } from "./world";

const LEAVES = 6;

const AXES: Array<{
  dir: [number, number, number];
  face: FaceKind;
  shade: number;
  corners: Array<[number, number, number]>;
}> = [
  {
    dir: [0, 1, 0],
    face: "top",
    shade: 1,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, -1, 0],
    face: "bottom",
    shade: 0.62,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    dir: [0, 0, 1],
    face: "side",
    shade: 0.9,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  {
    dir: [0, 0, -1],
    face: "side",
    shade: 0.8,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
  {
    dir: [1, 0, 0],
    face: "side",
    shade: 0.95,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    dir: [-1, 0, 0],
    face: "side",
    shade: 0.78,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
];

function faceVisible(id: BlockId, neighbor: BlockId): boolean {
  if (neighbor === AIR) return true;
  if (neighbor === WATER && id !== WATER) return true;
  if (id === WATER && neighbor === WATER) return false;
  if (id === WATER && neighbor !== AIR) return false;
  if (neighbor === LEAVES && id !== LEAVES) return true;
  return false;
}

function vertexAO(
  world: World,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  corner: [number, number, number],
): number {
  let s1x = 0;
  let s1y = 0;
  let s1z = 0;
  let s2x = 0;
  let s2y = 0;
  let s2z = 0;

  if (ny !== 0) {
    s1x = corner[0] === 1 ? 1 : -1;
    s2z = corner[2] === 1 ? 1 : -1;
  } else if (nz !== 0) {
    s1x = corner[0] === 1 ? 1 : -1;
    s2y = corner[1] === 1 ? 1 : -1;
  } else {
    s1z = corner[2] === 1 ? 1 : -1;
    s2y = corner[1] === 1 ? 1 : -1;
  }

  const side1 = world.isSolid(x + nx + s1x, y + ny + s1y, z + nz + s1z) ? 1 : 0;
  const side2 = world.isSolid(x + nx + s2x, y + ny + s2y, z + nz + s2z) ? 1 : 0;
  const cornerSolid =
    side1 && side2
      ? 1
      : world.isSolid(x + nx + s1x + s2x, y + ny + s1y + s2y, z + nz + s1z + s2z)
        ? 1
        : 0;

  return 1 - (side1 + side2 + cornerSolid) / 6.5;
}

function makeGeometry(
  positions: number[],
  colors: number[],
  uvs: number[],
  indices: number[],
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function disposeGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    const mesh = child as THREE.Mesh;
    mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else (mat as THREE.Material).dispose();
    group.remove(mesh);
  }
}

/** Build mesh for one chunk (world coordinates). */
export function buildChunkMesh(world: World, cx: number, cz: number): THREE.Group {
  const atlas = getAtlasTexture();
  const group = new THREE.Group();
  group.name = chunkKey(cx, cz);

  const oPos: number[] = [];
  const oCol: number[] = [];
  const oUv: number[] = [];
  const oIdx: number[] = [];
  const lPos: number[] = [];
  const lCol: number[] = [];
  const lUv: number[] = [];
  const lIdx: number[] = [];
  const wPos: number[] = [];
  const wCol: number[] = [];
  const wUv: number[] = [];
  const wIdx: number[] = [];
  let oVert = 0;
  let lVert = 0;
  let wVert = 0;

  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const height = world.height;

  for (let y = 0; y < height; y++) {
    for (let lz = 0; lz < CHUNK; lz++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const x = x0 + lx;
        const z = z0 + lz;
        const id = world.get(x, y, z) as BlockId;
        if (id === AIR) continue;
        const isLeaf = id === LEAVES;
        const isWater = id === WATER;
        const positions = isWater ? wPos : isLeaf ? lPos : oPos;
        const colors = isWater ? wCol : isLeaf ? lCol : oCol;
        const uvs = isWater ? wUv : isLeaf ? lUv : oUv;
        const indices = isWater ? wIdx : isLeaf ? lIdx : oIdx;

        for (const axis of AXES) {
          const nx = x + axis.dir[0];
          const ny = y + axis.dir[1];
          const nz = z + axis.dir[2];
          const neighbor = world.get(nx, ny, nz) as BlockId;
          if (!faceVisible(id, neighbor)) continue;

          const baseUVs = tileUVs(tileIndexFor(id, axis.face));
          const baseVert = isWater ? wVert : isLeaf ? lVert : oVert;

          for (let i = 0; i < 4; i++) {
            const c = axis.corners[i]!;
            const ao = vertexAO(world, x, y, z, axis.dir[0], axis.dir[1], axis.dir[2], c);
            const shade = axis.shade * (0.72 + ao * 0.28) * (isWater ? 0.92 : 1);
            positions.push(x + c[0], y + c[1], z + c[2]);
            colors.push(shade, shade, shade);
            const uv = baseUVs[i]!;
            uvs.push(uv[0], uv[1]);
          }
          indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
          if (isWater) wVert += 4;
          else if (isLeaf) lVert += 4;
          else oVert += 4;
        }
      }
    }
  }

  if (oPos.length > 0) {
    const opaque = new THREE.Mesh(
      makeGeometry(oPos, oCol, oUv, oIdx),
      new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true }),
    );
    group.add(opaque);
  }
  if (lPos.length > 0) {
    const leaves = new THREE.Mesh(
      makeGeometry(lPos, lCol, lUv, lIdx),
      new THREE.MeshLambertMaterial({
        map: atlas,
        vertexColors: true,
        alphaTest: 0.25,
      }),
    );
    group.add(leaves);
  }
  if (wPos.length > 0) {
    const water = new THREE.Mesh(
      makeGeometry(wPos, wCol, wUv, wIdx),
      new THREE.MeshLambertMaterial({
        map: atlas,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    group.add(water);
  }

  return group;
}

/** Manages per-chunk meshes around the player. */
export class ChunkRenderer {
  readonly root = new THREE.Group();
  private meshes = new Map<ChunkKey, THREE.Group>();
  private world: World;

  constructor(world: World) {
    this.world = world;
  }

  sync(playerX: number, playerZ: number, viewChunks: number): void {
    this.world.loadAround(playerX, playerZ, viewChunks);
    const pcx = Math.floor(playerX / CHUNK);
    const pcz = Math.floor(playerZ / CHUNK);

    const needed = new Set<ChunkKey>();
    const freshlyMeshed = new Set<ChunkKey>();
    for (let dz = -viewChunks; dz <= viewChunks; dz++) {
      for (let dx = -viewChunks; dx <= viewChunks; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = chunkKey(cx, cz);
        needed.add(key);
        if (!this.meshes.has(key) && this.world.ensureChunk(cx, cz)) {
          const mesh = buildChunkMesh(this.world, cx, cz);
          this.meshes.set(key, mesh);
          this.root.add(mesh);
          freshlyMeshed.add(key);
        }
      }
    }

    // Remesh dirty (skip ones we just built this frame)
    for (const key of this.world.takeDirty()) {
      if (!needed.has(key) || freshlyMeshed.has(key)) continue;
      const [cx, cz] = key.split(",").map(Number) as [number, number];
      const old = this.meshes.get(key);
      if (old) {
        this.root.remove(old);
        disposeGroup(old);
      }
      if (this.world.ensureChunk(cx, cz)) {
        const mesh = buildChunkMesh(this.world, cx, cz);
        this.meshes.set(key, mesh);
        this.root.add(mesh);
      }
    }

    // Unload far chunks' meshes (keep block data)
    for (const [key, mesh] of [...this.meshes]) {
      if (needed.has(key)) continue;
      this.root.remove(mesh);
      disposeGroup(mesh);
      this.meshes.delete(key);
    }
  }

  remeshDirty(): void {
    for (const key of this.world.takeDirty()) {
      if (!this.meshes.has(key)) continue;
      const [cx, cz] = key.split(",").map(Number) as [number, number];
      const old = this.meshes.get(key)!;
      this.root.remove(old);
      disposeGroup(old);
      const mesh = buildChunkMesh(this.world, cx, cz);
      this.meshes.set(key, mesh);
      this.root.add(mesh);
    }
  }
}
