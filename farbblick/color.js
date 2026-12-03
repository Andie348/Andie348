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

    // Neutrals first
    if (l <= 8) {
      return { name: "Schwarz", category: "Neutral", hex, hsl };
    }
    if (l >= 93 && s <= 18) {
      return { name: "Weiß", category: "Neutral", hex, hsl };
    }
    if (s <= 12) {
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

  // Okabe–Ito–ähnliche Palette (gut unterscheidbar bei Rot-Grün-Sehschwäche)
  /**
   * CVD-safe solids for remapped drawing strokes/fills.
   * Paper, black ink and gray stay untouched (not in the remap targets).
   */
  const SAFE_PALETTE = [
    { r: 0, g: 0, b: 0 }, // Schwarz / Tinte (naming / detection only)
    { r: 255, g: 255, b: 255 }, // Weiß / Papier
    { r: 153, g: 153, b: 153 }, // Grau
    { r: 0, g: 114, b: 178 }, // Blau
    { r: 86, g: 180, b: 233 }, // Hellblau
    { r: 0, g: 158, b: 115 }, // Blaugrün
    { r: 240, g: 228, b: 66 }, // Gelb
    { r: 230, g: 159, b: 0 }, // Orange
    { r: 213, g: 94, b: 0 }, // Rostbraun
    { r: 204, g: 121, b: 167 }, // Magenta
  ];

  const CHROMA_SAFE = SAFE_PALETTE.slice(3);

  function luminance(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function hueBucket(h) {
    return Math.floor((((h % 360) + 360) % 360) / 30);
  }

  /**
   * "Special colors on white": marker lines, fills, circles, dots.
   * Neutrals (paper / black print) are never special.
   */
  function isSpecialColor(r, g, b) {
    const y = luminance(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    if (y >= 246 && hsl.s < 14) return false; // paper
    if (hsl.s < 11) return false; // gray / black ink
    if (y <= 48 && hsl.s < 40) return false; // dark print, slight cast
    // Saturated drawing ink
    if (hsl.s >= 18 && hsl.l >= 12 && hsl.l <= 94) return true;
    // Pale tinted fills on worksheets (e.g. light blue triangle)
    if (hsl.s >= 10 && hsl.l >= 68 && hsl.l <= 96 && y < 252) return true;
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

  /**
   * Build a mask of drawing strokes/fills vs text-like glyphs.
   * Full-frame scan; skips ink that looks like labels (small glyph components)
   * even when those labels share the geometry colors.
   */
  function buildDrawingMask(imageData) {
    const { width: w, height: h, data } = imageData;
    const n = w * h;
    const special = new Uint8Array(n);
    const buckets = new Int8Array(n);
    const parent = new Int32Array(n);

    for (let p = 0; p < n; p += 1) {
      parent[p] = p;
      buckets[p] = -1;
      const i = p * 4;
      if (!isSpecialColor(data[i], data[i + 1], data[i + 2])) continue;
      special[p] = 1;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      buckets[p] = hueBucket(hsl.h);
    }

    // 8-connected components within neighboring hue buckets
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x;
        if (!special[p]) continue;
        const b0 = buckets[p];
        for (let dy = 0; dy <= 1; dy += 1) {
          for (let dx = dy === 0 ? 1 : -1; dx <= 1; dx += 1) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const q = yy * w + xx;
            if (!special[q]) continue;
            const db = Math.abs(buckets[q] - b0);
            if (db <= 1 || db >= 11) union(parent, p, q);
          }
        }
      }
    }

    const comps = new Map();
    for (let p = 0; p < n; p += 1) {
      if (!special[p]) continue;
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
          perimeter: 0,
        };
        comps.set(root, c);
      }
      const x = p % w;
      const y = (p / w) | 0;
      c.area += 1;
      c.sumX += x;
      c.sumY += y;
      c.sumBucket += buckets[p];
      if (x < c.minX) c.minX = x;
      if (y < c.minY) c.minY = y;
      if (x > c.maxX) c.maxX = x;
      if (y > c.maxY) c.maxY = y;

      // cheap perimeter: missing special 4-neighbor
      const left = x > 0 && special[p - 1];
      const right = x + 1 < w && special[p + 1];
      const up = y > 0 && special[p - w];
      const down = y + 1 < h && special[p + w];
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

      const isLongStroke = span >= minDim * 0.2 || (elongation >= 3.2 && span >= 30);
      const isLargeFill = c.area >= Math.max(350, minDim * 1.2) && fillRatio >= 0.28;
      const isMarkerDot =
        c.area >= 6 && c.area <= 120 && span <= 16 && fillRatio >= 0.42 && elongation <= 2.2;
      const isRingy =
        c.area >= 180 && span >= minDim * 0.28 && fillRatio <= 0.55 && elongation <= 2.8;

      c.meanBucket = meanBucket;
      c.cx = c.sumX / c.area;
      c.cy = c.sumY / c.area;
      c.span = span;
      c.isDrawing = isLongStroke || isLargeFill || isMarkerDot || isRingy;
      if (c.isDrawing) drawingRoots.add(c.root);
    }

    // Promote only solid little marks next to drawing (right-angle ticks, AA fringe).
    // Do NOT use large bboxes (circle/lines) — labels sit inside those boxes.
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (c.isDrawing) continue;
      const bw = c.maxX - c.minX + 1;
      const bh = c.maxY - c.minY + 1;
      const fillRatio = c.area / Math.max(1, bw * bh);
      const solidMark =
        c.area <= 140 && c.span <= 22 && fillRatio >= 0.4 && c.span / Math.max(1, Math.min(bw, bh)) <= 2.4;
      if (!solidMark) continue;

      const pad = 6;
      let nearDraw = false;
      for (let yy = Math.max(0, c.minY - pad); yy <= Math.min(h - 1, c.maxY + pad) && !nearDraw; yy += 1) {
        for (let xx = Math.max(0, c.minX - pad); xx <= Math.min(w - 1, c.maxX + pad); xx += 1) {
          const q = yy * w + xx;
          if (!special[q]) continue;
          const root = find(parent, q);
          if (!drawingRoots.has(root)) continue;
          const db = Math.abs(buckets[q] - Math.round(c.meanBucket));
          if (db <= 1 || db >= 11) {
            nearDraw = true;
            break;
          }
        }
      }
      if (nearDraw) {
        c.isDrawing = true;
        drawingRoots.add(c.root);
      }
    }

    const mask = new Uint8Array(n);
    for (let p = 0; p < n; p += 1) {
      if (!special[p]) continue;
      const root = find(parent, p);
      if (drawingRoots.has(root)) mask[p] = 1;
    }
    return mask;
  }

  function hueDist(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  /** Map a source hue to the nearest CVD-safe chroma (keeps orange≠blue≠green). */
  function nearestChromaSafe(h) {
    let best = CHROMA_SAFE[0];
    let bestD = Infinity;
    for (let i = 0; i < CHROMA_SAFE.length; i += 1) {
      const c = CHROMA_SAFE[i];
      const ch = rgbToHsl(c.r, c.g, c.b).h;
      const d = hueDist(h, ch);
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
    // Keep relative lightness so pale fills stay pale, lines stay vivid.
    const out = hslToRgb(safeHsl.h, Math.max(55, safeHsl.s), clamp(hsl.l, 18, 92));
    data[i] = out.r;
    data[i + 1] = out.g;
    data[i + 2] = out.b;
  }

  /**
   * Remap only special-colored drawing (lines, fills, markers, circles).
   * Paper, black/dark print, and text-like glyphs stay unchanged.
   */
  function remapForRedGreen(imageData) {
    const data = imageData.data;
    const mask = buildDrawingMask(imageData);

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      remapMaskedPixel(data, i, hsl);
    }
    return imageData;
  }

  function boostMasked(imageData, mask) {
    const data = imageData.data;
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (hsl.s < 10 || hsl.l < 8 || hsl.l > 96) continue;
      const boosted = hslToRgb(hsl.h, Math.min(100, hsl.s * 1.25 + 6), hsl.l);
      data[i] = boosted.r;
      data[i + 1] = boosted.g;
      data[i + 2] = boosted.b;
    }
    return imageData;
  }

  /**
   * Thorough still-frame Sehhilfe: full-frame pass that remaps only
   * colored drawing on paper and leaves text/labels untouched.
   */
  function remapThorough(imageData) {
    const mask = buildDrawingMask(imageData);
    boostMasked(imageData, mask);
    const data = imageData.data;
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      remapMaskedPixel(data, i, hsl);
    }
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

    let bright = 0;
    let dark = 0;
    let mid = 0;
    let chromatic = 0;
    let edge = 0;
    let samples = 0;

    const stepX = Math.max(1, Math.floor(w / 64));
    const stepY = Math.max(1, Math.floor(h / 64));

    for (let y = 1; y < h - 1; y += stepY) {
      for (let x = 1; x < w - 1; x += stepX) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const yv = luminance(r, g, b);
        const hsl = rgbToHsl(r, g, b);
        samples += 1;

        if (yv >= 185) bright += 1;
        else if (yv <= 55) dark += 1;
        else mid += 1;

        if (hsl.s >= 22 && hsl.l > 12 && hsl.l < 88) chromatic += 1;

        const iR = ((y * w + (x + stepX < w ? x + stepX : x)) * 4);
        const iD = ((((y + stepY < h ? y + stepY : y) * w) + x) * 4);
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

    // Paper-heavy, some ink, textured edges, not a colorful scene dump
    let score = 0;
    if (brightR > 0.42) score += 0.34;
    else if (brightR > 0.28) score += 0.18;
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
    remapForRedGreen,
    remapThorough,
    detectWorksheet,
    SAFE_PALETTE,
  };
})(window);
