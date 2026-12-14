import { AIR, type BlockId } from "./blocks";

export type Grid = BlockId[];

export interface Recipe {
  pattern: BlockId[];
  result: BlockId;
  count: number;
  shapeless?: boolean;
}

function shapedMatch(grid: Grid, pattern: BlockId[], size: number): boolean {
  let minR = size;
  let minC = size;
  let maxR = -1;
  let maxC = -1;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (pattern[r * size + c]) {
        minR = Math.min(minR, r);
        minC = Math.min(minC, c);
        maxR = Math.max(maxR, r);
        maxC = Math.max(maxC, c);
      }
    }
  }
  if (maxR < 0) return false;
  const ph = maxR - minR + 1;
  const pw = maxC - minC + 1;

  for (let or = 0; or <= size - ph; or++) {
    for (let oc = 0; oc <= size - pw; oc++) {
      let ok = true;
      for (let r = 0; r < size && ok; r++) {
        for (let c = 0; c < size && ok; c++) {
          const inPat = r >= or && r < or + ph && c >= oc && c < oc + pw;
          const want = inPat ? (pattern[(r - or + minR) * size + (c - oc + minC)] ?? AIR) : AIR;
          const got = grid[r * size + c] ?? AIR;
          if (want !== got) ok = false;
        }
      }
      if (ok) return true;
    }
  }
  return false;
}

function shapelessMatch(grid: Grid, pattern: BlockId[]): boolean {
  const need = new Map<BlockId, number>();
  for (const id of pattern) {
    if (!id) continue;
    need.set(id, (need.get(id) ?? 0) + 1);
  }
  const have = new Map<BlockId, number>();
  for (const id of grid) {
    if (!id) continue;
    have.set(id, (have.get(id) ?? 0) + 1);
  }
  if (need.size !== have.size) return false;
  for (const [id, n] of need) {
    if ((have.get(id) ?? 0) !== n) return false;
  }
  return true;
}

function pad2to3(p: BlockId[]): BlockId[] {
  return [p[0]!, p[1]!, 0, p[2]!, p[3]!, 0, 0, 0, 0];
}

export const RECIPES_2: Recipe[] = [
  { pattern: [5], result: 9, count: 4, shapeless: true },
  { pattern: [9, 0, 9, 0], result: 20, count: 4 },
  { pattern: [9, 9, 9, 9], result: 10, count: 1 },
];

export const RECIPES_3: Recipe[] = [
  { pattern: [5], result: 9, count: 4, shapeless: true },
  { pattern: [9, 0, 9, 0], result: 20, count: 4 },
  { pattern: [9, 9, 9, 9], result: 10, count: 1 },
  { pattern: [9, 9, 9, 0, 20, 0, 0, 20, 0], result: 21, count: 1 },
  { pattern: [22, 16], result: 23, count: 1, shapeless: true },
];

export function matchRecipe(grid: Grid, table: "2" | "3"): { result: BlockId; count: number } | null {
  const size = table === "2" ? 2 : 3;
  const recipes = table === "2" ? RECIPES_2 : RECIPES_3;
  const normalized = grid.map((id) => id || AIR);

  for (const recipe of recipes) {
    if (recipe.shapeless) {
      if (shapelessMatch(normalized, recipe.pattern)) {
        return { result: recipe.result, count: recipe.count };
      }
      continue;
    }
    let pat = recipe.pattern;
    if (pat.length === 4 && size === 3) pat = pad2to3(pat);
    if (pat.length === 4 && size === 2 && shapedMatch(normalized, pat, 2)) {
      return { result: recipe.result, count: recipe.count };
    }
    if (pat.length === 9 && size === 3 && shapedMatch(normalized, pat, 3)) {
      return { result: recipe.result, count: recipe.count };
    }
  }
  return null;
}
