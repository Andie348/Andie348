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
   * ~10 discrete Okabe–Ito–inspired colors that stay separable under
   * red–green CVD (plus ink / paper neutrals). Sehhilfe snaps every pixel
   * to the nearest of these — no intermediate shades.
   */
  const SAFE_PALETTE = [
    { r: 0, g: 0, b: 0 }, // Schwarz / Tinte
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

  /** Prefer luminance + blue–yellow separation; downweight red–green. */
  function cvdDistanceSq(r1, g1, b1, r2, g2, b2) {
    const y1 = 0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1;
    const y2 = 0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2;
    const by1 = b1 - (r1 + g1) * 0.5;
    const by2 = b2 - (r2 + g2) * 0.5;
    const rg1 = r1 - g1;
    const rg2 = r2 - g2;
    const dy = y1 - y2;
    const dby = by1 - by2;
    const drg = rg1 - rg2;
    return dy * dy * 2.2 + dby * dby * 1.6 + drg * drg * 0.2;
  }

  function nearestSafeColor(r, g, b) {
    let best = SAFE_PALETTE[0];
    let bestDist = Infinity;
    for (let i = 0; i < SAFE_PALETTE.length; i += 1) {
      const c = SAFE_PALETTE[i];
      const d = cvdDistanceSq(r, g, b, c.r, c.g, c.b);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  function luminance(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  /**
   * Snap every pixel across the full frame to the ~10 CVD-safe solids.
   * Mutates and returns the same ImageData.
   */
  function remapForRedGreen(imageData) {
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const safe = nearestSafeColor(data[i], data[i + 1], data[i + 2]);
      data[i] = safe.r;
      data[i + 1] = safe.g;
      data[i + 2] = safe.b;
    }
    return imageData;
  }

  /** Mild 3×3 box blur — reduces camera noise before hard quantization. */
  function softBlur(imageData) {
    const { width: w, height: h, data } = imageData;
    const src = new Uint8ClampedArray(data);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const j = ((y + dy) * w + (x + dx)) * 4;
            r += src[j];
            g += src[j + 1];
            b += src[j + 2];
          }
        }
        const i = (y * w + x) * 4;
        data[i] = Math.round(r / 9);
        data[i + 1] = Math.round(g / 9);
        data[i + 2] = Math.round(b / 9);
      }
    }
    return imageData;
  }

  /**
   * Slightly push chromatic pixels away from gray so marker ink
   * survives quantization more cleanly on worksheets.
   */
  function boostChromatic(imageData) {
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const hsl = rgbToHsl(r, g, b);
      if (hsl.s < 14 || hsl.l < 8 || hsl.l > 94) continue;
      const boosted = hslToRgb(hsl.h, Math.min(100, hsl.s * 1.35 + 8), hsl.l);
      data[i] = boosted.r;
      data[i + 1] = boosted.g;
      data[i + 2] = boosted.b;
    }
    return imageData;
  }

  function paletteIndex(r, g, b) {
    for (let k = 0; k < SAFE_PALETTE.length; k += 1) {
      const c = SAFE_PALETTE[k];
      if (c.r === r && c.g === g && c.b === b) return k;
    }
    const safe = nearestSafeColor(r, g, b);
    for (let k = 0; k < SAFE_PALETTE.length; k += 1) {
      const c = SAFE_PALETTE[k];
      if (c.r === safe.r && c.g === safe.g && c.b === safe.b) return k;
    }
    return 0;
  }

  /** 3×3 majority vote over palette indices → cleaner solid regions. */
  function majorityClean(imageData) {
    const { width: w, height: h, data } = imageData;
    const n = w * h;
    const idx = new Uint8Array(n);
    for (let p = 0; p < n; p += 1) {
      const i = p * 4;
      idx[p] = paletteIndex(data[i], data[i + 1], data[i + 2]);
    }

    const out = new Uint8Array(n);
    const counts = new Uint8Array(SAFE_PALETTE.length);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        counts.fill(0);
        const x0 = x > 0 ? x - 1 : 0;
        const x1 = x < w - 1 ? x + 1 : w - 1;
        const y0 = y > 0 ? y - 1 : 0;
        const y1 = y < h - 1 ? y + 1 : h - 1;
        for (let yy = y0; yy <= y1; yy += 1) {
          const row = yy * w;
          for (let xx = x0; xx <= x1; xx += 1) {
            counts[idx[row + xx]] += 1;
          }
        }
        let best = idx[y * w + x];
        let bestC = counts[best];
        for (let k = 0; k < counts.length; k += 1) {
          if (counts[k] > bestC) {
            bestC = counts[k];
            best = k;
          }
        }
        out[y * w + x] = best;
      }
    }

    for (let p = 0; p < n; p += 1) {
      const c = SAFE_PALETTE[out[p]];
      const i = p * 4;
      data[i] = c.r;
      data[i + 1] = c.g;
      data[i + 2] = c.b;
    }
    return imageData;
  }

  /**
   * Thorough still-frame Sehhilfe: denoise → boost markers →
   * hard-quantize the WHOLE image to ~10 CVD-safe colors → clean regions.
   */
  function remapThorough(imageData) {
    softBlur(imageData);
    boostChromatic(imageData);
    remapForRedGreen(imageData);
    // Majority filter is costly; skip on very large frames.
    if (imageData.width * imageData.height <= 1.6e6) {
      majorityClean(imageData);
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
