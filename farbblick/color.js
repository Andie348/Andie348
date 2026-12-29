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

  function formatLightnessSaturation(hsl) {
    const lightPct = Math.round(clamp(hsl.l, 0, 100));
    const satPct = Math.round(clamp(hsl.s, 0, 100));
    return `Helligkeit ${lightPct} % · Sättigung ${satPct} %`;
  }

  /**
   * Compute per-channel white-balance gains from a white-paper sample.
   * Rejects dark or strongly chromatic samples so accidental taps do not skew colors.
   */
  function computeWhiteBalance(r, g, b) {
    const y = luminance(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    const range = Math.max(r, g, b) - Math.min(r, g, b);
    if (y < 65 || (hsl.s > 68 && range > 85)) return null;

    const target = 246;
    const safe = (v) => Math.max(24, v);
    return {
      r: clamp(target / safe(r), 0.55, 2.2),
      g: clamp(target / safe(g), 0.55, 2.2),
      b: clamp(target / safe(b), 0.55, 2.2),
      ref: { r: Math.round(r), g: Math.round(g), b: Math.round(b) },
    };
  }

  function applyWhiteBalance(rgb, wb) {
    if (!rgb || !wb) return rgb;
    return {
      r: clamp(Math.round(rgb.r * wb.r), 0, 255),
      g: clamp(Math.round(rgb.g * wb.g), 0, 255),
      b: clamp(Math.round(rgb.b * wb.b), 0, 255),
    };
  }

  /**
   * @returns {{ name: string, category: string, detail: string, hex: string, hsl: {h:number,s:number,l:number} }}
   */
  function nameColor(r, g, b) {
    const hsl = rgbToHsl(r, g, b);
    const { h, s, l } = hsl;
    const hex = rgbToHex(r, g, b);
    const detail = formatLightnessSaturation(hsl);
    const range = Math.max(r, g, b) - Math.min(r, g, b);

    // Neutrals first — warm phone lighting can tint black print, gray, or white paper;
    // gate on both HSL saturation and absolute RGB spread so warm neutrals stay neutral.
    if (l <= 10 || (l <= 18 && (s <= 28 || range <= 18))) {
      return { name: "Schwarz", category: "Neutral", detail, hex, hsl };
    }
    if ((l >= 93 && s <= 22) || (l >= 89 && range <= 18) || (l >= 85 && range <= 12)) {
      return { name: "Weiß", category: "Neutral", detail, hex, hsl };
    }
    if (
      s <= 14 ||
      range <= 14 ||
      (l <= 28 && s <= 22) ||
      (l >= 76 && range <= 22 && s <= 28) ||
      (h >= 24 && h <= 62 && s <= 18 && range <= 24)
    ) {
      if (l < 35) return { name: "Dunkelgrau", category: "Neutral", detail, hex, hsl };
      if (l > 70) return { name: "Hellgrau", category: "Neutral", detail, hex, hsl };
      return { name: "Grau", category: "Neutral", detail, hex, hsl };
    }

    // Brown: orange/yellow-ish hue, muted, dark to mid-dark
    if (h >= 12 && h < 55 && l < 46 && s >= 12 && s < 55) {
      return { name: "Braun", category: "Erdig", detail, hex, hsl };
    }
    if (h >= 18 && h < 50 && l < 35 && s >= 20) {
      return { name: "Braun", category: "Erdig", detail, hex, hsl };
    }
    if (h >= 20 && h < 54 && l < 52 && s < 32) {
      return { name: "Braun", category: "Erdig", detail, hex, hsl };
    }

    // Beige / warm sand / cream-gray: close the mid-lightness gap so warm room light
    // does not mislabel neutral beige (e.g. #BDB29A) as yellow.
    if (
      h >= 22 &&
      h < 62 &&
      l >= 50 &&
      l < 92 &&
      (s < 38 || (l >= 64 && s < 48 && range <= 60))
    ) {
      return { name: "Beige", category: "Erdig", detail, hex, hsl };
    }
    if (h >= 25 && h < 64 && l >= 78 && range <= 44) {
      return { name: "Beige", category: "Erdig", detail, hex, hsl };
    }

    // Pink / Rosa before red for light reds
    if ((h >= 320 || h < 20) && l >= 55 && s >= 20) {
      if (h >= 300 && h < 340 && l >= 45) {
        return { name: "Rosa", category: "Warm", detail, hex, hsl };
      }
      if ((h >= 330 || h < 18) && l >= 58) {
        return { name: "Rosa", category: "Warm", detail, hex, hsl };
      }
    }

    // Magenta / fuchsia leaning purple-pink
    if (h >= 295 && h < 330 && s >= 25) {
      if (l >= 55) return { name: "Rosa", category: "Warm", detail, hex, hsl };
      return { name: "Magenta", category: "Kräftig", detail, hex, hsl };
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
      name = l > 78 && (s < 58 || range <= 48) ? "Creme" : "Gelb";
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

    return { name, category, detail, hex, hsl };
  }

  /**
   * Read the exact RGB pixel at the small white center point (no area averaging).
   */
  function samplePointRgb(data) {
    if (!data || data.length < 3) return { r: 0, g: 0, b: 0 };
    const pixels = Math.floor(data.length / 4);
    if (pixels <= 1) {
      return { r: data[0], g: data[1], b: data[2] };
    }
    const center = Math.floor(pixels / 2) * 4;
    return { r: data[center], g: data[center + 1], b: data[center + 2] };
  }

  function medianValue(values) {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[(sorted.length / 2) | 0];
  }

  function applyWhiteBalanceToImageData(imageData, wb) {
    if (!imageData || !wb) return imageData;
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const rgb = applyWhiteBalance({ r: data[i], g: data[i + 1], b: data[i + 2] }, wb);
      data[i] = rgb.r;
      data[i + 1] = rgb.g;
      data[i + 2] = rgb.b;
    }
    return imageData;
  }

  const COLOR_ADJECTIVE = {
    Schwarz: { m: "schwarzer", n: "schwarzes" },
    Weiß: { m: "weißer", n: "weißes" },
    Grau: { m: "grauer", n: "graues" },
    Dunkelgrau: { m: "dunkelgrauer", n: "dunkelgraues" },
    Hellgrau: { m: "hellgrauer", n: "hellgraues" },
    Braun: { m: "brauner", n: "braunes" },
    Beige: { m: "beiger", n: "beiges" },
    Rosa: { m: "rosa", n: "rosa" },
    Magenta: { m: "magentafarbener", n: "magentafarbenes" },
    Rot: { m: "roter", n: "rotes" },
    Dunkelrot: { m: "dunkelroter", n: "dunkelrotes" },
    Hellrot: { m: "hellroter", n: "hellrotes" },
    Orange: { m: "oranger", n: "oranges" },
    Gelb: { m: "gelber", n: "gelbes" },
    Creme: { m: "cremefarbener", n: "cremefarbenes" },
    Gelbgrün: { m: "gelbgrüner", n: "gelbgrünes" },
    Grün: { m: "grüner", n: "grünes" },
    Dunkelgrün: { m: "dunkelgrüner", n: "dunkelgrünes" },
    Hellgrün: { m: "hellgrüner", n: "hellgrünes" },
    Türkis: { m: "türkiser", n: "türkises" },
    Cyan: { m: "cyanfarbener", n: "cyanfarbenes" },
    Blau: { m: "blauer", n: "blaues" },
    Dunkelblau: { m: "dunkelblauer", n: "dunkelblaues" },
    Hellblau: { m: "hellblauer", n: "hellblaues" },
    Lila: { m: "lila", n: "lila" },
    Violett: { m: "violetter", n: "violettes" },
  };

  function capitalizePhrase(text) {
    if (!text) return text;
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function colorAdjective(colorName, gender) {
    const entry = COLOR_ADJECTIVE[colorName];
    if (entry) return entry[gender] || entry.m;
    const stem = String(colorName || "grau").toLowerCase();
    return gender === "n" ? `${stem}es` : `${stem}er`;
  }

  function materialPhrase(colorName, noun, gender) {
    return capitalizePhrase(`${colorAdjective(colorName, gender)} ${noun}`);
  }

  /**
   * Smart neighborhood naming around the white point.
   * Uses the dominant surface color, ignores glare and single outliers,
   * and names materials and reflective surfaces from texture, highlights and shading.
   * Material names include the surface color with German adjective agreement.
   */
  function analyzeSmartPatch(imageData) {
    const w = imageData && imageData.width;
    const h = imageData && imageData.height;
    const data = imageData && imageData.data;
    const n = w && h ? w * h : 0;
    if (!data || n <= 1) {
      const rgb = samplePointRgb(data);
      const named = nameColor(rgb.r, rgb.g, rgb.b);
      named._r = rgb.r;
      named._g = rgb.g;
      named._b = rgb.b;
      named.appearance = "point";
      return named;
    }

    const px = new Array(n);
    const ys = new Array(n);
    for (let p = 0; p < n; p += 1) {
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const y = luminance(r, g, b);
      px[p] = { r, g, b, y, range: Math.max(r, g, b) - Math.min(r, g, b) };
      ys[p] = y;
    }

    const ySorted = ys.slice().sort((a, b) => a - b);
    const medianY = ySorted[(n / 2) | 0];
    const p10 = ySorted[Math.max(0, Math.floor(n * 0.1))];
    const p40 = ySorted[Math.max(0, Math.floor(n * 0.4))];
    const p90 = ySorted[Math.min(n - 1, Math.floor(n * 0.9))];
    const yRange = ySorted[n - 1] - ySorted[0];
    // Use a lower luminance anchor so a glare-heavy patch does not treat
    // the highlight itself as the typical surface.
    const glareAnchor = Math.min(medianY, p40 + 8);

    function isGlare(p) {
      if (p.y >= 246 && p.range <= 30) return true;
      if (p.y >= 210 && p.y >= glareAnchor + 42 && p.range <= 42) return true;
      if (p.y >= glareAnchor + 54 && p.range <= 36) return true;
      return false;
    }

    let body = [];
    for (let p = 0; p < n; p += 1) {
      if (!isGlare(px[p])) body.push(px[p]);
    }
    if (body.length < Math.max(8, n * 0.28)) body = px.slice();

    const medR = medianValue(body.map((p) => p.r));
    const medG = medianValue(body.map((p) => p.g));
    const medB = medianValue(body.map((p) => p.b));
    const inliers = body.filter(
      (p) => Math.abs(p.r - medR) + Math.abs(p.g - medG) + Math.abs(p.b - medB) <= 84
    );
    const surface = inliers.length >= Math.max(8, body.length * 0.42) ? inliers : body;
    const rgb = {
      r: Math.round(medianValue(surface.map((p) => p.r))),
      g: Math.round(medianValue(surface.map((p) => p.g))),
      b: Math.round(medianValue(surface.map((p) => p.b))),
    };

    const surfY = luminance(rgb.r, rgb.g, rgb.b);
    const surfRange = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
    const surfHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

    let highlight = 0;
    let ySum = 0;
    let ySq = 0;
    for (let i = 0; i < n; i += 1) {
      const p = px[i];
      ySum += p.y;
      ySq += p.y * p.y;
      if (isGlare(p) || (p.y >= surfY + 36 && p.y >= 168 && p.range <= Math.max(48, surfRange + 22))) {
        highlight += 1;
      }
    }
    const meanY = ySum / n;
    const stdY = Math.sqrt(Math.max(0, ySq / n - meanY * meanY));

    const highlightFrac = highlight / n;
    const spread = p90 - p10;

    const goldish =
      surfHsl.h >= 32 &&
      surfHsl.h <= 70 &&
      surfHsl.s >= 16 &&
      surfHsl.s <= 68 &&
      surfRange >= 22 &&
      surfY >= 48 &&
      surfY <= 190;
    const copperish =
      (surfHsl.h < 34 || surfHsl.h >= 348) &&
      surfHsl.s >= 18 &&
      surfHsl.s <= 58 &&
      surfRange >= 24 &&
      surfRange <= 96 &&
      surfY >= 28 &&
      surfY < 70;
    const neutralBody = surfHsl.s <= 24 || surfRange <= 38;
    const paperLike = surfY >= 214 && yRange <= 48;
    const metallic =
      (neutralBody || goldish || copperish) &&
      !paperLike &&
      surfY >= 32 &&
      surfY <= 208 &&
      yRange >= 48 &&
      spread >= 30 &&
      stdY >= 12 &&
      highlightFrac >= 0.025 &&
      highlightFrac <= 0.48;

    const glossyChromatic =
      !neutralBody &&
      !goldish &&
      !copperish &&
      surfHsl.s >= 24 &&
      yRange >= 44 &&
      highlightFrac >= 0.025 &&
      highlightFrac <= 0.32 &&
      stdY >= 12;

    const named = nameColor(rgb.r, rgb.g, rgb.b);
    named._r = rgb.r;
    named._g = rgb.g;
    named._b = rgb.b;
    named.appearance = "flat";

    let gx = 0;
    let gy = 0;
    let lap = 0;
    let texN = 0;
    let dark = 0;
    const veinCut = meanY - Math.max(10, stdY * 0.85);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const i = y * w + x;
        const c = px[i].y;
        gx += Math.abs(c - px[i + 1].y);
        gy += Math.abs(c - px[i + w].y);
        lap += Math.abs(4 * c - px[i - 1].y - px[i + 1].y - px[i - w].y - px[i + w].y);
        texN += 1;
        if (c < veinCut) dark += 1;
      }
    }
    const meanGx = texN ? gx / texN : 0;
    const meanGy = texN ? gy / texN : 0;
    const aniso = Math.max(meanGx, meanGy) / Math.max(0.35, Math.min(meanGx, meanGy));
    const meanLap = texN ? lap / texN : 0;
    const darkFrac = dark / n;
    const texEnergy = meanGx + meanGy;

    const warmWood =
      surfHsl.h >= 16 &&
      surfHsl.h <= 52 &&
      surfHsl.s >= 18 &&
      surfRange >= 22 &&
      surfY >= 48 &&
      surfY <= 190;
    const wood =
      warmWood &&
      stdY >= 8 &&
      aniso >= 1.45 &&
      texEnergy >= 3.2 &&
      meanLap >= 4.5;
    const marble =
      surfY >= 168 &&
      surfHsl.s <= 28 &&
      surfRange <= 42 &&
      darkFrac >= 0.035 &&
      darkFrac <= 0.28 &&
      stdY >= 7 &&
      meanLap >= 3.8 &&
      aniso <= 2.4;
    const stone =
      (surfHsl.s <= 22 || surfRange <= 36) &&
      surfY >= 42 &&
      surfY <= 175 &&
      !marble &&
      stdY >= 9 &&
      meanLap >= 8 &&
      aniso <= 1.55 &&
      texEnergy >= 5.5;

    if (metallic) {
      named.appearance = "metallic";
      named.category = "Glänzend";
      if (goldish && !neutralBody) named.name = "Goldfarbenes glänzendes Metall";
      else if (copperish && !neutralBody) named.name = "Kupferfarbenes glänzendes Metall";
      else named.name = materialPhrase(named.name, "glänzendes Metall", "n");
    } else if (wood) {
      named.appearance = "wood";
      named.category = "Material";
      named.name = materialPhrase(named.name, "Holz", "n");
    } else if (marble) {
      named.appearance = "marble";
      named.category = "Material";
      named.name = materialPhrase(named.name, "Marmor", "m");
    } else if (stone) {
      named.appearance = "stone";
      named.category = "Material";
      named.name = materialPhrase(named.name, "Stein", "m");
    } else if (
      glossyChromatic &&
      named.name !== "Schwarz" &&
      named.name !== "Weiß" &&
      named.name !== "Grau" &&
      named.name !== "Dunkelgrau" &&
      named.name !== "Hellgrau"
    ) {
      named.appearance = "glossy";
      named.category = "Glänzend";
      named.name = `Glänzend ${named.name.charAt(0).toLowerCase()}${named.name.slice(1)}`;
    }

    return named;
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

  // Nur kräftiges Gelb / Rot / Blau als Remap-Ziele (kein Grün).
  // Weiß/Grau/Schwarz und Papier-Tints bleiben Nicht-Ziele; Maske: nur Striche.
  /**
   * CVD-safe solids for remapped chromatic strokes.
   * Paper (incl. beige/bluish casts), black ink and gray stay untouched.
   */
  const SAFE_PALETTE = [
    { r: 0, g: 0, b: 0 }, // Schwarz / Tinte (naming / detection only)
    { r: 255, g: 255, b: 255 }, // Weiß / Papier
    { r: 153, g: 153, b: 153 }, // Grau
    { r: 0, g: 95, b: 210 }, // Blau (kräftig)
    { r: 255, g: 215, b: 0 }, // Gelb (kräftig)
    { r: 230, g: 30, b: 40 }, // Rot (kräftig)
  ];

  const CHROMA_SAFE = SAFE_PALETTE.slice(3);
  const SAFE_BLUE = SAFE_PALETTE[3];
  const SAFE_YELLOW = SAFE_PALETTE[4];
  const SAFE_RED = SAFE_PALETTE[5];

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
    if (absMean >= 4 && absMean <= 48) {
      const spread =
        Math.abs(Math.abs(dr) - absMean) +
        Math.abs(Math.abs(dg) - absMean) +
        Math.abs(Math.abs(db) - absMean);
      // Near-uniform channel shift → lighting / fold, not a colored wash.
      if (spread <= 16) return true;
    }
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
   * Pale worksheet paper (cream, beige, cool blue/gray cast) — never ink.
   * HSL saturation is unreliable near white (cream can read S≈50–60%), so
   * gate on lightness + absolute RGB channel spread instead.
   */
  function isPaperLikeTint(r, g, b, paper) {
    const y = luminance(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    const paperY = paper.y || 255;
    const range = Math.max(r, g, b) - Math.min(r, g, b);
    const paperDelta = chromaDist(r, g, b, paper.r, paper.g, paper.b);

    // Near-white / cream / cool cast: bright + modest absolute RGB spread.
    if (hsl.l >= 86 && range <= 52) return true;
    if (y >= 205 && range <= 48 && hsl.l >= 80) return true;
    // Mild tint vs estimated paper (warm↔cool variation across a page).
    if (y >= paperY - 22 && range <= 46 && hsl.l >= 78) return true;
    if (paperDelta < 55 && range <= 48 && hsl.l >= 82 && y >= Math.min(198, paperY - 20)) {
      return true;
    }
    return false;
  }

  /**
   * True chromatic drawing ink (colored strokes/lines) — never paper/gray.
   * Neutrals, desk, soft lighting and pale paper washes are rejected so only
   * clear Buntstift / Marker / Diagramm strokes enter the mask.
   */
  function isSpecialColor(r, g, b, paper, onDark) {
    if (onDark) return false;
    const y = luminance(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    const paperDelta = chromaDist(r, g, b, paper.r, paper.g, paper.b);
    const paperY = paper.y || 255;
    const range = Math.max(r, g, b) - Math.min(r, g, b);

    // Paper tints (beige / cream / bluish) — never remap, even vs a different cast.
    if (isPaperLikeTint(r, g, b, paper)) return false;
    // White / near-white / cream — never remap
    if (hsl.l >= 88 && range < 55) return false;
    if (y >= paperY - 6 && range <= 36) return false;
    // Gray / black print / low absolute chroma — never remap
    // (Do not key off HSL S alone: cream paper has high S near white.)
    if (range < 34) return false;
    if (hsl.s < 18 && range < 48) return false;
    if (y <= 52 && hsl.s < 45) return false;
    // Close to paper → background
    if (paperDelta < 28 && range <= 40) return false;
    // Soft warm/cool lighting on blank paper
    if (isNeutralPaperShadow(r, g, b, paper) && range < 52) return false;
    // Desk / table around a worksheet
    if (y < paperY - 55 && hsl.s < 50 && range < 75) return false;
    // Muted dark logo glyphs
    if (y <= 115 && hsl.s < 45 && hsl.l < 48) return false;

    // Saturated marker / colored pencil — clear channel separation, darker than paper.
    if (
      range >= 42 &&
      paperDelta >= 40 &&
      hsl.l >= 14 &&
      hsl.l <= 78 &&
      (hsl.s >= 28 || range >= 60) &&
      y <= paperY - 12
    ) {
      return true;
    }
    // Bright but strongly chromatic highlighter stroke (not a paper wash).
    if (
      range >= 70 &&
      paperDelta >= 50 &&
      hsl.l >= 50 &&
      hsl.l <= 88 &&
      y <= paperY - 6 &&
      !isNeutralPaperShadow(r, g, b, paper)
    ) {
      return true;
    }
    // Fineliner / thin diagram stroke AA: still clearly chromatic, not gray.
    if (
      range >= 36 &&
      (hsl.s >= 26 || range >= 48) &&
      hsl.l >= 16 &&
      hsl.l <= 80 &&
      paperDelta >= 36 &&
      y <= paperY - 10 &&
      y >= paperY - 100 &&
      !isNeutralPaperShadow(r, g, b, paper)
    ) {
      return true;
    }
    // No pale wash / tinted-paper path — strokes/lines only.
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

    // Erode first so label↔stroke AA bridges split before components are formed.
    const seed = erodeSpecial(special, w, h);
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

      // Long / thin chromatic strokes only (fineliner / marker lines).
      const isLongStroke =
        meanSat >= 22 &&
        (span >= minDim * 0.12 ||
          (elongation >= 2.2 && span >= 16 && strokeW <= 4.5) ||
          (strokeW <= 1.8 && elongation >= 1.8 && span >= 12 && fillRatio <= 0.55));
      // Diffuse lighting / desk / cool cast clouds: large, modest chroma — not drawing.
      const isWashyShadowBlob =
        c.area >= Math.max(280, minDim * 0.9) &&
        meanSat < 34 &&
        meanPaperDelta < 52 &&
        fillRatio >= 0.16;
      // Huge connected regions (desk, wall, paper wash) must never count as drawing.
      const tooBigForFill = c.area >= Math.max(900, n * 0.06);
      const touchesBorder =
        c.minX <= 1 || c.minY <= 1 || c.maxX >= w - 2 || c.maxY >= h - 2;
      const borderBackground = touchesBorder && c.area >= Math.max(600, n * 0.035) && fillRatio >= 0.2;
      // Colored ring / closed diagram stroke (not a paper wash).
      // Large filled blobs are not remapped — lines only.
      const isMarkerDot =
        meanSat >= 24 &&
        c.area >= 4 &&
        c.area <= 140 &&
        span <= 18 &&
        fillRatio >= 0.35 &&
        elongation <= 2.4 &&
        strokeW >= 0.9;
      const isRingy =
        meanSat >= 24 &&
        c.area >= 120 &&
        span >= minDim * 0.18 &&
        fillRatio <= 0.5 &&
        elongation <= 3.2 &&
        periRatio >= 0.16;
      // Broken circle/arc fragments from AA gaps
      const isArcFragment =
        meanSat >= 22 &&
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
      // Colored lines / rings / ticks only — no large wash fills.
      c.isDrawing =
        !isGlyphLike &&
        !isWashyShadowBlob &&
        !c.isBackgroundBlob &&
        meanSat >= 22 &&
        (isLongStroke || isMarkerDot || isRingy || isArcFragment);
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
            const qr = data[qi];
            const qg = data[qi + 1];
            const qb = data[qi + 2];
            if (isPaperLikeTint(qr, qg, qb, paper)) continue;
            const qDelta = chromaDist(qr, qg, qb, paper.r, paper.g, paper.b);
            const qHsl = rgbToHsl(qr, qg, qb);
            const qRange = Math.max(qr, qg, qb) - Math.min(qr, qg, qb);
            if (qDelta < 30 || qRange < 28 || qHsl.l >= 90) continue;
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
        meanSat >= 18 &&
        (span >= minDim * 0.08 ||
          (elongation >= 2.2 && span >= 12 && fillRatio <= 0.5) ||
          (elongation >= 3.5 && span >= 8 && fillRatio <= 0.55));
      const isThinArc =
        meanSat >= 16 &&
        c.area >= 36 &&
        span >= Math.max(22, minDim * 0.05) &&
        fillRatio <= 0.34;
      // Tiny same-hue scraps next to already-masked drawing of that hue.
      let nearMasked = false;
      if (!isThinStroke && !isThinArc && c.area >= 8 && c.area <= 120 && meanSat >= 18) {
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
      // No thin-fill recovery — large pale paper regions stay untouched.
      if (isThinStroke || isThinArc || nearMasked) thinDrawing.add(root);
    });

    for (let p = 0; p < n; p += 1) {
      if (!special[p] || mask[p] || glyphBlock[p]) continue;
      if (thinDrawing.has(find(parent2, p))) mask[p] = 1;
    }

    // Final safety: never remap blocked glyph cores / their AA fringe,
    // and never remap paper-like tints that slipped into the mask.
    for (let p = 0; p < n; p += 1) {
      if (glyphBlock[p]) mask[p] = 0;
      if (!mask[p]) continue;
      const i = p * 4;
      if (isPaperLikeTint(data[i], data[i + 1], data[i + 2], paper)) mask[p] = 0;
    }

    return mask;
  }

  function hueDist(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  /**
   * Map source hue → only vivid Gelb / Rot / Blau.
   * Greens (and teal) intentionally snap to Blau — never a green target.
   */
  function nearestChromaSafe(h) {
    const hue = ((h % 360) + 360) % 360;
    // Yellow / gold / orange-yellow → Gelb
    if (hue >= 32 && hue < 85) return SAFE_YELLOW;
    // Green / chartreuse / teal → Blau (kein Grün-Ziel)
    if (hue >= 85 && hue < 175) return SAFE_BLUE;
    // Cyan / blue → Blau
    if (hue >= 175 && hue < 255) return SAFE_BLUE;
    // Purple / magenta → Rot
    if (hue >= 255 && hue < 330) return SAFE_RED;
    // Red / vermillion / warm orange-red → Rot
    if (hue >= 330 || hue < 32) return SAFE_RED;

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
    // Highlighter / pale wash: a bit richer, still wash-like (no paper neon).
    if (hsl.l >= 74 && hsl.s <= 58) {
      outS = clamp(Math.max(hsl.s * 1.18, 34), 30, 64);
      outL = clamp(hsl.l, 66, 90);
    } else if (hsl.l >= 62 && hsl.s < 40) {
      outS = clamp(Math.max(hsl.s * 1.22, 42), 36, 72);
      outL = clamp(hsl.l, 54, 88);
    } else {
      // Solid marker strokes: punchy CVD-safe chroma, keep relative lightness.
      outS = clamp(Math.max(72, safeHsl.s), 68, 96);
      outL = clamp(hsl.l, 18, 90);
    }
    const out = hslToRgb(safeHsl.h, outS, outL);
    data[i] = out.r;
    data[i + 1] = out.g;
    data[i + 2] = out.b;
  }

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
    const pixelsByRoot = new Map();
    for (let p = 0; p < n; p += 1) {
      if (!mask[p] || buckets[p] < 0) continue;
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
          sumR: 0,
          sumG: 0,
          sumB: 0,
          sumBucket: 0,
          sumSat: 0,
        };
        comps.set(root, c);
        pixelsByRoot.set(root, []);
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
      pixelsByRoot.get(root).push(p);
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
      const isStroke =
        c.area >= Math.max(24, minDim * 0.03) &&
        span >= Math.max(18, minDim * 0.055) &&
        meanSat >= 14 &&
        (elongation >= 1.45 ||
          (fillRatio <= 0.4 && span >= minDim * 0.1) ||
          (fillRatio <= 0.22 && span >= minDim * 0.16));
      if (!isStroke) return;
      const r = c.sumR / c.area;
      const g = c.sumG / c.area;
      const b = c.sumB / c.area;
      const named = nameColor(r, g, b);
      if (named.category === "Neutral") return;

      // Snap anchor to an actual stroke pixel nearest the centroid so connector
      // lines land on arcs/rings instead of floating in empty space.
      const cx = c.sumX / c.area;
      const cy = c.sumY / c.area;
      const pix = pixelsByRoot.get(c.root) || [];
      let ax = cx;
      let ay = cy;
      if (pix.length) {
        const stride = Math.max(1, Math.floor(pix.length / 400));
        let bestD2 = Infinity;
        for (let k = 0; k < pix.length; k += stride) {
          const p = pix[k];
          const px = p % w;
          const py = (p / w) | 0;
          const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
          if (d2 < bestD2) {
            bestD2 = d2;
            ax = px;
            ay = py;
          }
        }
      }
      const clampedX = clamp(ax, 8, w - 8);
      const clampedY = clamp(ay, 12, h - 8);
      candidates.push({
        name: named.name,
        bucket: Math.round(c.sumBucket / c.area),
        area: c.area,
        span,
        ax: clampedX,
        ay: clampedY,
        lx: clampedX,
        ly: clampedY,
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

  function boxesOverlap(a, b, pad) {
    return (
      a.x - pad < b.x + b.w &&
      a.x + a.w + pad > b.x &&
      a.y - pad < b.y + b.h &&
      a.y + a.h + pad > b.y
    );
  }

  function paintSketchLabelsOnCanvas(ctx, w, h, labels) {
    if (!ctx || !labels || !labels.length) return;

    const fontPx = clamp(Math.round(Math.min(w, h) * 0.028), 11, 22);
    ctx.save();
    ctx.font = `700 ${fontPx}px "Atkinson Hyperlegible", -apple-system, "Segoe UI", sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    const placedBoxes = [];
    const offset = Math.max(14, Math.round(fontPx * 1.15));
    const haloWidth = Math.max(2.6, fontPx * 0.2);
    const lineWidth = Math.max(1.2, fontPx * 0.095);
    const dotRadius = Math.max(2.4, fontPx * 0.16);

    for (let i = 0; i < labels.length; i += 1) {
      const lab = labels[i];
      const ax = typeof lab.ax === "number" ? lab.ax : lab.lx;
      const ay = typeof lab.ay === "number" ? lab.ay : lab.ly;
      const text = lab.name;
      const padX = Math.max(5, Math.round(fontPx * 0.38));
      const padY = Math.max(3, Math.round(fontPx * 0.28));
      const tw = ctx.measureText(text).width;
      const boxW = tw + padX * 2;
      const boxH = fontPx + padY * 2;

      const preferRight = ax + offset + boxW + 6 <= w;
      const baseX = preferRight ? ax + offset : ax - offset - boxW;
      const baseY = ay - boxH / 2;

      const candidates = [
        { x: baseX, y: baseY },
        { x: baseX, y: ay - boxH - Math.round(fontPx * 0.55) },
        { x: baseX, y: ay + Math.round(fontPx * 0.55) },
        { x: preferRight ? ax - offset - boxW : ax + offset, y: baseY },
      ];

      let box = null;
      for (let c = 0; c < candidates.length; c += 1) {
        const cand = {
          x: clamp(candidates[c].x, 4, w - boxW - 4),
          y: clamp(candidates[c].y, 4, h - boxH - 4),
          w: boxW,
          h: boxH,
        };
        if (!placedBoxes.some((other) => boxesOverlap(cand, other, 4))) {
          box = cand;
          break;
        }
      }
      if (!box) {
        box = {
          x: clamp(baseX, 4, w - boxW - 4),
          y: clamp(baseY, 4, h - boxH - 4),
          w: boxW,
          h: boxH,
        };
      }
      placedBoxes.push(box);

      // Connect pill edge to the stroke anchor with a thin line and dot.
      const edgeX = clamp(ax, box.x, box.x + box.w);
      const edgeY = clamp(ay, box.y, box.y + box.h);
      if (Math.hypot(edgeX - ax, edgeY - ay) > dotRadius + 1) {
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(edgeX, edgeY);
        ctx.strokeStyle = "rgba(4, 9, 27, 0.72)";
        ctx.lineWidth = haloWidth;
        ctx.lineCap = "round";
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(edgeX, edgeY);
        ctx.strokeStyle = "rgba(243, 244, 246, 0.94)";
        ctx.lineWidth = lineWidth;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(ax, ay, dotRadius + 0.9, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4, 9, 27, 0.78)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ax, ay, dotRadius, 0, Math.PI * 2);
      ctx.fillStyle = "#f3f4f6";
      ctx.fill();

      // Soft dark pill so names stay readable on any remapped stroke.
      ctx.fillStyle = "rgba(7, 15, 38, 0.84)";
      const r = Math.min(8, boxH / 2);
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(box.x, box.y, box.w, box.h, r);
      } else {
        ctx.rect(box.x, box.y, box.w, box.h);
      }
      ctx.fill();
      ctx.strokeStyle = "rgba(243, 244, 246, 0.36)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#f3f4f6";
      ctx.fillText(text, box.x + padX, box.y + box.h / 2 + 0.5);
    }
    ctx.restore();
  }

  function paintSketchLabels(imageData, labels) {
    if (!labels || !labels.length || typeof document === "undefined") return imageData;
    const { width: w, height: h } = imageData;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.putImageData(imageData, 0, 0);
    paintSketchLabelsOnCanvas(ctx, w, h, labels);
    const out = ctx.getImageData(0, 0, w, h);
    imageData.data.set(out.data);
    return imageData;
  }

  function shouldSkipRemapPixel(r, g, b, paper) {
    const hsl = rgbToHsl(r, g, b);
    const range = Math.max(r, g, b) - Math.min(r, g, b);
    if (isPaperLikeTint(r, g, b, paper)) return true;
    if (range < 34 || hsl.l >= 90) return true;
    if (hsl.s < 18 && range < 48) return true;
    if (chromaDist(r, g, b, paper.r, paper.g, paper.b) < 30 && range < 55) return true;
    return false;
  }

  /**
   * Remap only chromatic drawing strokes/lines.
   * Paper (incl. beige/bluish casts), black/dark print, and text stay unchanged.
   * @param {{ labels?: boolean, paintLabels?: boolean, returnLabels?: boolean }} [opts]
   */
  function remapForRedGreen(imageData, opts) {
    const data = imageData.data;
    const mask = buildDrawingMask(imageData);
    const paper = estimatePaper(imageData);
    const wantLabels = !!(opts && opts.labels);
    const shouldPaint = !opts || opts.paintLabels !== false;
    const labels = wantLabels ? collectSketchLabels(imageData, mask) : null;

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      if (shouldSkipRemapPixel(data[i], data[i + 1], data[i + 2], paper)) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      remapMaskedPixel(data, i, hsl);
    }
    if (shouldPaint && labels && labels.length) paintSketchLabels(imageData, labels);
    if (opts && opts.returnLabels) return { imageData, labels: labels || [] };
    return imageData;
  }

  function boostMasked(imageData, mask, paper) {
    const data = imageData.data;
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      if (paper && shouldSkipRemapPixel(data[i], data[i + 1], data[i + 2], paper)) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (hsl.l < 8 || hsl.l > 90) continue;
      const range = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
      if (range < 34) continue;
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
   * colored strokes on paper and leaves paper/text/labels untouched.
   * @param {{ labels?: boolean, paintLabels?: boolean, returnLabels?: boolean }} [opts]
   */
  function remapThorough(imageData, opts) {
    const mask = buildDrawingMask(imageData);
    const paper = estimatePaper(imageData);
    const wantLabels = opts ? opts.labels !== false : true;
    const shouldPaint = !opts || opts.paintLabels !== false;
    const labels = wantLabels ? collectSketchLabels(imageData, mask) : null;
    boostMasked(imageData, mask, paper);
    const data = imageData.data;
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (!mask[p]) continue;
      if (shouldSkipRemapPixel(data[i], data[i + 1], data[i + 2], paper)) continue;
      const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      remapMaskedPixel(data, i, hsl);
    }
    if (shouldPaint && labels && labels.length) paintSketchLabels(imageData, labels);
    if (opts && opts.returnLabels) return { imageData, labels: labels || [] };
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
    formatLightnessSaturation,
    computeWhiteBalance,
    applyWhiteBalance,
    rgbToHex,
    rgbToHsl,
    hslToRgb,
    samplePointRgb,
    analyzeSmartPatch,
    applyWhiteBalanceToImageData,
    remapForRedGreen,
    remapThorough,
    detectWorksheet,
    estimatePaper,
    buildDrawingMask,
    collectSketchLabels,
    paintSketchLabels,
    paintSketchLabelsOnCanvas,
    SAFE_PALETTE,
    nearestChromaSafe,
  };
})(typeof self !== "undefined" ? self : window);
