export const AIR = 0;

export type BlockId = number;

export interface BlockDef {
  id: BlockId;
  name: string;
  color: [number, number, number];
  topColor?: [number, number, number];
  solid: boolean;
  breakable: boolean;
}

export const BLOCKS: Record<BlockId, BlockDef> = {
  0: { id: 0, name: "Luft", color: [0, 0, 0], solid: false, breakable: false },
  1: {
    id: 1,
    name: "Gras",
    color: [0.45, 0.32, 0.18],
    topColor: [0.38, 0.62, 0.28],
    solid: true,
    breakable: true,
  },
  2: {
    id: 2,
    name: "Erde",
    color: [0.45, 0.32, 0.18],
    solid: true,
    breakable: true,
  },
  3: {
    id: 3,
    name: "Stein",
    color: [0.45, 0.47, 0.5],
    solid: true,
    breakable: true,
  },
  4: {
    id: 4,
    name: "Sand",
    color: [0.82, 0.74, 0.5],
    solid: true,
    breakable: true,
  },
  5: {
    id: 5,
    name: "Holz",
    color: [0.42, 0.28, 0.14],
    topColor: [0.55, 0.42, 0.24],
    solid: true,
    breakable: true,
  },
  6: {
    id: 6,
    name: "Laub",
    color: [0.22, 0.48, 0.24],
    solid: true,
    breakable: true,
  },
  7: {
    id: 7,
    name: "Ziegel",
    color: [0.62, 0.28, 0.22],
    solid: true,
    breakable: true,
  },
  8: {
    id: 8,
    name: "Schnee",
    color: [0.9, 0.93, 0.96],
    solid: true,
    breakable: true,
  },
};

export const HOTBAR: BlockId[] = [1, 2, 3, 4, 5, 6, 7, 8];

export function faceColor(id: BlockId, face: "top" | "bottom" | "side"): [number, number, number] {
  const def = BLOCKS[id];
  if (!def) return [1, 0, 1];
  if (face === "top" && def.topColor) return def.topColor;
  if (face === "bottom" && def.topColor) return def.color;
  if (face === "side" && def.topColor) {
    return [
      (def.color[0] + (def.topColor[0] ?? def.color[0])) * 0.5,
      (def.color[1] + (def.topColor[1] ?? def.color[1])) * 0.5,
      (def.color[2] + (def.topColor[2] ?? def.color[2])) * 0.5,
    ];
  }
  return def.color;
}
