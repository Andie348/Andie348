export const AIR = 0;

export type BlockId = number;

export interface BlockDef {
  id: BlockId;
  name: string;
  color: [number, number, number];
  topColor?: [number, number, number];
  solid: boolean;
  breakable: boolean;
  /** Seconds to fully mine while holding. */
  hardness: number;
  /** Inventory item when broken (grass → dirt). */
  drops: BlockId;
}

export const BLOCKS: Record<BlockId, BlockDef> = {
  0: { id: 0, name: "Luft", color: [0, 0, 0], solid: false, breakable: false, hardness: 0, drops: 0 },
  1: {
    id: 1,
    name: "Gras",
    color: [0.45, 0.32, 0.18],
    topColor: [0.38, 0.62, 0.28],
    solid: true,
    breakable: true,
    hardness: 0.45,
    drops: 2,
  },
  2: {
    id: 2,
    name: "Erde",
    color: [0.45, 0.32, 0.18],
    solid: true,
    breakable: true,
    hardness: 0.4,
    drops: 2,
  },
  3: {
    id: 3,
    name: "Stein",
    color: [0.45, 0.47, 0.5],
    solid: true,
    breakable: true,
    hardness: 1.15,
    drops: 3,
  },
  4: {
    id: 4,
    name: "Sand",
    color: [0.82, 0.74, 0.5],
    solid: true,
    breakable: true,
    hardness: 0.4,
    drops: 4,
  },
  5: {
    id: 5,
    name: "Holz",
    color: [0.42, 0.28, 0.14],
    topColor: [0.55, 0.42, 0.24],
    solid: true,
    breakable: true,
    hardness: 0.75,
    drops: 5,
  },
  6: {
    id: 6,
    name: "Laub",
    color: [0.22, 0.48, 0.24],
    solid: true,
    breakable: true,
    hardness: 0.2,
    drops: 6,
  },
  7: {
    id: 7,
    name: "Ziegel",
    color: [0.62, 0.28, 0.22],
    solid: true,
    breakable: true,
    hardness: 1.25,
    drops: 7,
  },
  8: {
    id: 8,
    name: "Schnee",
    color: [0.9, 0.93, 0.96],
    solid: true,
    breakable: true,
    hardness: 0.35,
    drops: 8,
  },
};

export const HOTBAR: BlockId[] = [1, 2, 3, 4, 5, 6, 7, 8];
