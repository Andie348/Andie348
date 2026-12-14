import * as THREE from "three";
import { AIR, type BlockId } from "./blocks";
import { getAtlasTexture, tileIndexFor, tileUVs, type FaceKind } from "./textures";
import type { World } from "./world";

const LEAVES = 6;

/**
 * Corner quads are CCW when viewed from outside (Three.js FrontSide).
 * UV order: bottom-left, bottom-right, top-right, top-left of the face.
 */
const AXES: Array<{
  dir: [number, number, number];
  face: FaceKind;
  shade: number;
  corners: Array<[number, number, number]>;
}> = [
  {
    // +Y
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
    // -Y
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
    // +Z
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
    // -Z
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
    // +X (fixed winding)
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
    // -X (fixed winding)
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
  // Draw opaque faces against leaves so canopy gaps don't open terrain holes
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

function appendMeshData(
  world: World,
  filter: (id: BlockId) => boolean,
  positions: number[],
  colors: number[],
  uvs: number[],
  indices: number[],
  vertexStart: number,
): number {
  let vertex = vertexStart;
  const size = world.size;
  const height = world.height;

  for (let y = 0; y < height; y++) {
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const id = world.get(x, y, z) as BlockId;
        if (id === AIR || !filter(id)) continue;

        for (const axis of AXES) {
          const nx = x + axis.dir[0];
          const ny = y + axis.dir[1];
          const nz = z + axis.dir[2];
          const neighbor = world.get(nx, ny, nz) as BlockId;
          if (!faceVisible(id, neighbor)) continue;

          const baseUVs = tileUVs(tileIndexFor(id, axis.face));

          for (let i = 0; i < 4; i++) {
            const c = axis.corners[i]!;
            const ao = vertexAO(world, x, y, z, axis.dir[0], axis.dir[1], axis.dir[2], c);
            const shade = axis.shade * (0.72 + ao * 0.28);
            positions.push(x + c[0], y + c[1], z + c[2]);
            colors.push(shade, shade, shade);
            const uv = baseUVs[i]!;
            uvs.push(uv[0], uv[1]);
          }

          indices.push(vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3);
          vertex += 4;
        }
      }
    }
  }

  return vertex;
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

/** Opaque terrain + separate leaf mesh (alpha holes, double-sided). */
export function buildWorldMesh(world: World): THREE.Group {
  const atlas = getAtlasTexture();
  const group = new THREE.Group();

  const oPos: number[] = [];
  const oCol: number[] = [];
  const oUv: number[] = [];
  const oIdx: number[] = [];
  appendMeshData(world, (id) => id !== LEAVES, oPos, oCol, oUv, oIdx, 0);

  const opaque = new THREE.Mesh(
    makeGeometry(oPos, oCol, oUv, oIdx),
    new THREE.MeshLambertMaterial({
      map: atlas,
      vertexColors: true,
    }),
  );
  opaque.receiveShadow = true;
  group.add(opaque);

  const lPos: number[] = [];
  const lCol: number[] = [];
  const lUv: number[] = [];
  const lIdx: number[] = [];
  appendMeshData(world, (id) => id === LEAVES, lPos, lCol, lUv, lIdx, 0);

  if (lPos.length > 0) {
    const leaves = new THREE.Mesh(
      makeGeometry(lPos, lCol, lUv, lIdx),
      new THREE.MeshLambertMaterial({
        map: atlas,
        vertexColors: true,
        alphaTest: 0.25,
        side: THREE.FrontSide,
      }),
    );
    group.add(leaves);
  }

  return group;
}

export function disposeWorldMesh(group: THREE.Group): void {
  for (const child of group.children) {
    const mesh = child as THREE.Mesh;
    mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else (mat as THREE.Material).dispose();
  }
  group.clear();
}
