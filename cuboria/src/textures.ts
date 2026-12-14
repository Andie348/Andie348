import * as THREE from "three";
import type { BlockId } from "./blocks";

/** Each atlas tile is exactly 16×16 pixels. */
export const TILE = 16;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;

export type FaceKind = "top" | "bottom" | "side";

export const TEX = {
  grassTop: 0,
  grassSide: 1,
  dirt: 2,
  stone: 3,
  sand: 4,
  logSide: 5,
  logTop: 6,
  leaves: 7,
  brick: 8,
  snow: 9,
  snowSide: 10,
  crack0: 11,
  crack1: 12,
  crack2: 13,
  crack3: 14,
  crack4: 15,
} as const;

type Rgb = [number, number, number];

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, n | 0));
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function hash(x: number, y: number, seed: number): number {
  let n = x * 374761393 + y * 668265263 + seed * 982451653;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function setPx(
  data: Uint8ClampedArray,
  atlasW: number,
  px: number,
  py: number,
  rgb: Rgb,
  a = 255,
): void {
  const i = (py * atlasW + px) * 4;
  data[i] = clampByte(rgb[0]);
  data[i + 1] = clampByte(rgb[1]);
  data[i + 2] = clampByte(rgb[2]);
  data[i + 3] = a;
}

function fillTile(
  data: Uint8ClampedArray,
  atlasW: number,
  tileIndex: number,
  paint: (lx: number, ly: number) => Rgb | null,
): void {
  const col = tileIndex % ATLAS_COLS;
  const row = (tileIndex / ATLAS_COLS) | 0;
  const ox = col * TILE;
  const oy = row * TILE;
  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      const rgb = paint(lx, ly);
      if (rgb) setPx(data, atlasW, ox + lx, oy + ly, rgb);
      else setPx(data, atlasW, ox + lx, oy + ly, [0, 0, 0], 0);
    }
  }
}

function noiseVary(base: Rgb, lx: number, ly: number, seed: number, amount: number): Rgb {
  const n = hash(lx, ly, seed) * 2 - 1;
  return [
    base[0] + n * amount * 255,
    base[1] + n * amount * 255,
    base[2] + n * amount * 255,
  ];
}

function paintGrassTop(lx: number, ly: number): Rgb {
  const n = hash(lx, ly, 11);
  const blade = n > 0.78 || ((lx + ly * 3) % 7 === 0 && n > 0.45);
  const base: Rgb = blade ? [66, 168, 54] : n > 0.4 ? [92, 158, 58] : [78, 142, 48];
  return noiseVary(base, lx, ly, 3, 0.05);
}

function paintDirt(lx: number, ly: number): Rgb {
  const n = hash(lx, ly, 21);
  const pebble = n > 0.86;
  const dark = n < 0.14;
  const base: Rgb = pebble ? [158, 118, 72] : dark ? [112, 76, 44] : [140, 98, 58];
  // tiny roots
  if ((lx + ly * 5) % 11 === 0 && n > 0.5) return mix(base, [86, 58, 30], 0.35);
  return noiseVary(base, lx, ly, 5, 0.08);
}

function paintGrassSide(lx: number, ly: number): Rgb {
  // Top ~5 rows grass fringe over dirt
  if (ly <= 4) {
    const fringe: Rgb =
      ly <= 1
        ? hash(lx, ly, 31) > 0.35
          ? [68, 162, 52]
          : [98, 148, 50]
        : ly <= 3
          ? hash(lx, ly, 32) > 0.4
            ? [86, 148, 52]
            : [118, 126, 54]
          : mix(paintDirt(lx, ly), [90, 140, 50], 0.45);
    return noiseVary(fringe, lx, ly, 7, 0.04);
  }
  return paintDirt(lx, ly);
}

function paintStone(lx: number, ly: number): Rgb {
  const n = hash(lx, ly, 41);
  const crack = ((lx * 3 + ly * 5) % 9 === 0 || (lx + ly) % 13 === 0) && n > 0.4;
  const base: Rgb = crack ? [98, 100, 108] : n > 0.6 ? [154, 156, 162] : [132, 134, 142];
  return noiseVary(base, lx, ly, 9, 0.06);
}

function paintSand(lx: number, ly: number): Rgb {
  const n = hash(lx, ly, 51);
  const speck = n > 0.84;
  const base: Rgb = speck ? [190, 172, 112] : n < 0.2 ? [228, 214, 156] : [214, 198, 138];
  return noiseVary(base, lx, ly, 12, 0.04);
}

function paintLogSide(lx: number, ly: number): Rgb {
  const edge = lx <= 1 || lx >= 14;
  const groove = lx === 5 || lx === 6 || lx === 10 || lx === 11;
  const knot = hash(lx, ly, 61) > 0.93 && lx > 3 && lx < 12;
  let base: Rgb = edge ? [68, 44, 22] : groove ? [88, 58, 28] : [118, 78, 40];
  if (knot) base = [62, 40, 18];
  // vertical bark noise
  if (hash(lx, ly, 62) > 0.88) base = mix(base, [54, 34, 16], 0.5);
  return noiseVary(base, lx, ly, 13, 0.04);
}

function paintLogTop(lx: number, ly: number): Rgb {
  const cx = 7.5;
  const cy = 7.5;
  const d = Math.hypot(lx - cx, ly - cy);
  if (d < 2.2) return noiseVary([176, 138, 82], lx, ly, 14, 0.03);
  if (d < 4.2) return noiseVary([148, 112, 64], lx, ly, 14, 0.03);
  if (d < 6.0) return noiseVary([124, 90, 50], lx, ly, 14, 0.03);
  if (d < 7.2) return noiseVary([96, 68, 36], lx, ly, 14, 0.03);
  return paintLogSide(lx, ly);
}

function paintLeaves(lx: number, ly: number): Rgb | null {
  if (hash(lx, ly, 71) > 0.9) return null;
  if ((lx + ly * 2) % 9 === 0 && hash(lx, ly, 73) > 0.5) return null;
  const light = hash(lx, ly, 72) > 0.48;
  const base: Rgb = light ? [70, 148, 58] : [42, 112, 46];
  return noiseVary(base, lx, ly, 15, 0.05);
}

function paintBrick(lx: number, ly: number): Rgb {
  const mortarH = ly === 7 || ly === 15;
  const row = ly < 8 ? 0 : 1;
  const mortarV = row === 0 ? lx === 7 || lx === 15 : lx === 3 || lx === 11;
  if (mortarH || mortarV) return [176, 166, 152];
  const tone: Rgb = hash(lx, ly, 81) > 0.5 ? [172, 74, 54] : [150, 58, 42];
  return noiseVary(tone, lx, ly, 17, 0.04);
}

function paintSnow(lx: number, ly: number): Rgb {
  const sparkle = hash(lx, ly, 91) > 0.92;
  const base: Rgb = sparkle ? [255, 255, 255] : hash(lx, ly, 92) > 0.5 ? [236, 244, 250] : [224, 232, 240];
  return noiseVary(base, lx, ly, 19, 0.025);
}

function paintSnowSide(lx: number, ly: number): Rgb {
  if (ly <= 3) return paintSnow(lx, ly);
  if (ly <= 5) return mix(paintSnow(lx, ly), paintDirt(lx, ly), (ly - 3) / 3);
  return paintDirt(lx, ly);
}

function paintCrack(stage: number, lx: number, ly: number): Rgb | null {
  // Progressive crack overlay (white lines on transparent)
  const paths: Array<Array<[number, number]>> = [
    [[3, 1], [4, 4], [6, 7], [5, 10], [7, 14]],
    [[12, 2], [11, 5], [13, 8], [10, 11], [12, 15]],
    [[1, 8], [4, 9], [8, 8], [11, 10], [14, 9]],
    [[8, 1], [8, 5], [7, 9], [9, 12], [8, 15]],
    [[2, 14], [5, 12], [9, 13], [13, 11]],
  ];
  const use = paths.slice(0, stage + 1);
  for (const path of use) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]!;
      const b = path[i + 1]!;
      const steps = 8;
      for (let s = 0; s <= steps; s++) {
        const x = Math.round(a[0] + ((b[0] - a[0]) * s) / steps);
        const y = Math.round(a[1] + ((b[1] - a[1]) * s) / steps);
        if (Math.abs(x - lx) <= 0 && Math.abs(y - ly) <= 0) return [30, 30, 30];
        if (Math.abs(x - lx) + Math.abs(y - ly) === 1 && hash(lx, ly, 100 + stage) > 0.55) {
          return [50, 50, 50];
        }
      }
    }
  }
  return null;
}

let cachedTexture: THREE.Texture | null = null;
let cachedCanvas: HTMLCanvasElement | null = null;

export function getAtlasCanvas(): HTMLCanvasElement {
  if (cachedCanvas) return cachedCanvas;

  const atlasW = ATLAS_COLS * TILE;
  const atlasH = ATLAS_ROWS * TILE;
  const canvas = document.createElement("canvas");
  canvas.width = atlasW;
  canvas.height = atlasH;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(atlasW, atlasH);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) data[i + 3] = 0;

  fillTile(data, atlasW, TEX.grassTop, paintGrassTop);
  fillTile(data, atlasW, TEX.grassSide, paintGrassSide);
  fillTile(data, atlasW, TEX.dirt, paintDirt);
  fillTile(data, atlasW, TEX.stone, paintStone);
  fillTile(data, atlasW, TEX.sand, paintSand);
  fillTile(data, atlasW, TEX.logSide, paintLogSide);
  fillTile(data, atlasW, TEX.logTop, paintLogTop);
  fillTile(data, atlasW, TEX.leaves, paintLeaves);
  fillTile(data, atlasW, TEX.brick, paintBrick);
  fillTile(data, atlasW, TEX.snow, paintSnow);
  fillTile(data, atlasW, TEX.snowSide, paintSnowSide);
  fillTile(data, atlasW, TEX.crack0, (x, y) => paintCrack(0, x, y));
  fillTile(data, atlasW, TEX.crack1, (x, y) => paintCrack(1, x, y));
  fillTile(data, atlasW, TEX.crack2, (x, y) => paintCrack(2, x, y));
  fillTile(data, atlasW, TEX.crack3, (x, y) => paintCrack(3, x, y));
  fillTile(data, atlasW, TEX.crack4, (x, y) => paintCrack(4, x, y));

  ctx.putImageData(image, 0, 0);
  cachedCanvas = canvas;
  return canvas;
}

export function getAtlasTexture(): THREE.Texture {
  if (cachedTexture) return cachedTexture;
  const tex = new THREE.CanvasTexture(getAtlasCanvas());
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedTexture = tex;
  return tex;
}

export function tileIndexFor(blockId: BlockId, face: FaceKind): number {
  switch (blockId) {
    case 1:
      if (face === "top") return TEX.grassTop;
      if (face === "bottom") return TEX.dirt;
      return TEX.grassSide;
    case 2:
      return TEX.dirt;
    case 3:
      return TEX.stone;
    case 4:
      return TEX.sand;
    case 5:
      if (face === "top" || face === "bottom") return TEX.logTop;
      return TEX.logSide;
    case 6:
      return TEX.leaves;
    case 7:
      return TEX.brick;
    case 8:
      if (face === "top") return TEX.snow;
      if (face === "bottom") return TEX.dirt;
      return TEX.snowSide;
    default:
      return TEX.stone;
  }
}

export function crackTile(stage: number): number {
  const s = Math.max(0, Math.min(4, stage));
  return TEX.crack0 + s;
}

export function tileUVs(tileIndex: number): Array<[number, number]> {
  const col = tileIndex % ATLAS_COLS;
  const row = (tileIndex / ATLAS_COLS) | 0;
  const insetU = 0.5 / (ATLAS_COLS * TILE);
  const insetV = 0.5 / (ATLAS_ROWS * TILE);
  const u0 = col / ATLAS_COLS + insetU;
  const u1 = (col + 1) / ATLAS_COLS - insetU;
  const vTop = row / ATLAS_ROWS + insetV;
  const vBot = (row + 1) / ATLAS_ROWS - insetV;
  return [
    [u0, vBot],
    [u1, vBot],
    [u1, vTop],
    [u0, vTop],
  ];
}

export function tilePreviewDataUrl(tileIndex: number, scale = 4): string {
  const src = getAtlasCanvas();
  const col = tileIndex % ATLAS_COLS;
  const row = (tileIndex / ATLAS_COLS) | 0;
  const out = document.createElement("canvas");
  out.width = TILE * scale;
  out.height = TILE * scale;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, col * TILE, row * TILE, TILE, TILE, 0, 0, out.width, out.height);
  return out.toDataURL();
}
