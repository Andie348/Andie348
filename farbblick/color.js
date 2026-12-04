/**
 * Map RGB → German everyday color names with hue/sat/light thresholds.
 */
(function (global) {
  "use strict";

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function rgbToHex(r, g, b) {
    const h = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
    return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
  }

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
          break;
        case g:
          h = ((b - r) / d + 2) / 6;
          break;
        default:
          h = ((r - g) / d + 4) / 6;
      }
    }

    return {
      h: h * 360,
      s: s * 100,
      l: l * 100,
    };
  }

  /**
   * @returns {{ name: string, category: string, hex: string, hsl: {h:number,s:number,l:number} }}
   */
  function nameColor(r, g, b) {
    const hsl = rgbToHsl(r, g, b);
    const { h, s, l } = hsl;
    const hex = rgbToHex(r, g, b);

    // Neutrals first — warm phone lighting can tint black print slightly;
    // keep near-black readings on Schwarz/Dunkelgrau instead of Braun.
    if (l <= 10 || (l <= 18 && s <= 28)) {
      return { name: "Schwarz", category: "Neutral", hex, hsl };
    }
    if (l >= 93 && s <= 18) {
      return { name: "Weiß", category: "Neutral", hex, hsl };
    }
    if (s <= 14 || (l <= 28 && s <= 22)) {
      if (l < 35) return { name: "Dunkelgrau", category: "Neutral", hex, hsl };
      if (l > 70) return { name: "Hellgrau", category: "Neutral", hex, hsl };
      return { name: "Grau", category: "Neutral", hex, hsl };
    }

    // Brown: orange-ish hue, muted, medium-dark
    if (h >= 12 && h < 55 && l < 42 && s >= 12 && s < 55) {
      return { name: "Braun", category: "Erdig", hex, hsl };
    }
    if (h >= 20 && h < 50 && l < 32 && s >= 20) {
      return { name: "Braun", category: "Erdig", hex, hsl };
    }

    // Beige / cream
    if (h >= 25 && h < 55 && l >= 70 && s >= 12 && s < 45) {
      return { name: "Beige", category: "Erdig", hex, hsl };
    }

    // Pink / Rosa before red for light reds
    if ((h >= 320 || h < 20) && l >= 55 && s >= 20) {
      if (h >= 300 && h < 340 && l >= 45) {
        return { name: "Rosa", category: "Warm", hex, hsl };
      }
      if ((h >= 330 || h < 18) && l >= 58) {
        return { name: "Rosa", category: "Warm", hex, hsl };
      }
    }

    // Magenta / fuchsia leaning purple-pink
    if (h >= 295 && h < 330 && s >= 25) {
      if (l >= 55) return { name: "Rosa", category: "Warm", hex, hsl };
      return { name: "Magenta", category: "Kräftig", hex, hsl };
    }

    let name;
    let category;

    if (h < 12 || h >= 345) {
      name = l < 28 ? "Dunkelrot" : l > 70 ? "Hellrot" : "Rot";
      category = "Warm";
    } else if (h < 38) {
      name = l < 35 && s < 60 ? "Braun" : "Orange";
      category = name === "Braun" ? "Erdig" : "Warm";
    } else if (h < 68) {
      name = l > 78 && s < 55 ? "Creme" : "Gelb";
      category = "Warm";
    } else if (h < 95) {
      name = "Gelbgrün";
      category = "Frisch";
    } else if (h < 155) {
      name = l < 28 ? "Dunkelgrün" : l > 72 ? "Hellgrün" : "Grün";
      category = "Frisch";
    } else if (h < 178) {
      name = "Türkis";
      category = "Kühl";
    } else if (h < 205) {
      name = "Cyan";
      category = "Kühl";
    } else if (h < 255) {
      name = l < 28 ? "Dunkelblau" : l > 72 ? "Hellblau" : "Blau";
      category = "Kühl";
    } else if (h < 285) {
      name = "Lila";
      category = "Kräftig";
    } else {
      name = "Violett";
      category = "Kräftig";
    }

    return { name, category, hex, hsl };
  }

  function averageRgb(data) {
    let r = 0;
    let g = 0;
    let b = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    return {
      r: r / pixels,
      g: g / pixels,
      b: b / pixels,
    };
  }

  /**
   * Crosshair probe: prefer printed ink or chromatic marks over paper/AA.
   * A plain window average on thin black text reads as gray; this keeps the
   * darkest ink cluster (or strongest chroma) when present under the probe.
   */
  function sampleMeaningfulRgb(data) {
    const pixels = data.length / 4;
    if (!pixels) return { r: 0, g: 0, b: 0 };
    if (pixels <= 4) return averageRgb(data);

    const list = new Array(pixels);
    let sumY = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const y = luminance(r, g, b);
      const hsl = rgbToHsl(r, g, b);
      list[p] = { r, g, b, y, s: hsl.s, l: hsl.l };
      sumY += y;
    }

    // Local paper ≈ brightest quartile median (robust to a few speculars).
    const byY = list.slice().sort((a, b) => b.y - a.y);
    const brightN = Math.max(1, Math.ceil(pixels * 0.25));
    const paperY = byY[Math.floor(brightN / 2)].y;
    const meanY = sumY / pixels;

    const ink = [];
    const chroma = [];
    for (let p = 0; p < pixels; p += 1) {
      const px = list[p];
      const inkGap = paperY - px.y;
      const range = Math.max(px.r, px.g, px.b) - Math.min(px.r, px.g, px.b);
      // Printed / pen ink: clearly darker than local paper. Warm phone lighting
      // can lift HSL saturation on black print — trust low RGB range instead.
      // Thin AA glyphs often leave only a few dark pixels in the probe window.
      if (
        inkGap >= 16 &&
        px.y <= Math.min(150, paperY - 16) &&
        (range <= 52 || px.s <= 34 || px.y <= 95)
      ) {
        ink.push(px);
      }
      // Marker / highlighter / colored pencil under the probe.
      if (px.s >= 16 && range >= 28 && px.l >= 10 && px.l <= 92 && inkGap >= 6) {
        chroma.push(px);
      }
    }

    function meanOf(arr) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < arr.length; i += 1) {
        r += arr[i].r;
        g += arr[i].g;
        b += arr[i].b;
      }
      return { r: r / arr.length, g: g / arr.length, b: b / arr.length };
    }

    // Prefer ink when a dark cluster exists — even a few glyph cores beat AA gray.
    if (ink.length >= Math.max(1, Math.ceil(pixels * 0.04))) {
      ink.sort((a, b) => a.y - b.y);
      const take = Math.max(1, Math.ceil(ink.length * 0.6));
      return meanOf(ink.slice(0, take));
    }

    if (chroma.length >= Math.max(2, Math.ceil(pixels * 0.1))) {
      chroma.sort((a, b) => b.s - a.s || a.y - b.y);
      const take = Math.max(2, Math.ceil(chroma.length * 0.45));
      return meanOf(chroma.slice(0, take));
    }

    // No clear mark: slight center bias via darker-half mean if mixed, else full avg.
    if (meanY < paperY - 8) {
      byY.sort((a, b) => a.y - b.y);
      return meanOf(byY.slice(0, Math.max(2, Math.ceil(pixels * 0.35))));
    }
    return averageRgb(data);
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 100) / 100;
    l = clamp(l, 0, 100) / 100;
    if (s === 0) {
      const v = Math.round(l * 255);
      return { r: v, g: v, b: v };
    }
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hk = h / 360;
    return {
      r: Math.round(hue2rgb(p, q, hk + 1 / 3) * 255),
      g: Math.round(hue2rgb(p, q, hk) * 255),
      b: Math.round(hue2rgb(p, q, hk - 1 / 3) * 255),
    };
  }

  /**
   * CVD-safe solids for remapped drawing strokes/fills (protanopia / deuteranopia).
   * Hybrid of Okabe–Ito + IBM Design Language categorical colors, chosen so every
   * chroma target stays distinct along luminance + blue–yellow (a* collapses).
   * Paper, black ink and gray stay untouched (not remap destinations).
   *
   * Deliberately avoids Okabe yellow (#F0E442) and bluish-green (#009E73) as
   * destinations — those two often collapse for red–green viewers.
   */
  const SAFE_PALETTE = [
    { r: 0, g: 0, b: 0 }, // Schwarz / Tinte (naming / detection only)
    { r: 255, g: 255, b: 255 }, // Weiß / Papier
    { r: 153, g: 153, b: 153 }, // Grau
    { r: 0, g: 114, b: 178 }, // Blau Okabe #0072B2 — dark cool (← Grün)
    { r: 100, g: 143, b: 255 }, // IBM Blue #648FFF — mid cool (← helles Blau)
    { r: 86, g: 180, b: 233 }, // Sky Okabe #56B4E9 — light cool (← Cyan/Türkis)
    { r: 255, g: 176, b: 0 }, // Gold IBM #FFB000 — light warm (← Gelb)
    { r: 254, g: 97, b: 0 }, // Orange IBM #FE6100 — mid warm (← Orange)
    { r: 160, g: 50, b: 0 }, // Dunkles Vermillion — dark warm (← Rot; L tief vs. Orange)
    { r: 204, g: 121, b: 167 }, // Magenta Okabe #CC79A7 (← Magenta/Rosa)
    { r: 120, g: 94, b: 240 }, // Purple IBM #785EF0 (← Lila/Violett)
  ];

  const CHROMA_SAFE = SAFE_PALETTE.slice(3);
  const SAFE_BLUE = SAFE_PALETTE[3];
  const SAFE_IBM_BLUE = SAFE_PALETTE[4];
  const SAFE_SKY = SAFE_PALETTE[5];
  const SAFE_GOLD = SAFE_PALETTE[6];
  const SAFE_ORANGE = SAFE_PALETTE[7];
  const SAFE_VERMILION = SAFE_PALETTE[8];
  const SAFE_MAGENTA = SAFE_PALETTE[9];
  const SAFE_PURPLE = SAFE_PALETTE[10];

  /** Human-readable remap guide (original family → destination). Labels stay original. */
  const REMAP_GUIDE = [
    { from: "Rot", to: "Vermillion", rgb: SAFE_VERMILION },
    { from: "Orange", to: "Orange", rgb: SAFE_ORANGE },
    { from: "Gelb", to: "Gold", rgb: SAFE_GOLD },
    { from: "Grün", to: "Blau", rgb: SAFE_BLUE },
    { from: "Cyan / Türkis", to: "Himmelblau", rgb: SAFE_SKY },
    { from: "Blau", to: "IBM-Blau", rgb: SAFE_IBM_BLUE },
    { from: "Lila / Violett", to: "Violett", rgb: SAFE_PURPLE },
    { from: "Magenta / Rosa", to: "Magenta", rgb: SAFE_MAGENTA },
  ];

  function luminance(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function hueBucket(h) {
    return Math.floor((((h % 360) + 360) % 360) / 30);
  }

  function chromaDist(r, g, b, pr, pg, pb) {
    return Math.abs(r - pr) + Math.abs(g - pg) + Math.abs(b - pb);
  }

  /**
   * Estimate worksheet paper color from bright, low-chroma pixels.
   * Warm cream paper has high HSL saturation near white, so we key off
   * RGB channel range instead of HSL S. Prefer the bright quartile.
   */
  function estimatePaper(imageData) {
    const { width: w, height: h, data } = imageData;
    if (!w || !h) return { r: 255, g: 255, b: 255, y: 255 };

    const stepX = Math.max(1, Math.floor(w / 96));
    const stepY = Math.max(1, Math.floor(h / 96));
    const samples = [];

    for (let y = 0; y < h; y += stepY) {
      for (let x = 0; x < w; x += stepX) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const yv = luminance(r, g, b);
        const range = Math.max(r, g, b) - Math.min(r, g, b);
        // Cream/off-white paper: bright with modest RGB spread (not neon wash).
        if (yv >= 198 && range <= 42) samples.push({ r, g, b, y: yv });
      }
    }

    if (samples.length < 12) return { r: 255, g: 255, b: 255, y: 255 };

    samples.sort((a, b) => b.y - a.y);
    // Median of the brightest quartile ≈ lit paper, not soft shadows.
    const topN = Math.max(12, Math.ceil(samples.length * 0.25));
    const pick = samples[Math.floor(topN / 2)];
    return { r: pick.r, g: pick.g, b: pick.b, y: pick.y };
  }

  /**
   * True when the pixel sits on a dark strip/logo rather than white paper.
   * Uses a cheap local luminance vote so StudySmarter-style bars stay untouched.
   */
  function onDarkSupport(data, w, h, x, y) {
    let dark = 0;
    let seen = 0;
    for (let dy = -3; dy <= 3; dy += 3) {
      for (let dx = -4; dx <= 4; dx += 4) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const i = (yy * w + xx) * 4;
        seen += 1;
        if (luminance(data[i], data[i + 1], data[i + 2]) < 90) dark += 1;
      }
    }
    return seen > 0 && dark / seen >= 0.45;
  }

  /**
   * Soft shadows / uneven lighting darken paper roughly evenly across RGB.
   * Highlighter washes shift one channel (often blue drops) much more.
   * Also catches cool/warm ambient casts that raise one channel slightly.
   */
  function isNeutralPaperShadow(r, g, b, paper) {
    const dr = r - paper.r;
    const dg = g - paper.g;
    const db = b - paper.b;
    const absMean = (Math.abs(dr) + Math.abs(dg) + Math.abs(db)) / 3;
    if (absMean < 4 || absMean > 48) return false;
    const spread = Math.abs(Math.abs(dr) - absMean) + Math.abs(Math.abs(dg) - absMean) + Math.abs(Math.abs(db) - absMean);
    // Near-uniform channel shift → lighting / fold, not a colored wash.
    if (spread <= 16) return true;
    // Classic darkening shadow (all channels drop together).
    const dropR = paper.r - r;
    const dropG = paper.g - g;
    const dropB = paper.b - b;
    if (dropR < -2 || dropG < -2 || dropB < -2) return false;
    const mean = (Math.max(0, dropR) + Math.max(0, dropG) + Math.max(0, dropB)) / 3;
    if (mean < 5 || mean > 55) return false;
    const dropSpread =
      Math.abs(Math.max(0, dropR) - mean) +
      Math.abs(Math.max(0, dropG) - mean) +
      Math.abs(Math.max(0, dropB) - mean);
    return dropSpread <= 14;
  }

  /**
   * "Special colors on paper": marker lines, fills, circles, dots.
   * Neutrals (paper / black print), desk background, and ink on dark bars
   * are never special. Thresholds are relative to the estimated paper color.
   */
  function isSpecialColor(r, g, b, paper, onDark) {
    if (onDark) return false;
    const y = luminance(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    const paperDelta = chromaDist(r, g, b, paper.r, paper.g, paper.b);
    const paperY = paper.y || 255;
    const range = Math.max(r, g, b) - Math.min(r, g, b);

    // Close to paper → background (use RGB range; cream paper has high HSL S)
    if (paperDelta < 24 && range <= 30) return false;
    if (y >= paperY - 8 && range <= 32) return false;
    // Near-white / cream paper grain brighter than the estimate
    if (y >= paperY - 2 && range < 55 && hsl.l >= 86) return false;
    // Soft warm/cool lighting on blank paper must not become a "fill".
    if (isNeutralPaperShadow(r, g, b, paper) && range < 40) return false;
    // Desk / table around a worksheet: darker than paper and not marker-strong.
    if (y < paperY - 55 && hsl.s < 45 && range < 70) return false;

    // Gray / black print (labels printed in black stay untouched)
    if (hsl.s < 12 && range < 28) return false;
    if (y <= 48 && hsl.s < 40) return false;
    // Muted dark-teal / navy logo glyphs on otherwise bright pages
    if (y <= 115 && hsl.s < 42 && hsl.l < 48) return false;

    // Saturated drawing ink (markers, pens) — needs clear channel separation
    if (hsl.s >= 26 && hsl.l >= 14 && hsl.l <= 88 && paperDelta >= 32 && range >= 36) {
      return true;
    }
    // Fineliner / thin diagram AA: slightly softer chroma than solid markers,
    // but still clearly off paper (not a lighting wash). Stay near paper Y.
    if (
      ((hsl.s >= 22 && range >= 28) || (hsl.s >= 28 && range >= 22)) &&
      hsl.l >= 18 &&
      hsl.l <= 84 &&
      paperDelta >= 30 &&
      y <= paperY - 6 &&
      y >= paperY - 90 &&
      !isNeutralPaperShadow(r, g, b, paper)
    ) {
      return true;
    }
    // Pale highlighter / tinted wash: clear tint vs paper, not a soft shadow,
    // cool desk cast, or JPEG grain that dilates into a spray on blank paper.
    if (
      range >= 48 &&
      hsl.s >= 22 &&
      hsl.l >= 58 &&
      hsl.l <= 90 &&
      paperDelta >= 44 &&
      y <= paperY - 6 &&
      y >= paperY - 45 &&
      !isNeutralPaperShadow(r, g, b, paper)
    ) {
      return true;
    }
    return false;
  }

  function find(parent, i) {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    let cur = i;
    while (cur !== root) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  }

  function union(parent, a, b) {
    const ra = find(parent, a);
    const rb = find(parent, b);
    if (ra !== rb) parent[rb] = ra;
  }

  function bucketsClose(a, b) {
    const db = Math.abs(a - b);
    return db <= 1 || db >= 11;
  }

  /**
   * Approximate mean stroke width via a few binary erosions on the
   * component bbox only. Thin ink erodes away fast; solid fills survive.
   */
  function meanStrokeWidth(w, h, pixels, minX, minY, maxX, maxY) {
    if (!pixels.length) return 0;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const alive = new Uint8Array(bw * bh);
    for (let i = 0; i < pixels.length; i += 1) {
      const p = pixels[i];
      const x = (p % w) - minX;
      const y = ((p / w) | 0) - minY;
      alive[y * bw + x] = 1;
    }

    let remaining = pixels.length;
    let weighted = 0;
    const maxIter = 5;
    const next = new Uint8Array(bw * bh);
    for (let iter = 1; iter <= maxIter && remaining > 0; iter += 1) {
      next.fill(0);
      let kept = 0;
      for (let y = 0; y < bh; y += 1) {
        for (let x = 0; x < bw; x += 1) {
          const i = y * bw + x;
          if (!alive[i]) continue;
          const edge =
            x === 0 ||
            y === 0 ||
            x === bw - 1 ||
            y === bh - 1 ||
            !alive[i - 1] ||
            !alive[i + 1] ||
            !alive[i - bw] ||
            !alive[i + bw];
          if (edge) continue;
          next[i] = 1;
          kept += 1;
        }
      }
      const eroded = remaining - kept;
      weighted += eroded * iter;
      remaining = kept;
      alive.set(next);
      if (eroded === 0) break;
    }
    weighted += remaining * (maxIter + 1);
    return weighted / Math.max(1, pixels.length);
  }

  /** 4-connected erode — breaks 1px AA bridges between labels and strokes. */
  function erodeSpecial(special, w, h) {
    const out = new Uint8Array(special.length);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const p = y * w + x;
        if (!special[p]) continue;
        if (special[p - 1] && special[p + 1] && special[p - w] && special[p + w]) out[p] = 1;
      }
    }
    return out;
  }

  /**
   * Re-seed 1px fineliner ridges wiped by 4-erode (horizontal/vertical/diagonal
   * chains). Keeps thin diagram strokes in the component graph without bringing
   * back soft AA bridges that only touch on a single corner.
   */
  function seedThinRidges(special, seed, w, h) {
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const p = y * w + x;
        if (!special[p] || seed[p]) continue;
        const L = special[p - 1];
        const R = special[p + 1];
        const U = special[p - w];
        const D = special[p + w];
        const n4 = (L ? 1 : 0) + (R ? 1 : 0) + (U ? 1 : 0) + (D ? 1 : 0);
        // Classic 1px stroke: opposite neighbors, open on the other axis.
        const hvRidge = (L && R && !U && !D) || (U && D && !L && !R);
        // Short diagonal / stepped AA of a thin colored line.
        const diagRidge =
          n4 >= 1 &&
          n4 <= 2 &&
          (special[p - w - 1] || special[p - w + 1] || special[p + w - 1] || special[p + w + 1]);
        if (hvRidge || (diagRidge && n4 >= 1)) seed[p] = 1;
      }
    }
    return seed;
  }

  /**
   * Build a mask of drawing strokes/fills vs text-like glyphs.
   * Classical CV heuristics only (paper estimate, local dark support,
   * stroke-width, component shape, erode-to-split AA bridges) — no cloud API.
   */
  function buildDrawingMask(imageData) {
    const { width: w, height: h, data } = imageData;
    const n = w * h;
    const special = new Uint8Array(n);
    const buckets = new Int8Array(n);
    const paper = estimatePaper(imageData);

    for (let p = 0; p < n; p += 1) {
      buckets[p] = -1;
      const i = p * 4;
      const x = p % w;
      const y = (p / w) | 0;
      const dark = onDarkSupport(data, w, h, x, y);
      if (!isSpecialColor(data[i], data[i + 1], data[i + 2], paper, dark)) continue;
      special[p] = 1;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      buckets[p] = hueBucket(hsl.h);
    }

    // Erode first so label↔stroke AA bridges split before components are formed,
    // then put 1px fineliner ridges back so thin diagram strokes stay as seeds.
    const seed = seedThinRidges(special, erodeSpecial(special, w, h), w, h);
    const parent = new Int32Array(n);
    for (let p = 0; p < n; p += 1) parent[p] = p;

    // 8-connected components on eroded seeds, neighboring hue buckets
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x;
        if (!seed[p]) continue;
        const b0 = buckets[p];
        for (let dy = 0; dy <= 1; dy += 1) {
          for (let dx = dy === 0 ? 1 : -1; dx <= 1; dx += 1) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const q = yy * w + xx;
            if (!seed[q]) continue;
            if (bucketsClose(buckets[q], b0)) union(parent, p, q);
          }
        }
      }
    }

    const comps = new Map();
    const pixelsByRoot = new Map();
    for (let p = 0; p < n; p += 1) {
      if (!seed[p]) continue;
      const root = find(parent, p);
      let c = comps.get(root);
      if (!c) {
        c = {
          root,
          area: 0,
          minX: w,
          minY: h,
          maxX: 0,
          maxY: 0,
          sumX: 0,
          sumY: 0,
          sumBucket: 0,
          sumSat: 0,
          sumPaperDelta: 0,
          perimeter: 0,
        };
        comps.set(root, c);
        pixelsByRoot.set(root, []);
      }
      const x = p % w;
      const y = (p / w) | 0;
      const i = p * 4;
      const hslPx = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      c.area += 1;
      c.sumX += x;
      c.sumY += y;
      c.sumBucket += buckets[p];
      c.sumSat += hslPx.s;
      c.sumPaperDelta += chromaDist(data[i], data[i + 1], data[i + 2], paper.r, paper.g, paper.b);
      if (x < c.minX) c.minX = x;
      if (y < c.minY) c.minY = y;
      if (x > c.maxX) c.maxX = x;
      if (y > c.maxY) c.maxY = y;
      pixelsByRoot.get(root).push(p);

      const left = x > 0 && seed[p - 1];
      const right = x + 1 < w && seed[p + 1];
      const up = y > 0 && seed[p - w];
      const down = y + 1 < h && seed[p + w];
      if (!left || !right || !up || !down) c.perimeter += 1;
    }

    const minDim = Math.min(w, h);
    const drawingRoots = new Set();
    const list = [...comps.values()];

    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      const bw = c.maxX - c.minX + 1;
      const bh = c.maxY - c.minY + 1;
      const span = Math.max(bw, bh);
      const shortSide = Math.min(bw, bh);
      const boxArea = Math.max(1, bw * bh);
      const fillRatio = c.area / boxArea;
      const elongation = span / Math.max(1, shortSide);
      const meanBucket = c.sumBucket / c.area;
      const meanSat = c.sumSat / c.area;
      const meanPaperDelta = c.sumPaperDelta / c.area;
      const periRatio = c.perimeter / Math.max(1, c.area);
      const strokeW = meanStrokeWidth(
        w,
        h,
        pixelsByRoot.get(c.root) || [],
        c.minX,
        c.minY,
        c.maxX,
        c.maxY
      );

      // Long / thin strokes: include fineliner fragments (low strokeW, modest span).
      const isLongStroke =
        span >= minDim * 0.12 ||
        (elongation >= 2.2 && span >= 16 && strokeW <= 4.5) ||
        (strokeW <= 1.8 && elongation >= 1.8 && span >= 12 && meanSat >= 15 && fillRatio <= 0.55);
      // Diffuse lighting / desk / cool cast clouds: large, modest chroma — not drawing.
      const isWashyShadowBlob =
        c.area >= Math.max(280, minDim * 0.9) &&
        meanSat < 30 &&
        meanPaperDelta < 48 &&
        fillRatio >= 0.16;
      // Huge connected regions (desk, wall, table) must never count as a fill.
      const tooBigForFill = c.area >= Math.max(900, n * 0.06);
      const touchesBorder =
        c.minX <= 1 || c.minY <= 1 || c.maxX >= w - 2 || c.maxY >= h - 2;
      const borderBackground = touchesBorder && c.area >= Math.max(600, n * 0.035) && fillRatio >= 0.2;
      // Large fills need real coverage and clearer chroma than a lighting blob.
      const isLargeFill =
        !isWashyShadowBlob &&
        !tooBigForFill &&
        !borderBackground &&
        c.area >= Math.max(320, minDim * 1.15) &&
        c.area < Math.max(900, n * 0.06) &&
        fillRatio >= 0.34 &&
        strokeW >= 2.6 &&
        meanSat >= 26 &&
        meanPaperDelta >= 38;
      const isMarkerDot =
        c.area >= 4 &&
        c.area <= 140 &&
        span <= 18 &&
        fillRatio >= 0.35 &&
        elongation <= 2.4 &&
        strokeW >= 0.9;
      const isRingy =
        c.area >= 120 &&
        span >= minDim * 0.18 &&
        fillRatio <= 0.58 &&
        elongation <= 3.2 &&
        periRatio >= 0.16;
      // Broken circle/arc fragments from AA gaps
      const isArcFragment =
        c.area >= 50 &&
        span >= Math.max(28, minDim * 0.06) &&
        fillRatio <= 0.32 &&
        periRatio >= 0.2 &&
        strokeW <= 4.2;
      // Right-angle ticks / geometry annotations (L-shaped, sparse fill)
      const isGeomTick =
        c.area >= 28 &&
        c.area <= 900 &&
        span >= 10 &&
        span <= Math.max(70, minDim * 0.16) &&
        elongation <= 2.8 &&
        fillRatio >= 0.08 &&
        fillRatio <= 0.36 &&
        periRatio >= 0.2;

      // Compact letter-like: denser than sparse ticks, thin stroke, modest span.
      // Do not mark elongated fineliners as glyphs.
      const isGlyphLike =
        c.area >= 18 &&
        c.area <= 420 &&
        span <= Math.max(44, minDim * 0.1) &&
        elongation <= 2.2 &&
        fillRatio >= 0.38 &&
        fillRatio <= 0.8 &&
        strokeW <= 2.4 &&
        !isLongStroke &&
        !isLargeFill &&
        !isRingy &&
        !isArcFragment;

      c.meanBucket = meanBucket;
      c.meanSat = meanSat;
      c.meanPaperDelta = meanPaperDelta;
      c.cx = c.sumX / c.area;
      c.cy = c.sumY / c.area;
      c.span = span;
      c.bw = bw;
      c.bh = bh;
      c.fillRatio = fillRatio;
      c.elongation = elongation;
      c.strokeW = strokeW;
      c.periRatio = periRatio;
      c.isGlyphLike = isGlyphLike;
      c.isWashyShadowBlob = isWashyShadowBlob;
      c.isBackgroundBlob = tooBigForFill || borderBackground;
      c.isDrawing =
        !isGlyphLike &&
        !isWashyShadowBlob &&
        !c.isBackgroundBlob &&
        (isLongStroke || isLargeFill || isMarkerDot || isRingy || isArcFragment);
      // Geometry ticks are drawing only if we later confirm neighborhood,
      // unless they already look like marker dots.
      c.isGeomTick = isGeomTick && !isGlyphLike;
      if (c.isDrawing) drawingRoots.add(c.root);
    }

    function nearDrawing(c, pad, requireHue) {
      for (let yy = Math.max(0, c.minY - pad); yy <= Math.min(h - 1, c.maxY + pad); yy += 1) {
        for (let xx = Math.max(0, c.minX - pad); xx <= Math.min(w - 1, c.maxX + pad); xx += 1) {
          const q = yy * w + xx;
          if (!seed[q]) continue;
          const root = find(parent, q);
          if (!drawingRoots.has(root)) continue;
          if (!requireHue) return true;
          if (bucketsClose(buckets[q], Math.round(c.meanBucket))) return true;
        }
      }
      return false;
    }

    // Promote solid ticks / arc scraps next to same-hue drawing.
    // Skip glyph-like labels even when they share the stroke color.
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (c.isDrawing || c.isGlyphLike) continue;

      const solidMark =
        c.area <= 160 &&
        c.span <= 24 &&
        c.fillRatio >= 0.38 &&
        c.elongation <= 2.5 &&
        c.strokeW >= 1.1;

      const promote =
        (solidMark && nearDrawing(c, 8, true)) ||
        (c.isGeomTick && nearDrawing(c, 14, true)) ||
        (c.fillRatio <= 0.3 &&
          c.span >= 30 &&
          c.periRatio >= 0.2 &&
          c.strokeW <= 4 &&
          nearDrawing(c, 18, true));

      if (promote) {
        c.isDrawing = true;
        drawingRoots.add(c.root);
      }
    }

    // Second pass: same-hue arc/stroke scraps near established drawing of that hue
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (c.isDrawing || c.isGlyphLike) continue;
      if (c.area < 50 || c.span < 28) continue;
      if (c.fillRatio > 0.35 && c.elongation < 2.4) continue;
      if (!nearDrawing(c, 22, true)) continue;
      c.isDrawing = true;
      drawingRoots.add(c.root);
    }

    // Dilate drawing seeds back onto original special pixels (same hue family),
    // without swallowing glyph seeds — including labels wiped by erosion.
    const glyphBlock = new Uint8Array(n);
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (!c.isGlyphLike || c.isDrawing) continue;
      const pix = pixelsByRoot.get(c.root) || [];
      for (let j = 0; j < pix.length; j += 1) glyphBlock[pix[j]] = 1;
    }

    // Core-ink glyph pass: ignore pale AA bridges (low sat / very light) so
    // letters that touch same-hue strokes still form their own blobs.
    const core = new Uint8Array(n);
    for (let p = 0; p < n; p += 1) {
      if (!special[p]) continue;
      const i = p * 4;
      const hs = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (hs.s >= 28 && hs.l <= 88) core[p] = 1;
    }
    const gParent = new Int32Array(n);
    for (let p = 0; p < n; p += 1) gParent[p] = p;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x;
        if (!core[p]) continue;
        const b0 = buckets[p];
        if (x + 1 < w) {
          const q = p + 1;
          if (core[q] && bucketsClose(buckets[q], b0)) union(gParent, p, q);
        }
        if (y + 1 < h) {
          const q = p + w;
          if (core[q] && bucketsClose(buckets[q], b0)) union(gParent, p, q);
        }
      }
    }
    const gComps = new Map();
    for (let p = 0; p < n; p += 1) {
      if (!core[p]) continue;
      const root = find(gParent, p);
      let c = gComps.get(root);
      if (!c) {
        c = { area: 0, minX: w, minY: h, maxX: 0, maxY: 0, pixels: [] };
        gComps.set(root, c);
      }
      const x = p % w;
      const y = (p / w) | 0;
      c.area += 1;
      c.pixels.push(p);
      if (x < c.minX) c.minX = x;
      if (y < c.minY) c.minY = y;
      if (x > c.maxX) c.maxX = x;
      if (y > c.maxY) c.maxY = y;
    }
    gComps.forEach((c) => {
      const bw = c.maxX - c.minX + 1;
      const bh = c.maxY - c.minY + 1;
      const span = Math.max(bw, bh);
      const shortSide = Math.min(bw, bh);
      const fillRatio = c.area / Math.max(1, bw * bh);
      const elongation = span / Math.max(1, shortSide);
      const letter =
        c.area >= 18 &&
        c.area <= 480 &&
        span <= Math.max(46, minDim * 0.11) &&
        elongation <= 2.5 &&
        fillRatio >= 0.34 &&
        fillRatio <= 0.82;
      if (!letter) return;
      // Expand glyph block by 1px onto special AA of the same hue
      for (let j = 0; j < c.pixels.length; j += 1) {
        const p = c.pixels[j];
        glyphBlock[p] = 1;
        const x = p % w;
        const y = (p / w) | 0;
        const b0 = buckets[p];
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const q = yy * w + xx;
            if (!special[q]) continue;
            if (bucketsClose(buckets[q], b0)) glyphBlock[q] = 1;
          }
        }
      }
    });

    const mask = new Uint8Array(n);
    const queue = new Int32Array(n);
    let qh = 0;
    let qt = 0;
    for (let p = 0; p < n; p += 1) {
      if (!seed[p]) continue;
      const root = find(parent, p);
      if (!drawingRoots.has(root)) continue;
      mask[p] = 1;
      queue[qt++] = p;
    }

    while (qh < qt) {
      const p = queue[qh++];
      const x = p % w;
      const y = (p / w) | 0;
      const b0 = buckets[p];
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (mask[q] || !special[q] || glyphBlock[q]) continue;
          if (!bucketsClose(buckets[q], b0)) continue;
          // Near-paper / low-chroma fringe must not expand into a spray wash,
          // but thin-stroke AA (slightly softer) still needs to stick to the line.
          if (!seed[q]) {
            const qi = q * 4;
            const qDelta = chromaDist(data[qi], data[qi + 1], data[qi + 2], paper.r, paper.g, paper.b);
            const qHsl = rgbToHsl(data[qi], data[qi + 1], data[qi + 2]);
            if (qDelta < 30 || qHsl.s < 14 || qHsl.l >= 90) continue;
          }
          mask[q] = 1;
          // Keep dilating through seed cores; fringe AA is covered once.
          if (seed[q]) queue[qt++] = q;
        }
      }
    }

    // Recover thin strokes wiped by erosion (1–2px lines often vanish).
    // 4-connected leftover CCs keep diagonal AA from welding labels onto lines.
    const parent2 = new Int32Array(n);
    for (let p = 0; p < n; p += 1) parent2[p] = p;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x;
        if (!special[p] || mask[p] || glyphBlock[p]) continue;
        const b0 = buckets[p];
        if (x + 1 < w) {
          const q = p + 1;
          if (special[q] && !mask[q] && !glyphBlock[q] && bucketsClose(buckets[q], b0)) {
            union(parent2, p, q);
          }
        }
        if (y + 1 < h) {
          const q = p + w;
          if (special[q] && !mask[q] && !glyphBlock[q] && bucketsClose(buckets[q], b0)) {
            union(parent2, p, q);
          }
        }
      }
    }

    const thinComps = new Map();
    for (let p = 0; p < n; p += 1) {
      if (!special[p] || mask[p] || glyphBlock[p]) continue;
      const root = find(parent2, p);
      let c = thinComps.get(root);
      if (!c) {
        c = { area: 0, minX: w, minY: h, maxX: 0, maxY: 0, sumBucket: 0, sumSat: 0 };
        thinComps.set(root, c);
      }
      const x = p % w;
      const y = (p / w) | 0;
      const i = p * 4;
      c.area += 1;
      c.sumBucket += buckets[p];
      c.sumSat += rgbToHsl(data[i], data[i + 1], data[i + 2]).s;
      if (x < c.minX) c.minX = x;
      if (y < c.minY) c.minY = y;
      if (x > c.maxX) c.maxX = x;
      if (y > c.maxY) c.maxY = y;
    }

    const thinDrawing = new Set();
    thinComps.forEach((c, root) => {
      const bw = c.maxX - c.minX + 1;
      const bh = c.maxY - c.minY + 1;
      const span = Math.max(bw, bh);
      const shortSide = Math.min(bw, bh);
      const fillRatio = c.area / Math.max(1, bw * bh);
      const elongation = span / Math.max(1, shortSide);
      const meanSat = c.sumSat / Math.max(1, c.area);
      // Recover 1–2px fineliners / broken diagram edges wiped by 4-erode.
      const isThinStroke =
        span >= minDim * 0.08 ||
        (elongation >= 2.2 && span >= 12 && fillRatio <= 0.5) ||
        (elongation >= 3.5 && span >= 8 && fillRatio <= 0.55 && meanSat >= 14);
      const isThinArc =
        c.area >= 36 && span >= Math.max(22, minDim * 0.05) && fillRatio <= 0.34 && meanSat >= 12;
      // Skip washy lighting blobs recovered as "fills".
      const isThinFill = c.area >= 280 && fillRatio >= 0.3 && meanSat >= 18;
      // Tiny same-hue scraps next to already-masked drawing of that hue.
      let nearMasked = false;
      if (!isThinStroke && !isThinArc && !isThinFill && c.area >= 8 && c.area <= 120 && meanSat >= 14) {
        const pad = 6;
        outer: for (let yy = Math.max(0, c.minY - pad); yy <= Math.min(h - 1, c.maxY + pad); yy += 1) {
          for (let xx = Math.max(0, c.minX - pad); xx <= Math.min(w - 1, c.maxX + pad); xx += 1) {
            const q = yy * w + xx;
            if (!mask[q]) continue;
            if (bucketsClose(buckets[q], Math.round(c.sumBucket / Math.max(1, c.area)))) {
              nearMasked = true;
              break outer;
            }
          }
        }
      }
      if (isThinStroke || isThinArc || isThinFill || nearMasked) thinDrawing.add(root);
    });

    for (let p = 0; p < n; p += 1) {
      if (!special[p] || mask[p] || glyphBlock[p]) continue;
      if (thinDrawing.has(find(parent2, p))) mask[p] = 1;
    }

    // Final safety: never remap blocked glyph cores / their AA fringe
    for (let p = 0; p < n; p += 1) {
      if (glyphBlock[p]) mask[p] = 0;
    }

    return mask;
  }

  function hueDist(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  /**
   * Map source hue → CVD-safe chroma with forced confusion-pair splits:
   * Gelb → Gold (hell/warm), Grün → Blau (dunkel/kühl), Rot → Vermillion.
   * Hard buckets beat nearest-hue so Okabe yellow/green never become targets.
   */
  function nearestChromaSafe(h) {
    const hue = ((h % 360) + 360) % 360;
    // Red → dark warm vermillion
    if (hue >= 345 || hue < 15) return SAFE_VERMILION;
    // Orange-red / orange → mid warm orange
    if (hue >= 15 && hue < 38) return SAFE_ORANGE;
    // Yellow / gold / cream → light warm gold (not greenish Okabe yellow)
    if (hue >= 38 && hue < 78) return SAFE_GOLD;
    // Chartreuse / yellow-green → sky (cross warm/cool boundary)
    if (hue >= 78 && hue < 100) return SAFE_SKY;
    // Green / olive → dark cool blue (max distance from gold/orange)
    if (hue >= 100 && hue < 165) return SAFE_BLUE;
    // Türkis / Cyan → light sky
    if (hue >= 165 && hue < 200) return SAFE_SKY;
    // Blue → IBM mid blue (distinct from green's dark Okabe blue)
    if (hue >= 200 && hue < 255) return SAFE_IBM_BLUE;
    // Lila / Violett → purple
    if (hue >= 255 && hue < 295) return SAFE_PURPLE;
    // Magenta / Rosa → IBM magenta
    if (hue >= 295 && hue < 345) return SAFE_MAGENTA;

    let best = CHROMA_SAFE[0];
    let bestD = Infinity;
    for (let i = 0; i < CHROMA_SAFE.length; i += 1) {
      const c = CHROMA_SAFE[i];
      const ch = rgbToHsl(c.r, c.g, c.b).h;
      const d = hueDist(hue, ch);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  function remapMaskedPixel(data, i, hsl) {
    const safe = nearestChromaSafe(hsl.h);
    const safeHsl = rgbToHsl(safe.r, safe.g, safe.b);
    let outS;
    let outL;
    // Pale washes: rotate hue to the CVD target but keep wash lightness —
    // hard L/S snaps turned soft paper casts into neon Hellblau blocks.
    // Solid strokes still snap strongly so Gelb/Grün stay CVD-distinct.
    if (hsl.l >= 76 && hsl.s <= 48) {
      outS = clamp(Math.max(hsl.s * 1.08, Math.min(safeHsl.s * 0.45, 34)), 18, 52);
      outL = clamp(0.82 * hsl.l + 0.18 * safeHsl.l, 68, 93);
    } else if (hsl.l >= 66 && hsl.s <= 55) {
      outS = clamp(Math.max(hsl.s * 1.15, safeHsl.s * 0.42, 34), 28, 68);
      outL = clamp(0.55 * hsl.l + 0.45 * safeHsl.l, 52, 90);
    } else {
      // Solid marker / fineliner: CVD-safe chroma with destination lightness bias.
      outS = clamp(Math.max(safeHsl.s, 68), 58, 94);
      outL = clamp(0.35 * hsl.l + 0.65 * safeHsl.l, 22, 88);
    }
    const out = hslToRgb(safeHsl.h, outS, outL);
    data[i] = out.r;
    data[i + 1] = out.g;
    data[i + 2] = out.b;
  }

  /**
   * Collect short German color labels for elongated drawing strokes (math sketches).
   * Uses original RGB under the mask; one label per hue family, capped to limit overlaps.
   */
  function collectSketchLabels(imageData, mask) {
    const { width: w, height: h, data } = imageData;
    const n = w * h;
    const buckets = new Int8Array(n);
    const parent = new Int32Array(n);
    for (let p = 0; p < n; p += 1) {
      parent[p] = p;
      buckets[p] = -1;
      if (!mask[p]) continue;
      const i = p * 4;
      buckets[p] = hueBucket(rgbToHsl(data[i], data[i + 1], data[i + 2]).h);
    }

    // Connect only same/near hue so red/green/yellow strokes stay separate.
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x;
        if (!mask[p] || buckets[p] < 0) continue;
        const b0 = buckets[p];
        if (x + 1 < w && mask[p + 1] && bucketsClose(buckets[p + 1], b0)) {
          union(parent, p, p + 1);
        }
        if (y + 1 < h && mask[p + w] && bucketsClose(buckets[p + w], b0)) {
          union(parent, p, p + w);
        }
      }
    }

    const comps = new Map();
    for (let p = 0; p < n; p += 1) {
      if (!mask[p] || buckets[p] < 0) continue;
      const root = find(parent, p);
      let c = comps.get(root);
      if (!c) {
        c = {
          area: 0,
          minX: w,
          minY: h,
          maxX: 0,
          maxY: 0,
          sumX: 0,
          sumY: 0,
          sumR: 0,
          sumG: 0,
          sumB: 0,
          sumBucket: 0,
          sumSat: 0,
        };
        comps.set(root, c);
      }
      const x = p % w;
      const y = (p / w) | 0;
      const i = p * 4;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      c.area += 1;
      c.sumX += x;
      c.sumY += y;
      c.sumR += data[i];
      c.sumG += data[i + 1];
      c.sumB += data[i + 2];
      c.sumBucket += buckets[p];
      c.sumSat += hsl.s;
      if (x < c.minX) c.minX = x;
      if (y < c.minY) c.minY = y;
      if (x > c.maxX) c.maxX = x;
      if (y > c.maxY) c.maxY = y;
    }

    const minDim = Math.min(w, h);
    const candidates = [];
    comps.forEach((c) => {
      const bw = c.maxX - c.minX + 1;
      const bh = c.maxY - c.minY + 1;
      const span = Math.max(bw, bh);
      const shortSide = Math.min(bw, bh);
      const elongation = span / Math.max(1, shortSide);
      const fillRatio = c.area / Math.max(1, bw * bh);
      const meanSat = c.sumSat / c.area;
      // Line-like sketch strokes, rings, and long sparse geometry.
      // Reject huge wash/desk blobs that slipped into the mask.
      const isStroke =
        c.area >= Math.max(24, minDim * 0.03) &&
        c.area < Math.max(1200, n * 0.05) &&
        span >= Math.max(18, minDim * 0.055) &&
        meanSat >= 16 &&
        fillRatio <= 0.55 &&
        (elongation >= 1.45 ||
          (fillRatio <= 0.38 && span >= minDim * 0.1) ||
          (fillRatio <= 0.22 && span >= minDim * 0.16));
      if (!isStroke) return;
      const r = c.sumR / c.area;
      const g = c.sumG / c.area;
      const b = c.sumB / c.area;
      const named = nameColor(r, g, b);
      if (named.category === "Neutral") return;
      // Prefer a point on the stroke (centroid), not empty bbox middle for arcs.
      candidates.push({
        name: named.name,
        bucket: Math.round(c.sumBucket / c.area),
        area: c.area,
        span,
        lx: clamp(c.sumX / c.area, 8, w - 8),
        ly: clamp(c.sumY / c.area, 12, h - 8),
      });
    });

    candidates.sort((a, b) => b.area - a.area || b.span - a.span);

    // One label per hue family; keep spatial separation.
    const usedBuckets = new Set();
    const placed = [];
    const minDist = Math.max(32, minDim * 0.08);
    for (let i = 0; i < candidates.length && placed.length < 8; i += 1) {
      const c = candidates[i];
      if (usedBuckets.has(c.bucket)) continue;
      let ok = true;
      for (let j = 0; j < placed.length; j += 1) {
        const d = Math.hypot(c.lx - placed[j].lx, c.ly - placed[j].ly);
        if (d < minDist) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      usedBuckets.add(c.bucket);
      placed.push(c);
    }
    return placed;
  }

  function paintSketchLabels(imageData, labels) {
    if (!labels || !labels.length) return imageData;
    const { width: w, height: h } = imageData;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.putImageData(imageData, 0, 0);

    const fontPx = clamp(Math.round(Math.min(w, h) * 0.028), 11, 22);
    ctx.font = `700 ${fontPx}px "Atkinson Hyperlegible", "Segoe UI", sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    for (let i = 0; i < labels.length; i += 1) {
      const lab = labels[i];
      const text = lab.name;
      const padX = Math.max(4, Math.round(fontPx * 0.35));
      const padY = Math.max(3, Math.round(fontPx * 0.28));
      const tw = ctx.measureText(text).width;
      const boxW = tw + padX * 2;
      const boxH = fontPx + padY * 2;
      let x = lab.lx + Math.max(6, Math.round(fontPx * 0.45));
      let y = lab.ly - boxH / 2;
      x = clamp(x, 4, w - boxW - 4);
      y = clamp(y, 4, h - boxH - 4);

      // Soft dark pill so names stay readable on any remapped stroke.
      ctx.fillStyle = "rgba(8, 12, 14, 0.72)";
      const r = Math.min(8, boxH / 2);
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, boxW, boxH, r);
      } else {
        ctx.rect(x, y, boxW, boxH);
      }
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#f2f7f5";
      ctx.fillText(text, x + padX, y + boxH / 2 + 0.5);
    }

    const out = ctx.getImageData(0, 0, w, h);
    imageData.data.set(out.data);
    return imageData;
  }

  /**
   * Remap only special-colored drawing (lines, fills, markers, circles).
   * Paper, black/dark print, and text-like glyphs stay unchanged.
   * @param {{ labels?: boolean }} [opts] when labels is true, annotate sketch strokes
   *   with the German original color name (math worksheets / Skizzen).
   */
  function remapForRedGreen(imageData, opts) {
    const data = imageData.data;
    const mask = buildDrawingMask(imageData);
    const paper = estimatePaper(imageData);
    const wantLabels = !!(opts && opts.labels);
    const labels = wantLabels ? collectSketchLabels(imageData, mask) : null;

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      // Safety: never remap near-paper neutrals / pale AA that slipped into the mask.
      if (
        hsl.s < 14 ||
        hsl.l >= 91 ||
        chromaDist(data[i], data[i + 1], data[i + 2], paper.r, paper.g, paper.b) < 28
      ) {
        continue;
      }
      remapMaskedPixel(data, i, hsl);
    }
    if (labels && labels.length) paintSketchLabels(imageData, labels);
    return imageData;
  }

  function boostMasked(imageData, mask) {
    const data = imageData.data;
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (hsl.s < 12 || hsl.l < 8 || hsl.l > 96) continue;
      // Pale highlighter: tiny nudge only — heavy boost makes washes dominate.
      const sat =
        hsl.l >= 74
          ? Math.min(100, hsl.s * 1.04 + 1)
          : Math.min(100, hsl.s * 1.15 + 4);
      const boosted = hslToRgb(hsl.h, sat, hsl.l);
      data[i] = boosted.r;
      data[i + 1] = boosted.g;
      data[i + 2] = boosted.b;
    }
    return imageData;
  }

  /**
   * Thorough still-frame Sehhilfe: full-frame pass that remaps only
   * colored drawing on paper and leaves text/labels untouched.
   * @param {{ labels?: boolean }} [opts]
   */
  function remapThorough(imageData, opts) {
    const mask = buildDrawingMask(imageData);
    const wantLabels = opts ? opts.labels !== false : true;
    const labels = wantLabels ? collectSketchLabels(imageData, mask) : null;
    boostMasked(imageData, mask);
    const data = imageData.data;
    const paper = estimatePaper(imageData);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (
        hsl.s < 14 ||
        hsl.l >= 91 ||
        chromaDist(data[i], data[i + 1], data[i + 2], paper.r, paper.g, paper.b) < 28
      ) {
        continue;
      }
      remapMaskedPixel(data, i, hsl);
    }
    if (labels && labels.length) paintSketchLabels(imageData, labels);
    return imageData;
  }

  /**
   * Heuristic: worksheet / printed homework under the camera.
   * Looks for bright paper, dark ink texture, and sparse color marks.
   * @returns {{ score: number, likely: boolean }}
   */
  function detectWorksheet(imageData) {
    const { width: w, height: h, data } = imageData;
    if (!w || !h) return { score: 0, likely: false };

    const paper = estimatePaper(imageData);
    let bright = 0;
    let dark = 0;
    let mid = 0;
    let chromatic = 0;
    let edge = 0;
    let nearPaper = 0;
    let samples = 0;

    const stepX = Math.max(1, Math.floor(w / 64));
    const stepY = Math.max(1, Math.floor(h / 64));
    const paperFloor = Math.max(170, paper.y - 55);

    for (let y = 1; y < h - 1; y += stepY) {
      for (let x = 1; x < w - 1; x += stepX) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const yv = luminance(r, g, b);
        const hsl = rgbToHsl(r, g, b);
        samples += 1;

        if (yv >= paperFloor) bright += 1;
        else if (yv <= 55) dark += 1;
        else mid += 1;

        if (chromaDist(r, g, b, paper.r, paper.g, paper.b) < 22 && hsl.s < 16) nearPaper += 1;
        if (hsl.s >= 18 && hsl.l > 12 && hsl.l < 88) chromatic += 1;

        const iR = (y * w + (x + stepX < w ? x + stepX : x)) * 4;
        const iD = ((y + stepY < h ? y + stepY : y) * w + x) * 4;
        const yR = luminance(data[iR], data[iR + 1], data[iR + 2]);
        const yD = luminance(data[iD], data[iD + 1], data[iD + 2]);
        if (Math.abs(yv - yR) > 28 || Math.abs(yv - yD) > 28) edge += 1;
      }
    }

    if (!samples) return { score: 0, likely: false };

    const brightR = bright / samples;
    const darkR = dark / samples;
    const midR = mid / samples;
    const chromaR = chromatic / samples;
    const edgeR = edge / samples;
    const paperR = nearPaper / samples;

    // Paper-heavy, some ink, textured edges, not a colorful scene dump
    let score = 0;
    if (brightR > 0.42 || paperR > 0.4) score += 0.34;
    else if (brightR > 0.28 || paperR > 0.28) score += 0.18;
    if (darkR > 0.04 && darkR < 0.35) score += 0.22;
    if (edgeR > 0.08 && edgeR < 0.55) score += 0.2;
    if (chromaR > 0.02 && chromaR < 0.45) score += 0.14;
    if (midR < 0.55) score += 0.1;

    return { score, likely: score >= 0.62 };
  }

  global.FarbblickColor = {
    nameColor,
    rgbToHex,
    rgbToHsl,
    hslToRgb,
    averageRgb,
    sampleMeaningfulRgb,
    remapForRedGreen,
    remapThorough,
    detectWorksheet,
    estimatePaper,
    buildDrawingMask,
    collectSketchLabels,
    SAFE_PALETTE,
    REMAP_GUIDE,
    nearestChromaSafe,
  };
})(window);
