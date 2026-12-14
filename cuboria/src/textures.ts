import * as THREE from "three";
import type { BlockId } from "./blocks";

/** Each atlas tile is exactly 8×8 pixels (classic voxel look). */
export const TILE = 8;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;

export type FaceKind = "top" | "bottom" | "side";

/** Atlas tile indices for each textured face. */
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
  const blades = hash(lx, ly, 11) > 0.72;
  const base: Rgb = blades ? [72, 160, 58] : [86, 148, 52];
  return noiseVary(base, lx, ly, 3, 0.06);
}

function paintDirt(lx: number, ly: number): Rgb {
  const n = hash(lx, ly, 21);
  const pebble = n > 0.82;
  const dark = n < 0.18;
  const base: Rgb = pebble ? [150, 112, 68] : dark ? [108, 74, 42] : [138, 96, 56];
  return noiseVary(base, lx, ly, 5, 0.09);
}

function paintGrassSide(lx: number, ly: number): Rgb {
  // Top 3 rows grass fringe, rest dirt — readable from distance
  if (ly <= 2) {
    const fringe: Rgb =
      ly === 0
        ? hash(lx, ly, 31) > 0.4
          ? [70, 158, 52]
          : [92, 142, 48]
        : hash(lx, ly, 32) > 0.45
          ? [82, 146, 50]
          : [110, 118, 52];
    return noiseVary(fringe, lx, ly, 7, 0.05);
  }
  if (ly === 3 && hash(lx, ly, 33) > 0.5) {
    return noiseVary([96, 132, 48], lx, ly, 8, 0.04);
  }
  return paintDirt(lx, ly);
}

function paintStone(lx: number, ly: number): Rgb {
  const n = hash(lx, ly, 41);
  const crack = (lx + ly * 3) % 5 === 0 && n > 0.35;
  const base: Rgb = crack ? [102, 104, 112] : n > 0.55 ? [148, 150, 156] : [130, 132, 140];
  return noiseVary(base, lx, ly, 9, 0.07);
}

function paintSand(lx: number, ly: number): Rgb {
  const speck = hash(lx, ly, 51) > 0.82;
  const base: Rgb = speck ? [196, 178, 118] : [214, 198, 138];
  return noiseVary(base, lx, ly, 12, 0.04);
}

function paintLogSide(lx: number, ly: number): Rgb {
  const bark = lx === 0 || lx === 7 || ((lx === 3 || lx === 4) && hash(lx, ly, 61) > 0.3);
  const base: Rgb = bark ? [72, 48, 24] : [102, 70, 36];
  const ring = hash(lx, ly, 62) > 0.85 ? mix(base, [60, 40, 20], 0.4) : base;
  return noiseVary(ring, lx, ly, 13, 0.04);
}

function paintLogTop(lx: number, ly: number): Rgb {
  const cx = 3.5;
  const cy = 3.5;
  const d = Math.hypot(lx - cx, ly - cy);
  if (d < 1.2) return [168, 132, 78];
  if (d < 2.4) return [140, 104, 58];
  if (d < 3.3) return [118, 84, 46];
  return paintLogSide(lx, ly);
}

function paintLeaves(lx: number, ly: number): Rgb | null {
  // Mostly filled canopy with a few pixel holes (classic voxel leaves)
  if ((lx + ly) % 5 === 0 && hash(lx, ly, 71) > 0.55) return null;
  if (hash(lx, ly, 73) > 0.92) return null;
  const light = hash(lx, ly, 72) > 0.5;
  const base: Rgb = light ? [62, 138, 54] : [40, 108, 44];
  return noiseVary(base, lx, ly, 15, 0.05);
}

function paintBrick(lx: number, ly: number): Rgb {
  const mortarH = ly === 3 || ly === 7;
  const row = ly < 4 ? 0 : 1;
  const mortarV = row === 0 ? lx === 3 || lx === 7 : lx === 1 || lx === 5;
  if (mortarH || mortarV) return [170, 160, 148];
  const tone: Rgb = hash(lx, ly, 81) > 0.5 ? [168, 72, 52] : [148, 58, 42];
  return noiseVary(tone, lx, ly, 17, 0.04);
}

function paintSnow(lx: number, ly: number): Rgb {
  const sparkle = hash(lx, ly, 91) > 0.9;
  const base: Rgb = sparkle ? [255, 255, 255] : [232, 240, 246];
  return noiseVary(base, lx, ly, 19, 0.03);
}

function paintSnowSide(lx: number, ly: number): Rgb {
  if (ly <= 1) return paintSnow(lx, ly);
  if (ly === 2 && hash(lx, ly, 93) > 0.4) return mix(paintSnow(lx, ly), paintDirt(lx, ly), 0.35);
  return paintDirt(lx, ly);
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

  // Clear transparent
  for (let i = 0; i < data.length; i += 4) {
    data[i + 3] = 0;
  }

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

  ctx.putImageData(image, 0, 0);
  cachedCanvas = canvas;
  return canvas;
}

export function getAtlasTexture(): THREE.Texture {
  if (cachedTexture) return cachedTexture;
  const canvas = getAtlasCanvas();
  const tex = new THREE.CanvasTexture(canvas);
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
    case 1: // grass
      if (face === "top") return TEX.grassTop;
      if (face === "bottom") return TEX.dirt;
      return TEX.grassSide;
    case 2:
      return TEX.dirt;
    case 3:
      return TEX.stone;
    case 4:
      return TEX.sand;
    case 5: // log
      if (face === "top" || face === "bottom") return TEX.logTop;
      return TEX.logSide;
    case 6:
      return TEX.leaves;
    case 7:
      return TEX.brick;
    case 8: // snow
      if (face === "top") return TEX.snow;
      if (face === "bottom") return TEX.dirt;
      return TEX.snowSide;
    default:
      return TEX.stone;
  }
}

/**
 * UVs for a quad (BL, BR, TR, TL) with half-texel inset.
 * flipY=false: v=0 is the top of the atlas image.
 */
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

export function tilePreviewDataUrl(tileIndex: number, scale = 8): string {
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
