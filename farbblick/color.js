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

  global.FarbblickColor = {
    nameColor,
    rgbToHex,
    rgbToHsl,
    averageRgb,
  };
})(window);
