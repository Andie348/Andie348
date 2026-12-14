import * as THREE from "three";
import { AIR, faceColor, type BlockId } from "./blocks";
import type { World } from "./world";

const AXES: Array<{
  dir: [number, number, number];
  face: "top" | "bottom" | "side";
  shade: number;
  corners: Array<[number, number, number]>;
}> = [
  {
    dir: [0, 1, 0],
    face: "top",
    shade: 1,
    corners: [
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
    ],
  },
  {
    dir: [0, -1, 0],
    face: "bottom",
    shade: 0.55,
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
    shade: 0.8,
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
    shade: 0.75,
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
    shade: 0.9,
    corners: [
      [1, 0, 0],
      [1, 0, 1],
      [1, 1, 1],
      [1, 1, 0],
    ],
  },
  {
    dir: [-1, 0, 0],
    face: "side",
    shade: 0.7,
    corners: [
      [0, 0, 1],
      [0, 0, 0],
      [0, 1, 0],
      [0, 1, 1],
    ],
  },
];

export function buildWorldMesh(world: World): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vertex = 0;

  const size = world.size;
  const height = world.height;

  for (let y = 0; y < height; y++) {
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const id = world.get(x, y, z) as BlockId;
        if (id === AIR) continue;

        for (const axis of AXES) {
          const nx = x + axis.dir[0];
          const ny = y + axis.dir[1];
          const nz = z + axis.dir[2];
          if (world.get(nx, ny, nz) !== AIR) continue;

          const base = faceColor(id, axis.face);
          const r = base[0] * axis.shade;
          const g = base[1] * axis.shade;
          const b = base[2] * axis.shade;

          for (const c of axis.corners) {
            positions.push(x + c[0], y + c[1], z + c[2]);
            colors.push(r, g, b);
          }

          indices.push(vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3);
          vertex += 4;
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
