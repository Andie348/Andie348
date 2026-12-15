export const AIR = 0;

export type BlockId = number;

export interface BlockDef {
  id: BlockId;
  name: string;
  color: [number, number, number];
  topColor?: [number, number, number];
  solid: boolean;
  /** Can be placed in the world as a block. */
  placeable: boolean;
  breakable: boolean;
  hardness: number;
  drops: BlockId;
  /** Hunger restored when used (food). */
  food?: number;
  /** Tool mining speed multiplier vs stone/ores. */
  toolPower?: number;
  /** If true, bare hand cannot harvest this block — needs a pickaxe. */
  needsPickaxe?: boolean;
}

export const BLOCKS: Record<BlockId, BlockDef> = {
  0: { id: 0, name: "Luft", color: [0, 0, 0], solid: false, placeable: false, breakable: false, hardness: 0, drops: 0 },
  1: {
    id: 1,
    name: "Gras",
    color: [0.45, 0.32, 0.18],
    topColor: [0.38, 0.62, 0.28],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 0.45,
    drops: 2,
  },
  2: {
    id: 2,
    name: "Erde",
    color: [0.45, 0.32, 0.18],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 0.4,
    drops: 2,
  },
  3: {
    id: 3,
    name: "Stein",
    color: [0.45, 0.47, 0.5],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 1.15,
    drops: 15, // cobble
    needsPickaxe: true,
  },
  4: {
    id: 4,
    name: "Sand",
    color: [0.82, 0.74, 0.5],
    solid: true,
    placeable: true,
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
    placeable: true,
    breakable: true,
    hardness: 0.75,
    drops: 5,
  },
  6: {
    id: 6,
    name: "Laub",
    color: [0.22, 0.48, 0.24],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 0.2,
    drops: 6,
  },
  7: {
    id: 7,
    name: "Ziegel",
    color: [0.62, 0.28, 0.22],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 1.25,
    drops: 7,
    needsPickaxe: true,
  },
  8: {
    id: 8,
    name: "Schnee",
    color: [0.9, 0.93, 0.96],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 0.35,
    drops: 8,
  },
  9: {
    id: 9,
    name: "Bretter",
    color: [0.72, 0.58, 0.32],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 0.5,
    drops: 9,
  },
  10: {
    id: 10,
    name: "Werkbank",
    color: [0.55, 0.4, 0.22],
    topColor: [0.7, 0.55, 0.3],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 0.6,
    drops: 10,
  },
  11: {
    id: 11,
    name: "Kohleerz",
    color: [0.35, 0.35, 0.38],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 1.4,
    drops: 16,
    needsPickaxe: true,
  },
  12: {
    id: 12,
    name: "Eisenerz",
    color: [0.55, 0.45, 0.4],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 1.6,
    drops: 17,
    needsPickaxe: true,
  },
  13: {
    id: 13,
    name: "Golderz",
    color: [0.7, 0.6, 0.3],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 1.7,
    drops: 18,
    needsPickaxe: true,
  },
  14: {
    id: 14,
    name: "Diamanterz",
    color: [0.4, 0.55, 0.6],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 2.2,
    drops: 19,
    needsPickaxe: true,
  },
  15: {
    id: 15,
    name: "Bruchstein",
    color: [0.4, 0.4, 0.42],
    solid: true,
    placeable: true,
    breakable: true,
    hardness: 1.1,
    drops: 15,
    needsPickaxe: true,
  },
  // Items
  16: { id: 16, name: "Kohle", color: [0.15, 0.15, 0.15], solid: false, placeable: false, breakable: false, hardness: 0, drops: 16 },
  17: { id: 17, name: "Roheisen", color: [0.75, 0.55, 0.45], solid: false, placeable: false, breakable: false, hardness: 0, drops: 17 },
  18: { id: 18, name: "Rohgold", color: [0.95, 0.8, 0.25], solid: false, placeable: false, breakable: false, hardness: 0, drops: 18 },
  19: { id: 19, name: "Diamant", color: [0.45, 0.85, 0.9], solid: false, placeable: false, breakable: false, hardness: 0, drops: 19 },
  20: { id: 20, name: "Stock", color: [0.55, 0.35, 0.18], solid: false, placeable: false, breakable: false, hardness: 0, drops: 20 },
  21: {
    id: 21,
    name: "Holzspitzhacke",
    color: [0.65, 0.5, 0.28],
    solid: false,
    placeable: false,
    breakable: false,
    hardness: 0,
    drops: 21,
    toolPower: 2.2,
  },
  22: {
    id: 22,
    name: "Rohes Fleisch",
    color: [0.75, 0.25, 0.25],
    solid: false,
    placeable: false,
    breakable: false,
    hardness: 0,
    drops: 22,
    food: 4,
  },
  23: {
    id: 23,
    name: "Gebratenes Fleisch",
    color: [0.55, 0.3, 0.15],
    solid: false,
    placeable: false,
    breakable: false,
    hardness: 0,
    drops: 23,
    food: 10,
  },
  24: {
    id: 24,
    name: "Wasser",
    color: [0.2, 0.45, 0.75],
    solid: false,
    placeable: false,
    breakable: false,
    hardness: 0,
    drops: 0,
  },
};

export const WATER = 24;

export const HOTBAR_SIZE = 9;
export const BAG_SLOTS = 27; // Minecraft: 3×9 storage above hotbar
export const INV_SIZE = HOTBAR_SIZE + BAG_SLOTS; // 36

export function isOre(id: BlockId): boolean {
  return id >= 11 && id <= 14;
}
