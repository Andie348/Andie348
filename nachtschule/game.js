(() => {
  "use strict";

  // Nachtschule — classic FPS + random Flurschule each run.
  // Tiles ≈ 1 m. 0 wall, 1 hall, 2 locker, 3 exit, 4 class, 5 WC, 6 gym.
  const WALL_H = 3.15;
  const EYE = 1.55;
  const BASE_FOV = 68;
  const LOOK_SENS = 0.0022;
  const TOUCH_LOOK = 0.0034;
  // Interactive Spinde — taller/wider/deeper so they read as real lockers in the hall
  const LOCKER_W = 1.12;
  const LOCKER_H = 2.55;
  const LOCKER_D = 0.55;
  // Nudge toward wall so the deep body sits flush; doors stay on the corridor face
  const LOCKER_WALL_NUDGE = 0.28;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let lastSoloSeed = null;

  /** Cryptographically strong when available; never returns the previous solo seed. */
  function newSeed() {
    let r = 0;
    try {
      if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        crypto.getRandomValues(buf);
        r = buf[0] >>> 0;
      }
    } catch (_) { /* fall through */ }
    if (!r) r = ((Math.random() * 0xffffffff) ^ (Date.now() | 0)) >>> 0;
    r = (r ^ ((performance.now() * 1000) | 0)) >>> 0;
    if (r === 0) r = 0xa11ce >>> 0;
    if (lastSoloSeed != null && r === lastSoloSeed) {
      r = (r ^ 0x9e3779b9 ^ ((lastSoloSeed << 7) >>> 0)) >>> 0;
      if (r === 0 || r === lastSoloSeed) r = (lastSoloSeed + 0x6d2b79f5) >>> 0;
    }
    return r >>> 0;
  }

  /** True only for explicit MP start payloads — never MouseEvent / DOM objects. */
  function isMpStartOpts(opts) {
    if (!opts || typeof opts !== "object" || Array.isArray(opts)) return false;
    if (typeof opts.seed !== "number" && typeof opts.seed !== "string") return false;
    if (!Number.isFinite(Number(opts.seed))) return false;
    // Require seat and/or host so random objects cannot sticky-bind a session
    return ("seat" in opts) || ("host" in opts);
  }

  /**
   * Procedural multi-wing Flurschule: 3 parallel E–W halls + many Quergänge,
   * West-/Ostflügel, Stichgänge (partial branches), Klassen, WC, Turnhalle,
   * Spinde, EXIT far from spawn. Larger branched campus per seed.
   */
  function generateSchool(seed) {
    const rand = mulberry32(seed);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const hallish = new Set([1, 2, 3]);
    const roomTiles = new Set([4, 5, 6]);
    const walk = new Set([1, 2, 3, 4, 5, 6]);

    for (let attempt = 0; attempt < 80; attempt++) {
      // Bigger campus footprint — multi-wing, not a single long corridor
      const W = 98 + ((rand() * 22) | 0); // ~98–119
      const H = 80 + ((rand() * 18) | 0); // ~80–97
      const map = Array.from({ length: H }, () => Array(W).fill(0));
      const paint = (x0, y0, x1, y1, tile) => {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) continue;
            map[y][x] = tile;
          }
        }
      };

      const hallW = rand() < 0.35 ? 3 : 4;
      const roomD = 5 + ((rand() * 2) | 0); // classroom depth
      const bandGap = 1; // solid wall strip between facing room rows

      // Three parallel E–W halls: Nordflügel → Hauptflur → Südflügel
      const hallN0 = 1 + roomD;
      const hallN1 = hallN0 + hallW - 1;
      const midBand0 = hallN1 + 1;
      const midBand1 = midBand0 + roomD - 1;
      const midBand2 = midBand1 + bandGap + 1;
      const midBand3 = midBand2 + roomD - 1;
      const hallM0 = midBand3 + 1;
      const hallM1 = hallM0 + hallW - 1;
      const southBand0 = hallM1 + 1;
      const southBand1 = southBand0 + roomD - 1;
      const southBand2 = southBand1 + bandGap + 1;
      const southBand3 = southBand2 + roomD - 1;
      const hallS0 = southBand3 + 1;
      const hallS1 = hallS0 + hallW - 1;

      if (hallS1 + 16 >= H - 2) continue;

      const spawnWest = rand() < 0.55;
      const halls = [
        { y0: hallN0, y1: hallN1, mid: hallN0 + hallW / 2, name: "nord" },
        { y0: hallM0, y1: hallM1, mid: hallM0 + hallW / 2, name: "haupt" },
        { y0: hallS0, y1: hallS1, mid: hallS0 + hallW / 2, name: "sued" },
      ];
      const hallY0 = hallM0;
      const hallY1 = hallM1;
      const midY = hallM0 + hallW / 2;

      // Carve the three E–W halls + vestibules
      for (const h of halls) {
        paint(1, h.y0, W - 2, h.y1, 1);
        paint(1, h.y0 - 1, 8, h.y1 + 1, 1);
        paint(W - 9, h.y0 - 1, W - 2, h.y1 + 1, 1);
      }

      const spawn = spawnWest
        ? { x: 3.5, y: midY }
        : { x: W - 3.5, y: midY };

      const rooms = [];
      const placeRoomRow = (yAttach, side, y0, y1, xMin, xMax) => {
        let x = xMin;
        while (x < xMax - 5) {
          const rw = 5 + ((rand() * 4) | 0);
          if (x + rw >= xMax) break;
          paint(x, y0, x + rw - 1, y1, 4);
          rooms.push({ side, hallY: yAttach, x0: x, y0, x1: x + rw - 1, y1 });
          x += rw + 1 + ((rand() * 2) | 0);
        }
      };

      // Nordflügel rooms
      placeRoomRow(hallN0, "n", 1, hallN0 - 1, 2, W - 2);
      placeRoomRow(hallN1, "s", midBand0, midBand1, 2, W - 2);
      // Hauptflur rooms (facing band between N and M already partly filled north side)
      placeRoomRow(hallM0, "n", midBand2, midBand3, 2, W - 2);
      placeRoomRow(hallM1, "s", southBand0, southBand1, 2, W - 2);
      // Südflügel rooms
      placeRoomRow(hallS0, "n", southBand2, southBand3, 2, W - 2);

      // Quergänge: 4–5 full N–S links across all three halls (branched grid)
      const qw = 3 + ((rand() * 2) | 0);
      const crossXs = [];
      const crossCandidates = [
        11 + ((rand() * 5) | 0),
        Math.floor(W * 0.28) + ((rand() * 5) | 0),
        Math.floor(W * 0.46) + ((rand() * 5) | 0),
        Math.floor(W * 0.64) + ((rand() * 5) | 0),
        W - 22 - ((rand() * 5) | 0),
      ];
      // Occasionally drop one mid candidate so spacing stays coherent
      if (rand() < 0.35) {
        crossCandidates.splice(1 + ((rand() * 3) | 0), 1);
      }
      for (const cx of crossCandidates) {
        if (cx < 8 || cx + qw >= W - 4) continue;
        if (crossXs.some((c) => Math.abs(c - cx) < qw + 7)) continue;
        crossXs.push(cx);
        paint(cx, hallN0, cx + qw - 1, hallS1, 1);
      }
      if (crossXs.length < 3) continue;
      crossXs.sort((a, b) => a - b);
      const midCross = crossXs[Math.floor(crossXs.length / 2)];

      // Partial Quergänge (Stichäste): only Nord↔Haupt or Haupt↔Süd — extra branches
      const partialCrosses = [];
      const tryPartial = (cx, y0, y1) => {
        if (cx < 9 || cx + qw >= W - 5) return;
        if (crossXs.some((c) => Math.abs(c - cx) < qw + 6)) return;
        if (partialCrosses.some((c) => Math.abs(c.x - cx) < qw + 6)) return;
        paint(cx, y0, cx + qw - 1, y1, 1);
        partialCrosses.push({ x: cx, w: qw, y0, y1 });
      };
      tryPartial(
        Math.floor((crossXs[0] + crossXs[1]) / 2) + ((rand() * 3) | 0) - 1,
        hallN0,
        hallM1
      );
      if (crossXs.length >= 3) {
        tryPartial(
          Math.floor((crossXs[crossXs.length - 2] + crossXs[crossXs.length - 1]) / 2)
            + ((rand() * 3) | 0) - 1,
          hallM0,
          hallS1
        );
      }
      if (rand() < 0.7 && crossXs.length >= 4) {
        tryPartial(
          Math.floor((crossXs[1] + crossXs[2]) / 2) + ((rand() * 2) | 0),
          hallN0,
          hallM1
        );
      }

      // Westflügel: N–S wing hall with rooms east of the wing
      const westWingX0 = 8 + ((rand() * 3) | 0);
      const westWingX1 = westWingX0 + hallW - 1;
      const wingY1 = hallS1;
      paint(westWingX0, hallN0, westWingX1, wingY1, 1);
      for (const h of halls) paint(1, h.y0, westWingX1 + 2, h.y1, 1);
      {
        let y = hallM0 + 1;
        while (y < hallS0 - 2) {
          const rh = 4 + ((rand() * 3) | 0);
          if (y + rh >= hallS0) break;
          const rx0 = westWingX1 + 1;
          const rx1 = Math.min(rx0 + 6 + ((rand() * 3) | 0), crossXs[0] - 2);
          if (rx1 - rx0 >= 4) {
            paint(rx0, y, rx1, y + rh - 1, 4);
            rooms.push({
              side: "w", hallY: westWingX1, x0: rx0, y0: y, x1: rx1, y1: y + rh - 1,
            });
          }
          y += rh + 1 + ((rand() * 2) | 0);
        }
      }

      // Ostflügel: N–S wing hall with rooms west of the wing
      const wingX0 = W - 15 - ((rand() * 4) | 0);
      const wingX1 = wingX0 + hallW - 1;
      paint(wingX0, hallN0, wingX1, wingY1, 1);
      // Connect wing into each E–W hall
      for (const h of halls) paint(wingX0 - 2, h.y0, W - 2, h.y1, 1);
      // Rooms west of wing hall (between wing and main body)
      {
        let y = hallM0 + 1;
        while (y < hallS0 - 2) {
          const rh = 4 + ((rand() * 3) | 0);
          if (y + rh >= hallS0) break;
          const rx0 = Math.max(midCross + qw + 2, wingX0 - 9);
          const rx1 = wingX0 - 1;
          if (rx1 - rx0 >= 4) {
            paint(rx0, y, rx1, y + rh - 1, 4);
            rooms.push({
              side: "e", hallY: wingX0, x0: rx0, y0: y, x1: rx1, y1: y + rh - 1,
            });
          }
          y += rh + 1 + ((rand() * 2) | 0);
        }
      }

      // E–W Stichgänge off Quergänge (short branches with Klassen pockets)
      const branchHalls = [];
      for (let ci = 0; ci < crossXs.length; ci++) {
        if (rand() > 0.58) continue;
        const cx = crossXs[ci];
        const betweenNM = rand() < 0.5;
        // Sit just off an E–W hall into the classroom band → T-junction branch
        const by0 = betweenNM ? hallN1 + 2 : hallM1 + 2;
        const by1 = by0 + hallW - 1;
        if (by1 >= hallS0 - 1) continue;
        if (halls.some((h) => by0 <= h.y1 && by1 >= h.y0)) continue;
        const goEast = rand() < 0.5;
        const len = 9 + ((rand() * 7) | 0);
        let bx0;
        let bx1;
        if (goEast) {
          bx0 = cx + qw;
          bx1 = Math.min(W - 4, bx0 + len - 1);
          // Stop before next full Quergang / Ostflügel
          const next = crossXs.find((c) => c > cx);
          if (next) bx1 = Math.min(bx1, next - 2);
          bx1 = Math.min(bx1, wingX0 - 2);
        } else {
          bx1 = cx - 1;
          bx0 = Math.max(westWingX1 + 2, bx1 - len + 1);
          const prev = [...crossXs].reverse().find((c) => c < cx);
          if (prev != null) bx0 = Math.max(bx0, prev + qw + 1);
        }
        if (bx1 - bx0 < 6) continue;
        paint(bx0, by0, bx1, by1, 1);
        // Mouth into the Quergang
        paint(cx, by0, cx + qw - 1, by1, 1);
        branchHalls.push({
          x0: bx0, x1: bx1, y0: by0, y1: by1, mid: by0 + hallW / 2, from: cx,
        });
        // Rooms along the branch (north and/or south face)
        const placeBranchRooms = (side, y0, y1) => {
          let x = bx0 + 1;
          while (x < bx1 - 4) {
            const rw = 4 + ((rand() * 3) | 0);
            if (x + rw > bx1 - 1) break;
            paint(x, y0, x + rw - 1, y1, 4);
            rooms.push({
              side, hallY: side === "n" ? by0 : by1, x0: x, y0, x1: x + rw - 1, y1,
            });
            x += rw + 1 + ((rand() * 2) | 0);
          }
        };
        if (by0 - 4 > 1 && !halls.some((h) => by0 - 1 >= h.y0 && by0 - 1 <= h.y1)) {
          placeBranchRooms("n", Math.max(1, by0 - roomD + 1), by0 - 1);
        }
        if (by1 + 4 < H - 2 && !halls.some((h) => by1 + 1 >= h.y0 && by1 + 1 <= h.y1)) {
          placeBranchRooms("s", by1 + 1, Math.min(H - 3, by1 + roomD - 1));
        }
      }
      if (branchHalls.length < 1 && rand() < 0.85) continue;

      // Turnhalle south of Südflügel via one Quergang (+ optional second linker)
      const gymLink = crossXs[1 + ((rand() * Math.max(1, crossXs.length - 1)) | 0)] || crossXs[0];
      const qx = gymLink;
      const gymTop = hallS1 + 6 + ((rand() * 3) | 0);
      paint(qx, hallS1, qx + qw - 1, gymTop, 1);
      // Second gym approach from another Quergang → more routing choices
      let qx2 = null;
      {
        const others = crossXs.filter((c) => Math.abs(c - qx) >= qw + 10);
        if (others.length && rand() < 0.75) {
          qx2 = others[((rand() * others.length) | 0)];
          paint(qx2, hallS1, qx2 + qw - 1, gymTop, 1);
        }
      }
      const gx0 = Math.max(4, Math.min(qx, qx2 ?? qx) - 10);
      const gx1 = Math.min(W - 5, Math.max(qx, qx2 ?? qx) + qw + 12);
      paint(gx0, gymTop, gx1, Math.min(H - 3, gymTop + 11), 6);
      paint(qx, gymTop, qx + qw - 1, gymTop, 1);
      if (qx2 != null) paint(qx2, gymTop, qx2 + qw - 1, gymTop, 1);

      // Rooms south of Südflügel (beside gym linker)
      {
        let x = 2;
        const maxY = Math.min(gymTop - 2, hallS1 + roomD);
        while (x < W - 10) {
          const rw = 5 + ((rand() * 3) | 0);
          if (x + rw >= W - 3) break;
          // Skip over gym linker(s)
          if (x <= qx + qw && x + rw >= qx) {
            x = qx + qw + 1;
            continue;
          }
          if (qx2 != null && x <= qx2 + qw && x + rw >= qx2) {
            x = qx2 + qw + 1;
            continue;
          }
          paint(x, hallS1 + 1, x + rw - 1, maxY, 4);
          rooms.push({
            side: "s", hallY: hallS1, x0: x, y0: hallS1 + 1, x1: x + rw - 1, y1: maxY,
          });
          x += rw + 1 + ((rand() * 2) | 0);
        }
      }

      // WC blocks near vestibules on Haupt + Süd + wings
      paint(1, hallM1 + 1, 4, Math.min(hallM1 + 5, southBand1), 5);
      paint(W - 6, hallM1 + 1, W - 3, Math.min(hallM1 + 5, southBand1), 5);
      paint(1, hallS1 + 1, 4, Math.min(hallS1 + 5, gymTop - 1), 5);
      paint(W - 6, hallN0 - 5, W - 3, hallN0 - 1, 5);
      paint(westWingX1 + 1, hallN0 - 5, westWingX1 + 4, hallN0 - 1, 5);

      // Re-carve halls over rooms that may have bled
      for (const h of halls) {
        paint(1, h.y0, W - 2, h.y1, 1);
        paint(1, h.y0 - 1, 8, h.y1 + 1, 1);
        paint(W - 9, h.y0 - 1, W - 2, h.y1 + 1, 1);
      }
      for (const cx of crossXs) paint(cx, hallN0, cx + qw - 1, hallS1, 1);
      for (const pc of partialCrosses) paint(pc.x, pc.y0, pc.x + pc.w - 1, pc.y1, 1);
      for (const b of branchHalls) {
        paint(b.x0, b.y0, b.x1, b.y1, 1);
        paint(b.from, b.y0, b.from + qw - 1, b.y1, 1);
      }
      paint(qx, hallS1, qx + qw - 1, gymTop, 1);
      if (qx2 != null) paint(qx2, hallS1, qx2 + qw - 1, gymTop, 1);
      paint(wingX0, hallN0, wingX1, wingY1, 1);
      paint(westWingX0, hallN0, westWingX1, wingY1, 1);

      // Seal room tiles that border halls → solid door walls
      const toSeal = [];
      for (let y = 1; y < H - 1; y++) {
        for (let xx = 1; xx < W - 1; xx++) {
          if (!roomTiles.has(map[y][xx])) continue;
          let bordersHall = false;
          for (const [dx, dy] of dirs) {
            if (hallish.has(map[y + dy][xx + dx])) {
              bordersHall = true;
              break;
            }
          }
          if (bordersHall) toSeal.push([xx, y]);
        }
      }
      for (const [sx, sy] of toSeal) map[sy][sx] = 0;

      // Punch doors ONLY at wall-segment ends — never mid-wall in an open stretch.
      // After vestibule/cross carving + sealing, find the real hall-facing wall runs
      // (same adjacency spirit as placeLockerAgainst) and open only their termini.
      // Door records keep hall facing so meshes sit coplanar with the wall opening
      const doors = [];
      const placeDoorAtWallEnd = (x, y, hallDx, hallDy) => {
        if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return false;
        if (map[y][x] !== 0) return false;
        const towardHall = map[y + hallDy]?.[x + hallDx];
        const towardRoom = map[y - hallDy]?.[x - hallDx];
        if (!hallish.has(towardHall)) return false;
        if (towardRoom === 0 || towardRoom == null) return false;
        doors.push({ x, y, hallDx, hallDy });
        return true;
      };

      const uniqCells = (cells) => {
        const seen = new Set();
        const out = [];
        for (const c of cells) {
          const k = `${c.x},${c.y}`;
          if (seen.has(k)) continue;
          seen.add(k);
          out.push(c);
        }
        return out;
      };

      /** Open up to two tiles at one end of a contiguous wall segment. */
      const punchSegmentEnds = (seg) => {
        if (!seg.length) return;
        const preferLow = rand() < 0.5;
        const lo = seg[0];
        const hi = seg[seg.length - 1];
        const lo2 = seg[Math.min(1, seg.length - 1)];
        const hi2 = seg[Math.max(0, seg.length - 2)];
        const order = uniqCells(
          preferLow ? [lo, lo2, hi, hi2] : [hi, hi2, lo, lo2]
        );
        let placed = 0;
        for (const c of order) {
          if (placeDoorAtWallEnd(c.x, c.y, c.hallDx, c.hallDy)) {
            placed += 1;
            if (placed >= 2) return;
          }
        }
        if (placed === 0) {
          const f = order[0];
          if (f && map[f.y]?.[f.x] === 0) {
            doors.push({ x: f.x, y: f.y, hallDx: f.hallDx, hallDy: f.hallDy });
          }
        }
      };

      /** Group collinear face walls into contiguous runs, punch only run ends. */
      const punchWallRuns = (cells, alongX) => {
        if (!cells.length) return;
        const groups = new Map();
        for (const c of cells) {
          const key = alongX ? c.y : c.x;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(c);
        }
        for (const list of groups.values()) {
          list.sort((a, b) => (alongX ? a.x - b.x : a.y - b.y));
          let seg = [list[0]];
          for (let i = 1; i < list.length; i++) {
            const prev = list[i - 1];
            const cur = list[i];
            const cont = alongX ? cur.x === prev.x + 1 : cur.y === prev.y + 1;
            if (!cont) {
              punchSegmentEnds(seg);
              seg = [cur];
            } else {
              seg.push(cur);
            }
          }
          punchSegmentEnds(seg);
        }
      };

      for (const r of rooms) {
        const cells = [];
        if (r.side === "n") {
          // Hall south of room — scan room footprint for sealed face walls
          for (let x = r.x0; x <= r.x1; x++) {
            for (let y = r.y0; y <= r.y1; y++) {
              if (map[y][x] !== 0) continue;
              if (!hallish.has(map[y + 1]?.[x])) continue;
              if (!roomTiles.has(map[y - 1]?.[x])) continue;
              cells.push({ x, y, hallDx: 0, hallDy: 1 });
            }
          }
          punchWallRuns(cells, true);
        } else if (r.side === "s") {
          for (let x = r.x0; x <= r.x1; x++) {
            for (let y = r.y0; y <= r.y1; y++) {
              if (map[y][x] !== 0) continue;
              if (!hallish.has(map[y - 1]?.[x])) continue;
              if (!roomTiles.has(map[y + 1]?.[x])) continue;
              cells.push({ x, y, hallDx: 0, hallDy: -1 });
            }
          }
          punchWallRuns(cells, true);
        } else if (r.side === "e") {
          for (let y = r.y0; y <= r.y1; y++) {
            for (let x = r.x0; x <= r.x1; x++) {
              if (map[y][x] !== 0) continue;
              if (!hallish.has(map[y]?.[x + 1])) continue;
              if (!roomTiles.has(map[y]?.[x - 1])) continue;
              cells.push({ x, y, hallDx: 1, hallDy: 0 });
            }
          }
          punchWallRuns(cells, false);
        } else if (r.side === "w") {
          // Westflügel: hall west of room
          for (let y = r.y0; y <= r.y1; y++) {
            for (let x = r.x0; x <= r.x1; x++) {
              if (map[y][x] !== 0) continue;
              if (!hallish.has(map[y]?.[x - 1])) continue;
              if (!roomTiles.has(map[y]?.[x + 1])) continue;
              cells.push({ x, y, hallDx: -1, hallDy: 0 });
            }
          }
          punchWallRuns(cells, false);
        }
      }

      // Vestibule / WC openings near hall ends (wall tiles only — skip if already open)
      for (const h of halls) {
        placeDoorAtWallEnd(3, h.y1 + 1, 0, -1);
        placeDoorAtWallEnd(W - 4, h.y1 + 1, 0, -1);
        placeDoorAtWallEnd(3, h.y0 - 1, 0, 1);
        placeDoorAtWallEnd(W - 4, h.y0 - 1, 0, 1);
      }
      // Gym linker mouth: doorway props only at the opening's ends
      // (full qw span is already hall via paint — no mid-run door mesh).
      // hallDy -1: approach from linker (north); frames flush with mouth walls.
      if (qw <= 2) {
        for (let i = 0; i < qw; i++) {
          doors.push({ x: qx + i, y: gymTop, hallDx: 0, hallDy: -1 });
        }
      } else {
        doors.push(
          { x: qx, y: gymTop, hallDx: 0, hallDy: -1 },
          { x: qx + qw - 1, y: gymTop, hallDx: 0, hallDy: -1 }
        );
      }

      for (const d of doors) {
        const dx = d.x;
        const dy = d.y;
        if (dx > 0 && dy > 0 && dx < W - 1 && dy < H - 1) map[dy][dx] = 1;
      }

      // Fill accidental 1-tile hall pinches
      let pruned = true;
      while (pruned) {
        pruned = false;
        for (let y = 1; y < H - 1; y++) {
          for (let xx = 1; xx < W - 1; xx++) {
            if (map[y][xx] !== 0) continue;
            let hallN = 0;
            let wallN = 0;
            for (const [dx, dy] of dirs) {
              const t = map[y + dy][xx + dx];
              if (t === 0) wallN += 1;
              else if (hallish.has(t)) hallN += 1;
            }
            if (hallN >= 3 && wallN <= 1) {
              map[y][xx] = 1;
              pruned = true;
            }
          }
        }
      }

      // Spinde ONLY against solid walls — never freestanding in open hall space.
      // placeLockerAgainst requires the named neighbor to be wall (tile 0).
      const lockers = [];
      const placeLockerAgainst = (xx, yy, wallDx, wallDy) => {
        if (map[yy]?.[xx] !== 1) return false;
        if (map[yy + wallDy]?.[xx + wallDx] !== 0) return false;
        // Refuse island / intersection tiles: need a wall behind, open walk space in front
        const front = map[yy - wallDy]?.[xx - wallDx];
        if (front === 0 || front == null) return false;
        map[yy][xx] = 2;
        lockers.push({ x: xx, y: yy });
        return true;
      };
      for (const h of halls) {
        for (let xx = 3; xx < W - 3; xx++) {
          if (xx % 4 !== 0) continue;
          // North / south hall edges only — flush to the wall strip
          placeLockerAgainst(xx, h.y0, 0, -1);
          placeLockerAgainst(xx, h.y1, 0, 1);
        }
      }
      for (const cx of crossXs) {
        for (let y = hallN1 + 2; y < hallS0; y += 3) {
          // Skip E–W hall bands (open intersections) — wall check also rejects these
          if (halls.some((h) => y >= h.y0 && y <= h.y1)) continue;
          if (branchHalls.some((b) => y >= b.y0 && y <= b.y1)) continue;
          placeLockerAgainst(cx, y, -1, 0);
          placeLockerAgainst(cx + qw - 1, y, 1, 0);
        }
      }
      for (const pc of partialCrosses) {
        for (let y = pc.y0 + 2; y < pc.y1 - 1; y += 3) {
          if (halls.some((h) => y >= h.y0 && y <= h.y1)) continue;
          placeLockerAgainst(pc.x, y, -1, 0);
          placeLockerAgainst(pc.x + pc.w - 1, y, 1, 0);
        }
      }
      for (const b of branchHalls) {
        for (let xx = b.x0 + 2; xx < b.x1 - 1; xx += 4) {
          placeLockerAgainst(xx, b.y0, 0, -1);
          placeLockerAgainst(xx, b.y1, 0, 1);
        }
      }
      for (let y = hallS1 + 2; y < gymTop; y += 3) {
        placeLockerAgainst(qx, y, -1, 0);
        placeLockerAgainst(qx + qw - 1, y, 1, 0);
        if (qx2 != null) {
          placeLockerAgainst(qx2, y, -1, 0);
          placeLockerAgainst(qx2 + qw - 1, y, 1, 0);
        }
      }
      for (let y = hallN0 + 1; y < hallS1; y += 4) {
        // Ost-/Westflügel edges: only where a real wall flanks the wing (not hall crossings)
        if (halls.some((h) => y >= h.y0 && y <= h.y1)) continue;
        placeLockerAgainst(wingX0, y, -1, 0);
        placeLockerAgainst(wingX1, y, 1, 0);
        placeLockerAgainst(westWingX0, y, -1, 0);
        placeLockerAgainst(westWingX1, y, 1, 0);
      }
      // Final sweep: cull any Spind that lost its wall (belt-and-suspenders)
      for (let i = lockers.length - 1; i >= 0; i--) {
        const { x: lx, y: ly } = lockers[i];
        const hasWall =
          map[ly - 1]?.[lx] === 0 ||
          map[ly + 1]?.[lx] === 0 ||
          map[ly]?.[lx - 1] === 0 ||
          map[ly]?.[lx + 1] === 0;
        if (!hasWall) {
          map[ly][lx] = 1;
          lockers.splice(i, 1);
        }
      }

      // EXIT on outer campus edge — opposite end from spawn, Südflügel vestibule
      // (flush to perimeter wall strip; never mid-corridor clutter)
      let exit;
      if (spawnWest) {
        paint(W - 7, hallS0, W - 2, hallS1, 1);
        paint(W - 5, hallS1, W - 2, Math.min(H - 3, hallS1 + 3), 1);
        const ex = W - 2;
        const ey = hallS1 + 2;
        map[ey][ex] = 3;
        map[ey][ex - 1] = 1;
        if (map[ey - 1]?.[ex] === 0) map[ey - 1][ex - 1] = 1;
        if (map[ey + 1]?.[ex] === 0) map[ey + 1][ex - 1] = 1;
        exit = { x: ex, y: ey };
      } else {
        paint(1, hallS0, 6, hallS1, 1);
        paint(1, hallS1, 4, Math.min(H - 3, hallS1 + 3), 1);
        const ex = 1;
        const ey = hallS1 + 2;
        map[ey][ex] = 3;
        map[ey][ex + 1] = 1;
        if (map[ey - 1]?.[ex] === 0) map[ey - 1][ex + 1] = 1;
        if (map[ey + 1]?.[ex] === 0) map[ey + 1][ex + 1] = 1;
        exit = { x: ex, y: ey };
      }

      // Reachability
      const sx = Math.floor(spawn.x);
      const sy = Math.floor(spawn.y);
      const q = [[sx, sy]];
      const seen = new Set([`${sx},${sy}`]);
      while (q.length) {
        const [cx, cy] = q.shift();
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          const key = `${nx},${ny}`;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(key)) continue;
          if (!walk.has(map[ny][nx])) continue;
          seen.add(key);
          q.push([nx, ny]);
        }
      }
      if (!seen.has(`${exit.x},${exit.y}`)) continue;
      if (lockers.length < 24) continue;
      if (rooms.length < 26) continue;

      // Lehrer patrol across all halls + crosses + branches + gym
      const patrol = [];
      for (const h of halls) {
        for (let px = 4; px < W - 4; px += 7) {
          const ty = Math.floor(h.mid);
          if (hallish.has(map[ty][px]) || map[ty][px] === 2) {
            patrol.push({ x: px + 0.5, y: h.mid });
          }
        }
      }
      for (const cx of crossXs) {
        const qcx = cx + qw / 2;
        for (let py = hallN1 + 2; py < hallS0; py += 5) {
          const tx = Math.floor(qcx);
          if (walk.has(map[py]?.[tx])) patrol.push({ x: qcx, y: py + 0.5 });
        }
      }
      for (const pc of partialCrosses) {
        const qcx = pc.x + pc.w / 2;
        for (let py = pc.y0 + 2; py < pc.y1; py += 5) {
          const tx = Math.floor(qcx);
          if (walk.has(map[py]?.[tx])) patrol.push({ x: qcx, y: py + 0.5 });
        }
      }
      for (const b of branchHalls) {
        for (let px = b.x0 + 2; px < b.x1 - 1; px += 6) {
          const ty = Math.floor(b.mid);
          if (walk.has(map[ty]?.[px])) patrol.push({ x: px + 0.5, y: b.mid });
        }
      }
      const qcx = qx + qw / 2;
      for (let py = hallS1 + 2; py <= Math.min(gymTop + 2, H - 4); py += 4) {
        const tx = Math.floor(qcx);
        if (walk.has(map[py]?.[tx])) patrol.push({ x: qcx, y: py + 0.5 });
      }
      if (qx2 != null) {
        const qcxB = qx2 + qw / 2;
        for (let py = hallS1 + 2; py <= Math.min(gymTop + 2, H - 4); py += 5) {
          const tx = Math.floor(qcxB);
          if (walk.has(map[py]?.[tx])) patrol.push({ x: qcxB, y: py + 0.5 });
        }
      }
      const gymCx = (gx0 + gx1) / 2;
      if (walk.has(map[Math.min(H - 4, gymTop + 3)]?.[Math.floor(gymCx)])) {
        patrol.push({ x: gymCx, y: gymTop + 3.5 });
        patrol.push({ x: gx0 + 2.5, y: gymTop + 3.5 });
        patrol.push({ x: gx1 - 2.5, y: gymTop + 3.5 });
      }
      if (patrol.length < 14) continue;

      const teacher = spawnWest
        ? { x: W - 10.5, y: halls[0].mid }
        : { x: 10.5, y: halls[0].mid };

      const doorwayProps = [];
      for (const d of doors) {
        const dx = d.x;
        const dy = d.y;
        if (!walk.has(map[dy]?.[dx])) continue;
        let hallDx = d.hallDx | 0;
        let hallDy = d.hallDy | 0;
        // Infer hall facing when missing (legacy / odd punches)
        if (hallDx === 0 && hallDy === 0) {
          if (hallish.has(map[dy + 1]?.[dx])) hallDy = 1;
          else if (hallish.has(map[dy - 1]?.[dx])) hallDy = -1;
          else if (hallish.has(map[dy]?.[dx + 1])) hallDx = 1;
          else if (hallish.has(map[dy]?.[dx - 1])) hallDx = -1;
          else hallDy = 1;
        }
        // Passage axis: hallDx≠0 → walk E–W (frame thin in X)
        const facingX = hallDx !== 0;
        doorwayProps.push([dx + 0.5, dy + 0.5, facingX, hallDx, hallDy]);
      }

      const lightSpots = [];
      for (const h of halls) {
        for (let px = 3; px < W - 3; px += 5) lightSpots.push([px + 0.5, h.mid]);
      }
      for (const cx of crossXs) {
        const ccx = cx + qw / 2;
        for (let py = hallN1 + 3; py < hallS0; py += 5) lightSpots.push([ccx, py + 0.5]);
      }
      for (const pc of partialCrosses) {
        const ccx = pc.x + pc.w / 2;
        for (let py = pc.y0 + 2; py < pc.y1; py += 5) lightSpots.push([ccx, py + 0.5]);
      }
      for (const b of branchHalls) {
        for (let px = b.x0 + 2; px < b.x1; px += 5) lightSpots.push([px + 0.5, b.mid]);
      }
      for (let py = hallS1 + 3; py < gymTop; py += 4) lightSpots.push([qcx, py + 0.5]);
      for (let py = hallM0 + 2; py < hallS1; py += 5) {
        lightSpots.push([wingX0 + hallW / 2, py + 0.5]);
        lightSpots.push([westWingX0 + hallW / 2, py + 0.5]);
      }
      lightSpots.push([gymCx, gymTop + 3.5], [exit.x + 0.5, exit.y + 0.5], [spawn.x, spawn.y]);

      const lookYaw = spawnWest ? -Math.PI / 2 : Math.PI / 2;
      const crosses = [
        ...crossXs.map((cx) => ({ x: cx, w: qw, y0: hallN0, y1: hallS1 })),
        ...partialCrosses,
      ];

      return {
        seed, W, H, map, lockers, exit, spawn, patrol, teacher,
        doorwayProps, lightSpots, lookYaw,
        hallY0, hallY1, qx, qw, gymTop, midY, gymCx,
        halls, crosses, wingX0, wingX1,
        westWingX0, westWingX1, branches: branchHalls.length,
        partials: partialCrosses.length, rooms: rooms.length,
      };
    }

    // Compact fallback (still multi-wing / multi-cross) if procedural retries fail
    const W = 72;
    const H = 58;
    const map = Array.from({ length: H }, () => Array(W).fill(0));
    const paintFb = (x0, y0, x1, y1, t) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (x > 0 && y > 0 && x < W - 1 && y < H - 1) map[y][x] = t;
      }
    };
    const halls = [
      { y0: 8, y1: 10, mid: 9, name: "nord" },
      { y0: 22, y1: 24, mid: 23, name: "haupt" },
      { y0: 36, y1: 38, mid: 37, name: "sued" },
    ];
    for (const h of halls) paintFb(1, h.y0, W - 2, h.y1, 1);
    paintFb(10, 8, 13, 38, 1);
    paintFb(24, 8, 27, 38, 1);
    paintFb(38, 8, 41, 38, 1);
    paintFb(52, 8, 55, 38, 1);
    // Partial branch + west/east wing stubs
    paintFb(16, 8, 19, 24, 1);
    paintFb(6, 8, 8, 38, 1);
    paintFb(60, 8, 63, 38, 1);
    paintFb(24, 38, 27, 46, 1);
    paintFb(12, 46, 40, H - 3, 6);
    for (let x = 3; x < W - 4; x += 5) {
      paintFb(x, 2, x + 3, 7, 4);
      paintFb(x, 11, x + 3, 18, 4);
      paintFb(x, 25, x + 3, 32, 4);
      paintFb(x, 39, x + 3, 44, 4);
    }
    paintFb(2, 25, 5, 29, 5);
    map[40][W - 3] = 3;
    const lockers = [];
    for (const h of halls) {
      for (let x = 4; x < W - 4; x += 4) {
        // Fallback Spinde also require a solid wall behind the hall edge
        if (map[h.y0 - 1]?.[x] !== 0) continue;
        map[h.y0][x] = 2;
        lockers.push({ x, y: h.y0 });
        if (map[h.y1 + 1]?.[x] === 0) {
          map[h.y1][x] = 2;
          lockers.push({ x, y: h.y1 });
        }
      }
    }
    return {
      seed, W, H, map, lockers,
      exit: { x: W - 3, y: 40 },
      spawn: { x: 3.5, y: 23 },
      patrol: halls.flatMap((h) => [
        { x: 8, y: h.mid }, { x: 28, y: h.mid }, { x: 48, y: h.mid },
      ]),
      teacher: { x: 48, y: 9 },
      doorwayProps: [],
      lightSpots: halls.flatMap((h) => [[8, h.mid], [28, h.mid], [48, h.mid]]),
      lookYaw: -Math.PI / 2,
      hallY0: 22, hallY1: 24, qx: 24, qw: 4, gymTop: 46, midY: 23, gymCx: 26,
      halls,
      crosses: [
        { x: 10, w: 4, y0: 8, y1: 38 },
        { x: 24, w: 4, y0: 8, y1: 38 },
        { x: 38, w: 4, y0: 8, y1: 38 },
        { x: 52, w: 4, y0: 8, y1: 38 },
        { x: 16, w: 4, y0: 8, y1: 24 },
      ],
      wingX0: 60, wingX1: 63, westWingX0: 6, westWingX1: 8,
      branches: 0, partials: 1, rooms: 28,
    };
  }

  let level = null;
  let W = 50;
  let H = 36;
  let MAP = null;
  let LOCKERS = [];
  let EXIT = { x: 0, y: 0 };
  let SPAWN = { x: 0, y: 0 };
  let PATROL = [];

  function applyLevel(L) {
    level = L;
    W = L.W;
    H = L.H;
    MAP = L.map;
    LOCKERS = L.lockers;
    EXIT = L.exit;
    SPAWN = L.spawn;
    PATROL = L.patrol;
  }

  applyLevel(generateSchool(newSeed()));


  const canvas = document.getElementById("game");
  const startScreen = document.getElementById("startScreen");
  const playScreen = document.getElementById("playScreen");
  const winScreen = document.getElementById("winScreen");
  const loseScreen = document.getElementById("loseScreen");
  const hintEl = document.getElementById("hint");
  const tensionEl = document.getElementById("tension");
  const muteBtn = document.getElementById("muteBtn");
  const lockerSlats = document.getElementById("lockerSlats");
  const pointerHint = document.getElementById("pointerHint");
  const teacherBubble = document.getElementById("teacherBubble");
  const staminaFill = document.getElementById("staminaFill");
  const staminaBar = document.getElementById("staminaBar");
  const root = document.documentElement;
  let sprintHeld = false;

  // Classic standard spruch (recorded MP3; bubble caption stays in index.html)
  const LEHRER_STANDARD_URL = "audio/lehrer-standard.mp3";

  // Recorded Lehrer Raus lines — play one at a time, volume by player distance
  const LEHRER_VOICE_URLS = [
    "audio/emanuel-raus.mp3",
    "audio/raus_mit_die_viecher.mp3",
    "audio/raus.mp3",
    "audio/ich-muss-raus.mp3",
  ];
  // Wider hear range: full loudness nearby, smooth fade out across the campus
  const LEHRER_VOICE_NEAR = 2.5;   // full volume at/under this distance
  const LEHRER_VOICE_FAR = 28;     // near-mute beyond this (was 15)
  const LEHRER_VOICE_MAX_GAIN = 0.92;
  const LEHRER_SPRUCH_CHANCE = 0.45; // share of barks that use the classic standard MP3

  // Death scream — own bus, high gain; never routed through Lehrer clip gain
  const DEATH_SCREAM_URL = "audio/death-scream.mp3";
  const DEATH_SCREAM_GAIN = 1.45;

  // Footsteps — short loops; rate/gain scale with walk vs sprint
  const FOOTSTEP_URLS = [
    "audio/footstep-0.mp3",
    "audio/footstep-1.mp3",
    "audio/footstep-2.mp3",
    "audio/footstep-3.mp3",
  ];
  const FOOTSTEP_WALK_INTERVAL = 0.48;
  const FOOTSTEP_SPRINT_INTERVAL = 0.30;
  const FOOTSTEP_WALK_GAIN = 0.16;
  const FOOTSTEP_SPRINT_GAIN = 0.30;

  // Looping eerie BGM (separate bus; mute silences without stopping the source)
  const BGM_URL = "audio/bgm-eerie-loop.mp3";
  const BGM_GAIN = 0.11;

  // Timed horror events — lights-out lasts ~3 minutes; hall dims, EXIT/Lehrer still work
  const LIGHTS_OUT_DURATION = 180;
  const LIGHTS_OUT_FIRST_MIN = 55;
  const LIGHTS_OUT_FIRST_MAX = 95;
  const EVENT_COOLDOWN = 28;

  // Classic FPS input — track KeyboardEvent.code only; wipe on blur/unlock/restart
  const pressed = new Set();
  const stick = { x: 0, y: 0, active: false };
  const look = { yaw: level.lookYaw, pitch: -0.1 };
  let muted = false;
  let audioCtx = null;
  let ambienceNode = null;
  let teacherVoice = null;
  let teacherBarkT = 0;
  let lehrerVoiceBuffers = null;
  let lehrerVoiceLoadPromise = null;
  let lehrerStandardBuffer = null;
  let lehrerStandardLoadPromise = null;
  let lehrerClipGain = null;
  let lehrerClipSource = null;
  let lehrerClipPlaying = false;
  let lehrerLastClipIdx = -1;
  let deathScreamBuffer = null;
  let deathScreamLoadPromise = null;
  let deathScreamGain = null;
  let deathScreamSource = null;
  let footstepBuffers = null;
  let footstepLoadPromise = null;
  let footstepGain = null;
  let footstepLastIdx = -1;
  let footstepAccum = 0;
  let bgmBuffer = null;
  let bgmLoadPromise = null;
  let bgmGain = null;
  let bgmSource = null;
  let running = false;
  let lastTs = 0;
  let flickerT = 0;
  let breathT = 0;
  let nearbyLockerRattle = 0;
  let pointerLocked = false;
  let reduceMotion = false;
  let softHintT = 0;
  let endStickFn = null;
  let lightsOutT = 0;
  let lightsOutDuration = LIGHTS_OUT_DURATION;
  let eventClock = 0;
  let nextEventAt = LIGHTS_OUT_FIRST_MIN + Math.random() * (LIGHTS_OUT_FIRST_MAX - LIGHTS_OUT_FIRST_MIN);
  let eventCooldownT = 0;
  let activeEvent = null; // "lightsOut" | "flickerStorm" | "lockerSlam" | null
  let flickerStormT = 0;

  try {
    reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (_) { /* ignore */ }

  const SPRINT_MULT = 1.72;
  const STAMINA_DRAIN = 0.28;   // per second while sprinting
  const STAMINA_REGEN = 0.22;   // per second while resting
  const STAMINA_MIN = 0.08;     // must refill past this to sprint again after empty

  const state = {
    player: {
      x: SPAWN.x,
      y: SPAWN.y,
      r: 0.26,
      speed: 2.7,
      hidden: false,
      locker: null,
      hideStill: 0,
      stamina: 1,
      sprinting: false,
      staminaLocked: false,
    },
    teacher: {
      x: level.teacher.x,
      y: level.teacher.y,
      r: 0.38,
      speed: 2.05,
      chaseSpeed: 3.35,
      mode: "patrol",
      patrolIdx: 0,
      searchT: 0,
      lastSeen: null,
      facing: Math.PI,
      bob: 0,
    },
    prompt: "",
    tension: 0,
    caughtGrace: 0,
    safeStreak: 0,
    spindLoot: 0,
  };

  // —— Quality tiers (auto) ——
  // Weak phones/laptops: fewer PointLights, lower DPR, thinner deco.
  // Mid/high keep the classic look; adaptive path can still drop DPR at runtime.
  const QUALITY_TIERS = {
    high: {
      id: "high",
      dprCap: 1.5,
      toneMapping: "aces",
      texScale: 1,
      aniso: 4,
      camFar: 110,
      fogBase: 0.022,
      moonPools: true,
      exitExtraLights: true,
      hallwayStep: 1,
      classLights: true,
      characterGlow: true,
      teacherEyeLight: true,
      windows: true,
      decoSparse: 1,
      pipes: true,
      deskMod: 7,
      grain: true,
      lightUpdateEvery: 1,
      lockerAnimEvery: 1,
    },
    mid: {
      id: "mid",
      dprCap: 1.25,
      toneMapping: "aces",
      texScale: 1,
      aniso: 2,
      camFar: 85,
      fogBase: 0.024,
      moonPools: false,
      exitExtraLights: true,
      hallwayStep: 2,
      classLights: true,
      characterGlow: false,
      teacherEyeLight: true,
      windows: true,
      decoSparse: 2,
      pipes: true,
      deskMod: 11,
      grain: true,
      lightUpdateEvery: 2,
      lockerAnimEvery: 2,
    },
    low: {
      id: "low",
      dprCap: 1,
      toneMapping: "linear",
      texScale: 0.5,
      aniso: 1,
      camFar: 58,
      fogBase: 0.028,
      moonPools: false,
      exitExtraLights: false,
      hallwayStep: 3,
      classLights: false,
      characterGlow: false,
      teacherEyeLight: false,
      windows: false,
      decoSparse: 3,
      pipes: false,
      deskMod: 15,
      grain: false,
      lightUpdateEvery: 3,
      lockerAnimEvery: 3,
    },
  };

  function probeGpuRenderer() {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) return "";
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      if (!info) return "";
      return String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || "");
    } catch (_) {
      return "";
    }
  }

  function detectQualityTier() {
    let score = 2;
    const mem = typeof navigator.deviceMemory === "number" ? navigator.deviceMemory : null;
    const cores = navigator.hardwareConcurrency || 4;
    const dpr = window.devicePixelRatio || 1;
    let mobile = false;
    try {
      mobile =
        window.matchMedia("(pointer: coarse)").matches ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
    } catch (_) {
      mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
    }
    if (mem != null && mem <= 2) score -= 2;
    else if (mem != null && mem <= 4) score -= 1;
    if (cores <= 2) score -= 2;
    else if (cores <= 4) score -= 1;
    if (mobile) score -= 1;
    if (dpr >= 3) score -= 1;
    const gpu = probeGpuRenderer().toLowerCase();
    if (
      /mali-[45]|adreno [1-5]\d\d|adreno 3|powervr|intel hd|intel\(r\) hd|intel\(r\) uhd graphics 6|swiftshader|llvmpipe|microsoft basic|softpipe|gdi generic/.test(
        gpu
      )
    ) {
      score -= 1;
    }
    if (/nvidia|geforce|radeon rx|apple m[1-4]|adreno 7|mali-g7|mali-g8/.test(gpu)) {
      score += 1;
    }
    if (score <= 0) return "low";
    if (score === 1) return "mid";
    return "high";
  }

  let qualityId = detectQualityTier();
  let quality = QUALITY_TIERS[qualityId];
  let adaptiveFloor = qualityId; // never auto-upgrade past initial detect
  let fpsEma = 60;
  let fpsSampleT = 0;
  let lowFpsStreak = 0;
  let lightUpdateClock = 0;
  let lockerAnimClock = 0;

  function applyQualityDom() {
    const rootEl = document.documentElement;
    rootEl.classList.remove("ns-quality-low", "ns-quality-mid", "ns-quality-high");
    rootEl.classList.add(`ns-quality-${quality.id}`);
  }

  function setPixelRatioForQuality() {
    const cap = quality.dprCap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  function applyToneMapping() {
    if (quality.toneMapping === "linear") {
      renderer.toneMapping = THREE.LinearToneMapping;
    } else {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
  }

  function downgradeQuality(reason) {
    const order = ["high", "mid", "low"];
    const idx = order.indexOf(qualityId);
    if (idx < 0 || idx >= order.length - 1) {
      // Already low — squeeze DPR further
      if (quality.dprCap > 0.75) {
        quality = { ...quality, dprCap: 0.75 };
        setPixelRatioForQuality();
        resize();
      }
      return false;
    }
    qualityId = order[idx + 1];
    quality = { ...QUALITY_TIERS[qualityId] };
    applyToneMapping();
    setPixelRatioForQuality();
    applyQualityDom();
    if (camera) {
      camera.far = quality.camFar;
      camera.updateProjectionMatrix();
    }
    // Runtime light cull for tiers that drop pools / extras
    if (!quality.moonPools) {
      for (const pl of moonPoolLights) {
        pl.visible = false;
        pl.intensity = 0;
      }
    }
    if (!quality.teacherEyeLight && teacherMesh?.userData?.eyeLight) {
      teacherMesh.userData.eyeLight.visible = false;
      teacherMesh.userData.eyeLight.intensity = 0;
    }
    resize();
    try {
      console.info("[Nachtschule] quality →", qualityId, reason || "");
    } catch (_) { /* ignore */ }
    return true;
  }

  // —— Three.js ——
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    // preserveDrawingBuffer costs a full resolve every frame; unused here
    preserveDrawingBuffer: false,
  });
  setPixelRatioForQuality();
  renderer.setClearColor(0x020304, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  applyToneMapping();
  renderer.toneMappingExposure = 1.05;
  applyQualityDom();

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x06090c, quality.fogBase);
  scene.background = new THREE.Color(0x020304);
  const FOG_TENSION = 0.014;

  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.08, quality.camFar);
  camera.rotation.order = "YXZ";

  function texSize(base) {
    const s = Math.max(32, Math.round(base * quality.texScale));
    // Keep power-of-two-ish for mips; clamp to nearest lower pot if needed
    let p = 32;
    while (p * 2 <= s) p *= 2;
    return p;
  }

  function makeCanvasTexture(size, draw) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    draw(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter =
      quality.id === "low"
        ? THREE.LinearMipmapNearestFilter
        : THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.min(
      quality.aniso,
      renderer.capabilities.getMaxAnisotropy?.() || 1
    );
    return tex;
  }

  function noiseRect(ctx, x, y, w, h, a) {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.fillRect(x, y, w, h);
  }

  const texWall = makeCanvasTexture(texSize(256), (ctx, s) => {
    ctx.fillStyle = "#4a5248";
    ctx.fillRect(0, 0, s, s);
    // Peeling institutional paint + plaster undercoat
    for (let i = 0; i < 140; i++) {
      const x = (Math.random() * s) | 0;
      const y = (Math.random() * s) | 0;
      const g = 58 + ((Math.random() * 36) | 0);
      ctx.fillStyle = `rgba(${g - 8},${g},${g - 4},${0.06 + Math.random() * 0.14})`;
      ctx.fillRect(x, y, 3 + ((Math.random() * 18) | 0), 2 + ((Math.random() * 12) | 0));
    }
    // Vertical water / rust streaks
    for (let i = 0; i < 8; i++) {
      const x = ((i * 31 + 17) % s);
      const grd = ctx.createLinearGradient(x, 0, x + 6, s);
      grd.addColorStop(0, "rgba(28,36,30,0)");
      grd.addColorStop(0.35, "rgba(42,55,38,0.22)");
      grd.addColorStop(1, "rgba(22,28,20,0.45)");
      ctx.fillStyle = grd;
      ctx.fillRect(x, s * 0.08, 4 + (i % 3), s * 0.85);
    }
    // Mold blotches
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(${20 + ((Math.random() * 30) | 0)},${40 + ((Math.random() * 40) | 0)},${18 + ((Math.random() * 20) | 0)},${0.12 + Math.random() * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * s, s * (0.55 + Math.random() * 0.4),
        6 + Math.random() * 18, 4 + Math.random() * 12,
        Math.random() * Math.PI, 0, Math.PI * 2
      );
      ctx.fill();
    }
    // Dirty wainscot band
    ctx.fillStyle = "rgba(22,18,14,0.38)";
    ctx.fillRect(0, s * 0.68, s, s * 0.32);
    ctx.fillStyle = "rgba(70,55,38,0.25)";
    ctx.fillRect(0, s * 0.66, s, 4);
    // Scuffs / scratches
    for (let i = 0; i < 25; i++) {
      ctx.strokeStyle = `rgba(10,12,10,${0.08 + Math.random() * 0.15})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const y = s * 0.7 + Math.random() * s * 0.25;
      ctx.moveTo(Math.random() * s, y);
      ctx.lineTo(Math.random() * s, y + (Math.random() - 0.5) * 8);
      ctx.stroke();
    }
  });

  const texWallClass = makeCanvasTexture(texSize(128), (ctx, s) => {
    ctx.fillStyle = "#3e463c";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      const shade = 48 + ((Math.random() * 24) | 0);
      ctx.fillStyle = `rgba(${shade},${shade + 6},${shade - 4},0.12)`;
      ctx.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 8, 5);
    }
    // Chalk dust smear
    ctx.fillStyle = "rgba(210,210,200,0.06)";
    ctx.fillRect(s * 0.1, s * 0.2, s * 0.8, s * 0.35);
    ctx.fillStyle = "rgba(18,20,16,0.3)";
    ctx.fillRect(0, s * 0.7, s, s * 0.3);
  });

  const texWallWC = makeCanvasTexture(texSize(128), (ctx, s) => {
    ctx.fillStyle = "#2a3432";
    ctx.fillRect(0, 0, s, s);
    const tile = s / 6;
    for (let gy = 0; gy < 6; gy++) {
      for (let gx = 0; gx < 6; gx++) {
        const sick = (gx + gy) % 3 === 0;
        const shade = sick ? 36 + ((Math.random() * 10) | 0) : 42 + ((Math.random() * 14) | 0);
        ctx.fillStyle = sick
          ? `rgb(${shade - 4},${shade + 10},${shade})`
          : `rgb(${shade},${shade + 4},${shade + 2})`;
        ctx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      }
    }
    ctx.strokeStyle = "rgba(8,10,10,0.55)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * tile, 0);
      ctx.lineTo(i * tile, s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * tile);
      ctx.lineTo(s, i * tile);
      ctx.stroke();
    }
    // Mold in corners
    ctx.fillStyle = "rgba(30,70,40,0.35)";
    ctx.fillRect(0, s * 0.75, s * 0.35, s * 0.25);
    ctx.fillStyle = "rgba(40,80,50,0.2)";
    ctx.fillRect(s * 0.6, 0, s * 0.4, s * 0.2);
  });

  const texFloor = makeCanvasTexture(texSize(128), (ctx, s) => {
    ctx.fillStyle = "#121816";
    ctx.fillRect(0, 0, s, s);
    const tile = s / 4;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const shade = 18 + ((gx + gy) % 2) * 5 + ((Math.random() * 6) | 0);
        ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 1})`;
        ctx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      }
    }
    for (let i = 0; i < 55; i++) {
      noiseRect(ctx, (Math.random() * s) | 0, (Math.random() * s) | 0, 4, 2, 0.18);
    }
    // Dirty footprints / scuff arcs
    for (let i = 0; i < 12; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.15})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 4 + Math.random() * 8, 0, Math.PI * 1.2);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(4,6,5,0.7)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * tile, 0);
      ctx.lineTo(i * tile, s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * tile);
      ctx.lineTo(s, i * tile);
      ctx.stroke();
    }
  });

  const texFloorClass = makeCanvasTexture(texSize(128), (ctx, s) => {
    ctx.fillStyle = "#1c2218";
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) {
      const shade = 26 + ((y / 8) % 2) * 5;
      ctx.fillStyle = `rgb(${shade + 6},${shade + 8},${shade})`;
      ctx.fillRect(0, y, s, 7);
      ctx.fillStyle = "rgba(6,8,6,0.4)";
      ctx.fillRect(0, y + 6, s, 1);
    }
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.1 + Math.random() * 0.15})`;
      ctx.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 10, 3);
    }
  });

  const texFloorWC = makeCanvasTexture(texSize(64), (ctx, s) => {
    ctx.fillStyle = "#161e1c";
    ctx.fillRect(0, 0, s, s);
    const tile = s / 4;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const shade = 24 + ((gx + gy) % 2) * 7;
        ctx.fillStyle = `rgb(${shade - 2},${shade + 5},${shade + 3})`;
        ctx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      }
    }
    ctx.fillStyle = "rgba(40,90,70,0.18)";
    ctx.fillRect(s * 0.2, s * 0.3, s * 0.5, s * 0.4);
    ctx.strokeStyle = "rgba(50,70,65,0.4)";
    ctx.strokeRect(2, 2, s - 4, s - 4);
  });

  const texFloorGym = makeCanvasTexture(texSize(128), (ctx, s) => {
    ctx.fillStyle = "#221c12";
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 10) {
      const shade = 34 + ((x / 10) % 2) * 6;
      ctx.fillStyle = `rgb(${shade + 10},${shade},${shade - 8})`;
      ctx.fillRect(x, 0, 9, s);
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(x + 8, 0, 1, s);
    }
    ctx.strokeStyle = "rgba(160,40,40,0.35)";
    ctx.lineWidth = 3;
    ctx.strokeRect(s * 0.12, s * 0.12, s * 0.76, s * 0.76);
    ctx.strokeStyle = "rgba(180,160,90,0.2)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  });

  const texCeil = makeCanvasTexture(texSize(128), (ctx, s) => {
    ctx.fillStyle = "#0e1210";
    ctx.fillRect(0, 0, s, s);
    // Acoustic tile grid
    const tile = s / 4;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const shade = 16 + ((gx + gy) % 2) * 3;
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade})`;
        ctx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      }
    }
    // Water stains
    for (let i = 0; i < 6; i++) {
      const cx = Math.random() * s;
      const cy = Math.random() * s;
      const grd = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18 + Math.random() * 22);
      grd.addColorStop(0, "rgba(55,42,28,0.55)");
      grd.addColorStop(0.55, "rgba(40,32,22,0.28)");
      grd.addColorStop(1, "rgba(20,18,14,0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * tile, 0);
      ctx.lineTo(i * tile, s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * tile);
      ctx.lineTo(s, i * tile);
      ctx.stroke();
    }
  });

  const texLocker = makeCanvasTexture(texSize(64), (ctx, s) => {
    const grd = ctx.createLinearGradient(0, 0, s, 0);
    grd.addColorStop(0, "#1e2a34");
    grd.addColorStop(0.4, "#3a4c58");
    grd.addColorStop(0.7, "#2e3e4a");
    grd.addColorStop(1, "#243038");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(3, 3, s * 0.18, s - 6);
    // Rust patches
    ctx.fillStyle = "rgba(90,45,22,0.35)";
    ctx.fillRect(s * 0.55, s * 0.7, s * 0.4, s * 0.25);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(0, s * 0.48, s, 2);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fillRect(10, 10 + i * 5, s - 28, 2);
    }
    // Dent / scratch
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.moveTo(s * 0.2, s * 0.3);
    ctx.lineTo(s * 0.75, s * 0.55);
    ctx.stroke();
  });

  const texBoard = makeCanvasTexture(texSize(64), (ctx, s) => {
    ctx.fillStyle = "#1a2818";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "rgba(200,200,190,0.08)";
    for (let i = 0; i < 30; i++) {
      ctx.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 8, 1);
    }
    // Ghost chalk scribbles
    ctx.strokeStyle = "rgba(210,210,200,0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, 18);
    ctx.lineTo(40, 14);
    ctx.lineTo(28, 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 40);
    ctx.quadraticCurveTo(32, 28, 50, 44);
    ctx.stroke();
    ctx.fillStyle = "rgba(180,40,40,0.35)";
    ctx.font = "10px sans-serif";
    ctx.fillText("RAUS", 18, 55);
  });

  const mats = {
    wall: new THREE.MeshLambertMaterial({ map: texWall, color: 0xffffff }),
    wallClass: new THREE.MeshLambertMaterial({ map: texWallClass, color: 0xffffff }),
    wallWC: new THREE.MeshLambertMaterial({ map: texWallWC, color: 0xffffff }),
    wallTrim: new THREE.MeshLambertMaterial({ color: 0x4a3a28 }),
    wainscot: new THREE.MeshLambertMaterial({ color: 0x2e2820 }),
    floor: new THREE.MeshLambertMaterial({ map: texFloor, color: 0xffffff }),
    floorClass: new THREE.MeshLambertMaterial({ map: texFloorClass, color: 0xffffff }),
    floorWC: new THREE.MeshLambertMaterial({ map: texFloorWC, color: 0xffffff }),
    floorGym: new THREE.MeshLambertMaterial({ map: texFloorGym, color: 0xffffff }),
    ceil: new THREE.MeshLambertMaterial({ map: texCeil, color: 0xffffff }),
    // Plain body — vent texture only on doors so sides don’t read as front faces
    locker: new THREE.MeshLambertMaterial({ color: 0x2a3844 }),
    lockerDoor: new THREE.MeshLambertMaterial({ map: texLocker, color: 0xffffff }),
    lockerHandle: new THREE.MeshLambertMaterial({ color: 0xb8924a, emissive: 0x6a4a20, emissiveIntensity: 0.18 }),
    exitFrame: new THREE.MeshLambertMaterial({ color: 0x1c1c1c, emissive: 0x404040, emissiveIntensity: 0.15 }),
    exitGlow: new THREE.MeshBasicMaterial({ color: 0xc4a35a }),
    // Solid luminous white fill — no see-through wash inside the EXIT doorway
    exitPortal: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    }),
    exitPortalDeep: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    }),
    exitPortalBloom: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    }),
    emergency: new THREE.MeshLambertMaterial({ color: 0x4a1010, emissive: 0xaa1818, emissiveIntensity: 0.85 }),
    door: new THREE.MeshLambertMaterial({ color: 0x3a281c }),
    doorFrame: new THREE.MeshLambertMaterial({ color: 0x1e1812 }),
    board: new THREE.MeshLambertMaterial({ map: texBoard, color: 0xffffff }),
    boardFrame: new THREE.MeshLambertMaterial({ color: 0x4a3a24 }),
    propDark: new THREE.MeshLambertMaterial({ color: 0x141816 }),
    propMetal: new THREE.MeshLambertMaterial({ color: 0x5a5040 }),
    propRust: new THREE.MeshLambertMaterial({ color: 0x5a3020 }),
    propCloth: new THREE.MeshLambertMaterial({ color: 0x2a2430 }),
    propPlastic: new THREE.MeshLambertMaterial({ color: 0x3a4840 }),
    chalk: new THREE.MeshLambertMaterial({ color: 0xd8d4c8 }),
    windowNight: new THREE.MeshLambertMaterial({
      color: 0x0c1520,
      emissive: 0x4a6a90,
      emissiveIntensity: 0.55,
    }),
    moonGlow: new THREE.MeshBasicMaterial({ color: 0x7a9ab8 }),
    pipe: new THREE.MeshLambertMaterial({ color: 0x3a3834 }),
    cable: new THREE.MeshLambertMaterial({ color: 0x1a1814 }),
    bulbDead: new THREE.MeshLambertMaterial({ color: 0x2a2820 }),
    bulbLit: new THREE.MeshLambertMaterial({ color: 0xffe8b0, emissive: 0xffd080, emissiveIntensity: 0.7 }),
    ground: new THREE.MeshLambertMaterial({ color: 0x060808 }),
    stain: new THREE.MeshLambertMaterial({ color: 0x1a100c, transparent: true, opacity: 0.55 }),
  };

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);

  const lockerMeshes = new Map();
  const exitPulseMeshes = [];
  const exitPortalMats = [];
  const hallwayLights = [];
  const deadFixtures = [];
  const emergencyLights = [];
  const moonPoolLights = [];
  /** QA log of wall-mounted deco (boards/clocks/extinguishers/signs/deco-Spinde). */
  const wallDecorLog = [];
  const remoteMeshes = new Map();
  const remoteRoot = new THREE.Group();
  scene.add(remoteRoot);
  let teacherMesh = null;
  let teacherMat = null;
  let teacherBubbleVisibleUntil = 0;
  const teacherBubbleWorld = new THREE.Vector3();
  let flashlight = null;
  let ambientLight = null;
  let mpSession = null; // { seed, seat, host } while co-op round is active
  let skinDemoActive = false; // ?skins=1 lineup for QA / demos (solo only)
  let mpToastT = 0;
  const MODE_FROM_NET = ["patrol", "search", "chase"];
  let hemiLight = null;
  let exitLight = null;
  let exitSignTex = null;
  let worldBuilt = false;
  let blackoutT = 0;

  const boxGeoCache = new Map();
  function boxGeo(w, h, d) {
    const key = `${w}_${h}_${d}`;
    let g = boxGeoCache.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      g.userData.shared = true;
      boxGeoCache.set(key, g);
    }
    return g;
  }

  function tileCenter(tx, ty) {
    return { x: tx + 0.5, z: ty + 0.5 };
  }

  function walkable(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
    const t = MAP[ty][tx];
    return t === 1 || t === 2 || t === 3 || t === 4 || t === 5 || t === 6;
  }

  function floorMatFor(tile) {
    if (tile === 4) return mats.floorClass;
    if (tile === 5) return mats.floorWC;
    if (tile === 6) return mats.floorGym;
    return mats.floor;
  }

  function solidAt(x, y) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    return MAP[ty][tx] === 0;
  }

  function tryMove(ent, dx, dy, dt, speed) {
    if (dx === 0 && dy === 0) return;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const step = (speed != null ? speed : ent.speed) * dt;
    const nx = ent.x + dx * step;
    const ny = ent.y + dy * step;
    const r = ent.r;
    if (!solidAt(nx - r, ent.y - r) && !solidAt(nx + r, ent.y - r) &&
        !solidAt(nx - r, ent.y + r) && !solidAt(nx + r, ent.y + r)) {
      ent.x = nx;
    }
    if (!solidAt(ent.x - r, ny - r) && !solidAt(ent.x + r, ny - r) &&
        !solidAt(ent.x - r, ny + r) && !solidAt(ent.x + r, ny + r)) {
      ent.y = ny;
    }
  }

  function los(ax, ay, bx, by) {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(dist * 8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      if (solidAt(x, y)) return false;
    }
    return true;
  }

  function teacherCanSeePoint(px, py, hidden) {
    const t = state.teacher;
    if (hidden) return false;
    const dist = Math.hypot(px - t.x, py - t.y);
    if (dist > 9.5) return false;
    const angleTo = Math.atan2(py - t.y, px - t.x);
    let diff = angleTo - t.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const fov = t.mode === "chase" ? 2.5 : 1.65;
    if (Math.abs(diff) > fov / 2 && dist > 2.0) return false;
    return los(t.x, t.y, px, py);
  }

  function teacherCanSeePlayer() {
    return teacherCanSeePoint(state.player.x, state.player.y, state.player.hidden);
  }

  /** Host Lehrer can spot any connected pupil (local + remotes). */
  function teacherAcquireTarget() {
    const p = state.player;
    if (teacherCanSeePlayer()) return { x: p.x, y: p.y };
    const MP = window.NachtschuleMP;
    if (!MP || !mpSession || !MP.isHost()) return null;
    let best = null;
    let bestD = 1e9;
    for (const R of MP.remotePlayers()) {
      if (!teacherCanSeePoint(R.x, R.y, R.hidden)) continue;
      const d = Math.hypot(R.x - state.teacher.x, R.y - state.teacher.y);
      if (d < bestD) {
        bestD = d;
        best = { x: R.x, y: R.y };
      }
    }
    return best;
  }

  function mpActive() {
    const MP = window.NachtschuleMP;
    return !!(MP && MP.isPlaying() && mpSession);
  }

  function mpToast(msg) {
    const el = document.getElementById("mpToast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    mpToastT = performance.now() + 2800;
  }

  function clearRemoteMeshes() {
    for (const [, g] of remoteMeshes) {
      remoteRoot.remove(g);
      g.traverse((o) => {
        // Never dispose shared boxGeo cache entries (world + skins reuse them)
        if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    }
    remoteMeshes.clear();
  }

  /** Mix session seed + seat so every client builds the same outfit for that pupil. */
  function skinSeedForSeat(seat) {
    const base = mpSession ? mpSession.seed >>> 0 : 0xa11ce;
    const s = (seat | 0) + 1;
    return (Math.imul(base ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s, 0xc2b2ae35)) >>> 0;
  }

  function pickWardrobe(rand) {
    const skinTones = [0xc8a882, 0xb8926a, 0x8d623f, 0x5c3a24, 0xe0c4a0, 0x9a6b48];
    const hairColors = [0x1a1210, 0x3a2214, 0x6a3a18, 0x8a6a40, 0xc4a060, 0x2a2a32, 0xd8d0c4];
    const tops = [
      { kind: "hoodie", colors: [0x2a4a6a, 0x4a2a3a, 0x2a5a3a, 0x5a3a1a, 0x3a3a4a, 0x6a1a1a] },
      { kind: "tee", colors: [0xc4c4c8, 0x2a2a28, 0x8a2a2a, 0x2a4a8a, 0x3a6a4a, 0xc4a040] },
      { kind: "jacket", colors: [0x1a1a1c, 0x2a3a28, 0x3a2a1a, 0x1a2a4a, 0x4a1a1a] },
      { kind: "sweater", colors: [0x4a3a4a, 0x3a4a5a, 0x5a3a2a, 0x2a4a3a, 0x5a2a3a] },
      { kind: "vest", colors: [0x2a2a2c, 0x3a4a2a, 0x4a2a2a, 0x2a3a5a] },
    ];
    const bottoms = [
      { kind: "jeans", colors: [0x2a3a5a, 0x1a2a3a, 0x3a4a6a, 0x2a2a3a] },
      { kind: "joggers", colors: [0x2a2a28, 0x3a3a3c, 0x1a2a2a, 0x3a2a2a] },
      { kind: "cargo", colors: [0x4a4a30, 0x3a3a28, 0x2a2a20, 0x4a3a28] },
      { kind: "skirt", colors: [0x2a2a32, 0x3a1a1a, 0x1a2a3a, 0x3a2a1a] },
    ];
    const shoes = [0x1a1a1a, 0xe8e8e8, 0x8a1a1a, 0x2a4a8a, 0xc4a040, 0x3a3a3a];
    const accessories = ["none", "none", "beanie", "cap", "backpack", "backpack", "headphones", "scarf"];
    const hairStyles = ["short", "messy", "bun", "long", "undercut", "spiky"];

    const top = tops[(rand() * tops.length) | 0];
    const bottom = bottoms[(rand() * bottoms.length) | 0];
    return {
      skin: skinTones[(rand() * skinTones.length) | 0],
      hair: hairColors[(rand() * hairColors.length) | 0],
      hairStyle: hairStyles[(rand() * hairStyles.length) | 0],
      topKind: top.kind,
      topColor: top.colors[(rand() * top.colors.length) | 0],
      bottomKind: bottom.kind,
      bottomColor: bottom.colors[(rand() * bottom.colors.length) | 0],
      shoeColor: shoes[(rand() * shoes.length) | 0],
      accessory: accessories[(rand() * accessories.length) | 0],
      accent: [0xc4a35a, 0x6a8aaa, 0xaa6a6a, 0x6aaa7a, 0x8a6aaa][(rand() * 5) | 0],
    };
  }

  function matLambert(color) {
    return new THREE.MeshLambertMaterial({ color });
  }

  /**
   * Readable low-poly Schüler with randomized clothes.
   * Seeded by seat (+ session seed) so remotes match across peers.
   */
  function makeCharacterSkin(seed, name) {
    const rand = mulberry32(seed >>> 0);
    const w = pickWardrobe(rand);
    const g = new THREE.Group();
    const parts = [];

    const add = (mesh) => {
      parts.push(mesh);
      g.add(mesh);
      return mesh;
    };
    const box = (mat, ww, hh, dd, x, y, z) => {
      const m = new THREE.Mesh(boxGeo(ww, hh, dd), mat);
      m.position.set(x, y, z);
      return add(m);
    };
    const cyl = (mat, rTop, rBot, hh, x, y, z, radSeg = 8) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, hh, radSeg), mat);
      m.position.set(x, y, z);
      return add(m);
    };
    const sph = (mat, r, x, y, z, wSeg = 10, hSeg = 8) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, wSeg, hSeg), mat);
      m.position.set(x, y, z);
      return add(m);
    };

    const skinMat = matLambert(w.skin);
    const hairMat = matLambert(w.hair);
    const topMat = matLambert(w.topColor);
    const botMat = matLambert(w.bottomColor);
    const shoeMat = matLambert(w.shoeColor);
    const accentMat = matLambert(w.accent);
    const darkMat = matLambert(0x1a1816);

    // Legs / bottoms
    if (w.bottomKind === "skirt") {
      box(botMat, 0.42, 0.38, 0.38, 0, 0.78, 0);
      cyl(skinMat, 0.07, 0.08, 0.55, -0.1, 0.38, 0, 6);
      cyl(skinMat, 0.07, 0.08, 0.55, 0.1, 0.38, 0, 6);
    } else {
      const legH = w.bottomKind === "joggers" ? 0.72 : 0.78;
      const legR = w.bottomKind === "cargo" ? 0.1 : 0.085;
      cyl(botMat, legR, legR + 0.01, legH, -0.12, 0.42, 0, 7);
      cyl(botMat, legR, legR + 0.01, legH, 0.12, 0.42, 0, 7);
      if (w.bottomKind === "cargo") {
        box(darkMat, 0.1, 0.12, 0.06, -0.2, 0.55, -0.08);
        box(darkMat, 0.1, 0.12, 0.06, 0.2, 0.55, -0.08);
      }
    }
    // Shoes (toe toward local −Z)
    box(shoeMat, 0.16, 0.1, 0.28, -0.12, 0.05, -0.04);
    box(shoeMat, 0.16, 0.1, 0.28, 0.12, 0.05, -0.04);

    // Hips / waist
    box(botMat, 0.4, 0.22, 0.24, 0, 0.88, 0);

    // Torso by top kind
    // Mesh faces local −Z (Three.js camera forward) so rotation.y = look yaw is correct in MP
    if (w.topKind === "hoodie") {
      box(topMat, 0.46, 0.52, 0.3, 0, 1.22, 0);
      // hood flap
      box(topMat, 0.36, 0.14, 0.22, 0, 1.52, 0.02);
      box(darkMat, 0.18, 0.28, 0.04, 0, 1.2, -0.16);
    } else if (w.topKind === "jacket") {
      box(topMat, 0.48, 0.5, 0.3, 0, 1.22, 0);
      box(matLambert(w.skin), 0.2, 0.28, 0.06, 0, 1.18, -0.14);
      box(accentMat, 0.06, 0.4, 0.04, -0.14, 1.22, -0.16);
      box(accentMat, 0.06, 0.4, 0.04, 0.14, 1.22, -0.16);
    } else if (w.topKind === "vest") {
      box(matLambert(0xd8d0c0), 0.4, 0.42, 0.24, 0, 1.2, 0); // shirt under
      box(topMat, 0.44, 0.46, 0.28, 0, 1.22, 0.02);
      box(matLambert(0xd8d0c0), 0.16, 0.3, 0.08, 0, 1.18, -0.14);
    } else if (w.topKind === "sweater") {
      box(topMat, 0.44, 0.5, 0.28, 0, 1.22, 0);
      box(accentMat, 0.44, 0.06, 0.29, 0, 1.42, 0);
    } else {
      // tee
      box(topMat, 0.4, 0.42, 0.24, 0, 1.2, 0);
      box(topMat, 0.52, 0.12, 0.2, 0, 1.38, 0);
    }

    // Arms
    const sleeveMat = w.topKind === "tee" ? skinMat : topMat;
    const armLen = w.topKind === "tee" ? 0.48 : 0.52;
    cyl(sleeveMat, 0.07, 0.075, armLen, -0.3, 1.12, 0, 6);
    cyl(sleeveMat, 0.07, 0.075, armLen, 0.3, 1.12, 0, 6);
    sph(skinMat, 0.07, -0.3, 0.84, 0, 8, 6);
    sph(skinMat, 0.07, 0.3, 0.84, 0, 8, 6);

    // Neck + head
    cyl(skinMat, 0.07, 0.08, 0.12, 0, 1.52, 0, 6);
    const head = sph(skinMat, 0.2, 0, 1.72, 0, 12, 10);

    // Hair
    if (w.hairStyle === "short") {
      sph(hairMat, 0.21, 0, 1.78, 0.02, 10, 8);
      box(hairMat, 0.38, 0.1, 0.36, 0, 1.86, 0.02);
    } else if (w.hairStyle === "messy") {
      sph(hairMat, 0.22, 0, 1.8, 0.02, 10, 8);
      box(hairMat, 0.16, 0.12, 0.14, -0.12, 1.92, -0.02);
      box(hairMat, 0.14, 0.14, 0.12, 0.1, 1.94, 0.04);
      box(hairMat, 0.12, 0.1, 0.12, 0.02, 1.96, -0.06);
    } else if (w.hairStyle === "bun") {
      sph(hairMat, 0.2, 0, 1.76, 0.02, 10, 8);
      sph(hairMat, 0.1, 0, 1.96, 0.08, 8, 6);
    } else if (w.hairStyle === "long") {
      sph(hairMat, 0.21, 0, 1.78, 0.02, 10, 8);
      box(hairMat, 0.36, 0.42, 0.12, 0, 1.55, 0.16);
    } else if (w.hairStyle === "undercut") {
      box(hairMat, 0.36, 0.12, 0.34, 0, 1.88, 0);
      box(hairMat, 0.32, 0.08, 0.2, 0, 1.82, 0.1);
    } else {
      // spiky
      sph(hairMat, 0.18, 0, 1.76, 0, 8, 6);
      box(hairMat, 0.08, 0.16, 0.08, -0.1, 1.92, -0.02);
      box(hairMat, 0.08, 0.18, 0.08, 0, 1.96, 0);
      box(hairMat, 0.08, 0.14, 0.08, 0.1, 1.9, -0.02);
    }

    // Face (simple eyes — readable at hallway distance; toward local −Z)
    box(darkMat, 0.05, 0.04, 0.03, -0.07, 1.74, -0.17);
    box(darkMat, 0.05, 0.04, 0.03, 0.07, 1.74, -0.17);

    // Accessories
    if (w.accessory === "beanie") {
      box(accentMat, 0.4, 0.16, 0.4, 0, 1.9, 0);
      box(accentMat, 0.42, 0.08, 0.42, 0, 1.82, 0);
    } else if (w.accessory === "cap") {
      box(accentMat, 0.38, 0.1, 0.38, 0, 1.9, 0);
      box(accentMat, 0.28, 0.04, 0.22, 0, 1.86, -0.22);
    } else if (w.accessory === "backpack") {
      box(accentMat, 0.36, 0.42, 0.18, 0, 1.22, 0.22);
      box(darkMat, 0.08, 0.3, 0.04, -0.16, 1.35, 0.1);
      box(darkMat, 0.08, 0.3, 0.04, 0.16, 1.35, 0.1);
    } else if (w.accessory === "headphones") {
      box(darkMat, 0.42, 0.06, 0.06, 0, 1.82, 0);
      box(darkMat, 0.1, 0.14, 0.1, -0.22, 1.72, 0);
      box(darkMat, 0.1, 0.14, 0.1, 0.22, 1.72, 0);
    } else if (w.accessory === "scarf") {
      box(accentMat, 0.32, 0.1, 0.28, 0, 1.5, -0.02);
      box(accentMat, 0.1, 0.28, 0.08, 0.12, 1.36, -0.12);
    }

    // Soft fill so fog does not erase silhouettes (skipped on low/mid — PointLights dominate GPU)
    let glow = null;
    if (quality.characterGlow) {
      glow = new THREE.PointLight(w.topColor, 2.8, 3.8, 2);
      glow.position.set(0, 1.35, -0.1);
      g.add(glow);
    }

    g.userData = {
      name: name || "Schüler",
      seatSeed: seed >>> 0,
      wardrobe: w,
      head,
      parts,
      glow,
    };
    return g;
  }

  function makeRemoteAvatar(seat, name) {
    return makeCharacterSkin(skinSeedForSeat(seat), name);
  }

  function placeSkinDemoLineup(sessionSeed) {
    clearRemoteMeshes();
    skinDemoActive = true;
    const yaw = level.lookYaw;
    // Match wishToWorld / camera forward: (-sin, -cos), right (cos, -sin)
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    // Temporarily bind session seed so seat outfits match the MP formula
    const prev = mpSession;
    mpSession = { seed: sessionSeed >>> 0, seat: 0, host: true };
    for (let i = 0; i < 5; i++) {
      const seat = i + 1;
      const g = makeRemoteAvatar(seat, "Schüler " + seat);
      const side = (i - 2) * 1.05;
      g.position.set(
        SPAWN.x + fx * 2.6 + rx * side,
        0,
        SPAWN.y + fz * 2.6 + rz * side
      );
      // Face the camera (mesh faces local −Z / look yaw; turn 180° toward player)
      g.rotation.y = yaw + Math.PI;
      if (g.userData.glow) {
        g.userData.glow.intensity = 6.5;
        g.userData.glow.distance = 5.5;
      }
      // Extra fill so demo outfits read in hallway fog
      if (quality.characterGlow) {
        const fill = new THREE.PointLight(0xffe8c8, 5, 4.5, 2);
        fill.position.set(0, 1.5, -0.45);
        g.add(fill);
      }
      remoteMeshes.set(1000 + seat, g);
      remoteRoot.add(g);
    }
    mpSession = prev;
    // Hide Lehrer for the outfit lineup (sticker unchanged — just not in the way)
    if (teacherMesh) teacherMesh.visible = false;
    state.teacher.x = SPAWN.x - fx * 40;
    state.teacher.y = SPAWN.y - fz * 40;
    state.teacher.mode = "patrol";
    state.caughtGrace = 999;
    look.pitch = -0.05;
  }

  function syncRemoteAvatars() {
    const MP = window.NachtschuleMP;
    if (!MP || !mpActive()) {
      if (!skinDemoActive && remoteMeshes.size) clearRemoteMeshes();
      return;
    }
    if (skinDemoActive) {
      clearRemoteMeshes();
      skinDemoActive = false;
    }
    const live = new Set();
    for (const [idStr, R] of Object.entries(MP.remotes)) {
      const id = +idStr;
      if (!R.on || !R.seen || R.hidden) {
        const existing = remoteMeshes.get(id);
        if (existing) existing.visible = false;
        continue;
      }
      live.add(id);
      let g = remoteMeshes.get(id);
      if (!g) {
        g = makeRemoteAvatar(id, R.name);
        remoteMeshes.set(id, g);
        remoteRoot.add(g);
      }
      g.visible = true;
      g.position.set(R.x, 0, R.y);
      g.rotation.y = R.yaw;
      g.userData.name = R.name;
    }
    for (const [id, g] of remoteMeshes) {
      if (!live.has(id)) g.visible = false;
    }
  }

  function spawnOffsetForSeat(seat) {
    // Spread pupils along the hall so they don't stack on SPAWN
    const along = (level.lookYaw < 0 ? 1 : -1);
    const side = (seat % 2 === 0 ? 1 : -1) * 0.55;
    const dist = 0.9 * seat;
    let x = SPAWN.x + along * dist;
    let y = SPAWN.y + side;
    if (solidAt(x, y)) {
      x = SPAWN.x;
      y = SPAWN.y;
    }
    return { x, y };
  }

  function nearestLocker(px, py) {
    let best = null;
    // Slightly larger grab radius so deeper/wider Spinde stay easy to enter
    let bestD = 1.35;
    for (const L of LOCKERS) {
      const cx = L.x + 0.5;
      const cy = L.y + 0.5;
      const d = Math.hypot(px - cx, py - cy);
      if (d < bestD) {
        bestD = d;
        best = L;
      }
    }
    return best;
  }

  /** Soft proximity (hints / interact fallback). */
  function nearExit(px, py) {
    return Math.hypot(px - (EXIT.x + 0.5), py - (EXIT.y + 0.5)) < 1.35;
  }

  /**
   * Player AABB vs EXIT portal volume (tile 3 inset).
   * Walking into the glowing doorway wins — no E required.
   */
  function inExitVolume(px, py, r = 0.26) {
    const ex0 = EXIT.x + 0.12;
    const ey0 = EXIT.y + 0.12;
    const ex1 = EXIT.x + 0.88;
    const ey1 = EXIT.y + 0.88;
    const px0 = px - r;
    const py0 = py - r;
    const px1 = px + r;
    const py1 = py + r;
    return px0 < ex1 && px1 > ex0 && py0 < ey1 && py1 > ey0;
  }

  /** Prefer outward (perimeter / solid) face for the open EXIT doorway. */
  function exitDoorFacing(tx, ty) {
    const opts = [
      { dx: 1, dy: 0, rotY: -Math.PI / 2, edge: tx >= W - 3 },
      { dx: -1, dy: 0, rotY: Math.PI / 2, edge: tx <= 2 },
      { dx: 0, dy: 1, rotY: Math.PI, edge: ty >= H - 4 },
      { dx: 0, dy: -1, rotY: 0, edge: ty <= 2 },
    ];
    let best = opts[0];
    let bestScore = -1e9;
    for (const o of opts) {
      let score = 0;
      const nx = tx + o.dx;
      const ny = ty + o.dy;
      const solid = MAP[ny]?.[nx] === 0 || nx < 0 || ny < 0 || nx >= W || ny >= H;
      if (solid) score += 8;
      if (o.edge) score += 6;
      const bx = tx - o.dx;
      const by = ty - o.dy;
      const approach = MAP[by]?.[bx];
      if (approach === 1 || approach === 2 || approach === 3) score += 4;
      if (score > bestScore) {
        bestScore = score;
        best = o;
      }
    }
    return best;
  }

  function makeExitSignTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#030303";
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = "#f2f2f2";
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 484, 132);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 110px \"Barlow Condensed\", \"Arial Narrow\", sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EXIT", 256, 86);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(
      quality.aniso,
      renderer.capabilities.getMaxAnisotropy?.() || 1
    );
    tex.needsUpdate = true;
    return tex;
  }

  /** Open doorway: frame only (no solid door), EXIT sign above, white portal glow inside. */
  function addExitDoorway(parent, tx, ty) {
    const cx = tx + 0.5;
    const cz = ty + 0.5;
    const face = exitDoorFacing(tx, ty);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = face.rotY;

    // Local -Z = into outer wall / outside; player approaches from +Z
    addBox(g, mats.exitFrame, 0.14, 2.45, 0.32, -0.58, 1.225, -0.38);
    addBox(g, mats.exitFrame, 0.14, 2.45, 0.32, 0.58, 1.225, -0.38);
    addBox(g, mats.exitFrame, 1.3, 0.16, 0.34, 0, 2.5, -0.38);
    addBox(g, mats.propMetal, 1.18, 0.05, 0.38, 0, 0.03, -0.28);
    // Inner reveal so the opening reads as a real door recess
    addBox(g, mats.doorFrame, 0.08, 2.35, 0.5, -0.5, 1.2, -0.55);
    addBox(g, mats.doorFrame, 0.08, 2.35, 0.5, 0.5, 1.2, -0.55);
    addBox(g, mats.doorFrame, 1.08, 0.1, 0.5, 0, 2.42, -0.55);

    // Opaque white slab fills the opening; deep volume + additive bloom = leuchtend weiß
    addBox(g, mats.exitPortal, 1.02, 2.32, 0.14, 0, 1.18, -0.48);
    addBox(g, mats.exitPortalDeep, 0.98, 2.28, 0.95, 0, 1.18, -0.95);
    const bloom = addBox(g, mats.exitPortalBloom, 1.12, 2.42, 0.35, 0, 1.18, -0.35);
    exitPulseMeshes.push(bloom);
    exitPortalMats.push(mats.exitPortalBloom);

    if (exitSignTex) {
      exitSignTex.dispose();
      exitSignTex = null;
    }
    exitSignTex = makeExitSignTexture();
    const signMat = new THREE.MeshBasicMaterial({
      map: exitSignTex,
      transparent: true,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    // Hang the EXIT plate on the approach side of the lintel (in front of white portal)
    addBox(g, mats.propDark, 1.05, 0.46, 0.08, 0, 2.72, 0.08);
    const sign = new THREE.Mesh(boxGeo(0.96, 0.38, 0.05), signMat);
    sign.position.set(0, 2.72, 0.14);
    g.add(sign);
    // Keep one strong EXIT light always; extra spill/core only on mid/high
    if (quality.exitExtraLights) {
      const signLit = new THREE.PointLight(0xffffff, 14, 4, 2);
      signLit.position.set(0, 2.72, 0.35);
      g.add(signLit);
    }

    exitLight = new THREE.PointLight(0xffffff, quality.exitExtraLights ? 90 : 110, 14, 1.6);
    exitLight.position.set(0, 1.35, -0.35);
    g.add(exitLight);
    if (quality.exitExtraLights) {
      const spill = new THREE.PointLight(0xffffff, 42, 9, 1.8);
      spill.position.set(0, 1.15, 0.45);
      g.add(spill);
      const core = new THREE.PointLight(0xffffff, 55, 5.5, 1.4);
      core.position.set(0, 1.2, -0.7);
      g.add(core);
    }

    parent.add(g);
    return g;
  }

  function addBox(parent, mat, w, h, d, x, y, z) {
    const mesh = new THREE.Mesh(boxGeo(w, h, d), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function buildTeacher() {
    const g = new THREE.Group();

    // Pure 2D sticker billboard — no blocky body/legs mesh
    const loader = new THREE.TextureLoader();
    const tex = loader.load("lehrer-sticker.webp");
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(
      quality.aniso,
      renderer.capabilities.getMaxAnisotropy?.() || 1
    );
    // Binary cutout alpha (exterior only). alphaTest discards fringe; do not
    // key on luminance — dark clothing in the sticker must stay opaque.
    teacherMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
    // Texture is a wide cutout (~1.52:1); keep person-scale height, widen plane to match
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.27, 2.15), teacherMat);
    plane.position.set(0, 1.22, 0);
    g.add(plane);

    let eyeLight = null;
    if (quality.teacherEyeLight) {
      eyeLight = new THREE.PointLight(0xff2208, 12, 6.5, 2);
      eyeLight.position.set(0, 1.45, 0.35);
      g.add(eyeLight);
    }

    const bubbleAnchor = new THREE.Object3D();
    bubbleAnchor.position.set(0, 2.45, 0);
    g.add(bubbleAnchor);

    g.userData = {
      eyeLight,
      plane,
      bubbleAnchor,
      billboard: true,
    };
    return g;
  }

  /** Orient Spind so doors face the open corridor and body sits against the wall. */
  function lockerFacing(tx, ty) {
    const isSolid = (x, y) => MAP[y]?.[x] === 0;
    const isOpen = (x, y) => {
      const t = MAP[y]?.[x];
      return t === 1 || t === 2 || t === 3 || t === 4 || t === 5 || t === 6;
    };
    // rot 0: doors +Z (south); PI: -Z; ±PI/2: ±X
    const opts = [
      { rot: 0, bx: 0, by: -1, fx: 0, fy: 1 },
      { rot: Math.PI, bx: 0, by: 1, fx: 0, fy: -1 },
      { rot: Math.PI / 2, bx: -1, by: 0, fx: 1, fy: 0 },
      { rot: -Math.PI / 2, bx: 1, by: 0, fx: -1, fy: 0 },
    ];
    let best = opts[0];
    let bestScore = -1e9;
    for (const o of opts) {
      let score = 0;
      // Wall behind is mandatory for a valid Spind pose
      if (isSolid(tx + o.bx, ty + o.by)) score += 10;
      else score -= 20;
      if (isOpen(tx + o.fx, ty + o.fy)) score += 3;
      if (isSolid(tx + o.fx, ty + o.fy)) score -= 5;
      if (score > bestScore) {
        bestScore = score;
        best = o;
      }
    }
    return best;
  }

  function buildLocker(tx, ty) {
    const g = new THREE.Group();
    const c = tileCenter(tx, ty);
    const face = lockerFacing(tx, ty);
    // Sit flush on the wall face; doors stay on the corridor side
    g.position.set(c.x + face.bx * LOCKER_WALL_NUDGE, 0, c.z + face.by * LOCKER_WALL_NUDGE);
    g.rotation.y = face.rot;
    // Body + doors share floor contact (bottom slightly into floor plane)
    const bodyY = LOCKER_H * 0.5 - 0.02;
    const bodyZ = -0.05;
    const doorZ = bodyZ + LOCKER_D * 0.5 + 0.03;
    const handleZ = doorZ + 0.05;
    const doorW = LOCKER_W / 3 - 0.04;
    const doorH = LOCKER_H - 0.16;
    const col = LOCKER_W / 3;
    addBox(g, mats.locker, LOCKER_W, LOCKER_H, LOCKER_D, 0, bodyY, bodyZ);
    const door = addBox(g, mats.lockerDoor, doorW, doorH, 0.05, -col, bodyY - 0.02, doorZ);
    addBox(g, mats.lockerDoor, doorW, doorH, 0.05, 0, bodyY - 0.02, doorZ);
    addBox(g, mats.lockerDoor, doorW, doorH, 0.05, col, bodyY - 0.02, doorZ);
    addBox(g, mats.lockerHandle, 0.03, 0.12, 0.05, -col + 0.1, bodyY, handleZ);
    addBox(g, mats.lockerHandle, 0.03, 0.12, 0.05, 0.1, bodyY, handleZ);
    addBox(g, mats.lockerHandle, 0.03, 0.12, 0.05, col + 0.1, bodyY, handleZ);
    for (let cIdx = -1; cIdx <= 1; cIdx++) {
      for (let i = 0; i < 3; i++) {
        addBox(g, mats.wallTrim, 0.24, 0.025, 0.03, cIdx * col, LOCKER_H - 0.35 - i * 0.08, doorZ + 0.02);
      }
    }
    addBox(g, mats.propMetal, 0.18, 0.09, 0.02, 0, LOCKER_H - 0.22, doorZ + 0.03);
    g.userData = {
      door,
      baseX: g.position.x,
      baseZ: g.position.z,
      tx,
      ty,
      face,
      size: { w: LOCKER_W, h: LOCKER_H, d: LOCKER_D },
    };
    return g;
  }

  /**
   * Classroom / gym doorway: jambs fill the wall thickness so the unit is
   * coplanar with the opening (not a thin wafer floating mid-tile).
   * Local +Z faces the corridor (hallDx/hallDy); leaf sits flush on that face.
   */
  function addDoorway(parent, x, z, facingX, hallDx = 0, hallDy = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    let hx = hallDx | 0;
    let hz = hallDy | 0;
    if (hx === 0 && hz === 0) {
      hx = facingX ? 1 : 0;
      hz = facingX ? 0 : 1;
    }
    // Local +Z = corridor approach (same convention as EXIT doorway)
    if (hx === 1) g.rotation.y = -Math.PI / 2;
    else if (hx === -1) g.rotation.y = Math.PI / 2;
    else if (hz === -1) g.rotation.y = Math.PI;
    else g.rotation.y = 0;

    // Wall tiles are ~1.04 deep; jambs span that depth so they meet adjacent walls
    const jambD = 1.02;
    const jambW = 0.1;
    const inner = 0.5 - jambW; // clear opening half-width (~0.4)
    const leafW = inner * 2 - 0.04; // slight reveal gap inside jambs
    const leafZ = jambD * 0.5 - 0.03; // coplanar with corridor face of the wall mass
    addBox(g, mats.doorFrame, jambW, 2.52, jambD, -0.5 + jambW * 0.5, 1.26, 0);
    addBox(g, mats.doorFrame, jambW, 2.52, jambD, 0.5 - jambW * 0.5, 1.26, 0);
    addBox(g, mats.doorFrame, 1.02, 0.14, jambD, 0, 2.52, 0);
    // Threshold ties the opening to the floor plane
    addBox(g, mats.propMetal, leafW + 0.1, 0.04, jambD * 0.92, 0, 0.03, 0.02);
    // Closed leaf + handle flush on the corridor face
    addBox(g, mats.door, leafW, 2.22, 0.05, 0, 1.14, leafZ);
    addBox(g, mats.lockerHandle, 0.04, 0.14, 0.04, leafW * 0.32, 1.05, leafZ + 0.045);
    addBox(g, mats.propMetal, 0.1, 0.1, 0.02, leafW * 0.34, 1.95, leafZ + 0.035);
    parent.add(g);
  }

  function addNoticeBoard(parent, x, y, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    addBox(g, mats.boardFrame, 0.95, 0.62, 0.04, 0, 0, 0);
    addBox(g, mats.board, 0.85, 0.52, 0.03, 0, 0, 0.02);
    addBox(g, mats.emergency, 0.14, 0.18, 0.01, -0.28, 0.08, 0.04);
    addBox(g, mats.propMetal, 0.16, 0.12, 0.01, 0.18, -0.08, 0.04);
    addBox(g, mats.chalk, 0.08, 0.1, 0.01, 0.02, 0.12, 0.04);
    parent.add(g);
  }

  /** Wall face flush to a walkable tile. Prefer cardinal walls; null if free-standing. */
  function wallMount(tx, ty, inset = 0.47) {
    const cx = tx + 0.5;
    const cz = ty + 0.5;
    // Face into the room: local +Z is the front of wall props
    if (MAP[ty]?.[tx - 1] === 0) return { x: cx - inset, z: cz, rotY: Math.PI / 2 };
    if (MAP[ty]?.[tx + 1] === 0) return { x: cx + inset, z: cz, rotY: -Math.PI / 2 };
    if (MAP[ty - 1]?.[tx] === 0) return { x: cx, z: cz - inset, rotY: 0 };
    if (MAP[ty + 1]?.[tx] === 0) return { x: cx, z: cz + inset, rotY: Math.PI };
    return null;
  }

  /** Prefer a specific wall side when dressing a room edge. */
  function wallMountSide(tx, ty, side, inset = 0.47) {
    const cx = tx + 0.5;
    const cz = ty + 0.5;
    if (side === "W" && MAP[ty]?.[tx - 1] === 0) return { x: cx - inset, z: cz, rotY: Math.PI / 2 };
    if (side === "E" && MAP[ty]?.[tx + 1] === 0) return { x: cx + inset, z: cz, rotY: -Math.PI / 2 };
    if (side === "N" && MAP[ty - 1]?.[tx] === 0) return { x: cx, z: cz - inset, rotY: 0 };
    if (side === "S" && MAP[ty + 1]?.[tx] === 0) return { x: cx, z: cz + inset, rotY: Math.PI };
    return null;
  }

  /** Place wall deco only when a solid wall backs the tile; skip freestanding mid-hall spots. */
  function placeFlushWallDecor(kind, tx, ty, side, inset, placeFn) {
    if (MAP[ty]?.[tx] === 0 || MAP[ty]?.[tx] == null) return false;
    const m = wallMountSide(tx, ty, side, inset);
    if (!m) return false;
    placeFn(m);
    wallDecorLog.push({ kind, tx, ty, side, x: m.x, z: m.z, rotY: m.rotY });
    return true;
  }

  function addTrashCan(parent, x, z) {
    // Sit on floor plane (y≈0.01)
    addBox(parent, mats.propDark, 0.3, 0.48, 0.3, x, 0.25, z);
    addBox(parent, mats.propRust, 0.32, 0.04, 0.32, x, 0.5, z);
    addBox(parent, mats.propDark, 0.12, 0.08, 0.12, x + 0.05, 0.54, z + 0.02);
  }

  function addFireExt(parent, x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 1.15, z);
    g.rotation.y = rotY;
    addBox(g, mats.emergency, 0.16, 0.5, 0.16, 0, 0, 0.02);
    addBox(g, mats.propMetal, 0.07, 0.1, 0.07, 0, 0.3, 0.07);
    addBox(g, mats.propMetal, 0.22, 0.04, 0.04, 0, 0.18, -0.08);
    // Bracket flush to wall (local -Z)
    addBox(g, mats.propDark, 0.2, 0.55, 0.03, 0, 0, -0.08);
    parent.add(g);
  }

  function addRadiator(parent, x, z, rotY) {
    const g = new THREE.Group();
    // Body h=0.55 → center at 0.28 so feet kiss the floor plane
    g.position.set(x, 0.28, z);
    g.rotation.y = rotY;
    addBox(g, mats.propRust, 0.85, 0.55, 0.12, 0, 0, 0.02);
    for (let i = -3; i <= 3; i++) {
      addBox(g, mats.propMetal, 0.06, 0.48, 0.1, i * 0.11, 0, 0.04);
    }
    // Floor valves / feed pipes grounded
    addBox(g, mats.pipe, 0.08, 0.14, 0.08, -0.4, -0.27, 0.02);
    addBox(g, mats.pipe, 0.08, 0.14, 0.08, 0.4, -0.27, 0.02);
    addBox(g, mats.pipe, 0.08, 0.08, 0.16, -0.4, -0.2, -0.06);
    parent.add(g);
  }

  function addBlackboard(parent, x, y, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    // Thin board flush to wall (local -Z back)
    addBox(g, mats.boardFrame, 1.6, 0.95, 0.05, 0, 0, 0);
    addBox(g, mats.board, 1.48, 0.82, 0.04, 0, 0.02, 0.025);
    addBox(g, mats.chalk, 0.5, 0.04, 0.06, 0, -0.48, 0.05);
    addBox(g, mats.propDark, 0.06, 0.08, 0.04, 0.35, -0.48, 0.07);
    parent.add(g);
  }

  function addDesk(parent, x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    // Legs from floor (bottom ≈ 0.02) up to desk top
    addBox(g, mats.propDark, 0.05, 0.7, 0.05, -0.28, 0.37, -0.16);
    addBox(g, mats.propDark, 0.05, 0.7, 0.05, 0.28, 0.37, -0.16);
    addBox(g, mats.propDark, 0.05, 0.7, 0.05, -0.28, 0.37, 0.16);
    addBox(g, mats.propDark, 0.05, 0.7, 0.05, 0.28, 0.37, 0.16);
    addBox(g, mats.door, 0.7, 0.05, 0.45, 0, 0.74, 0);
    // Chair — seat + legs on floor
    addBox(g, mats.propDark, 0.04, 0.42, 0.04, -0.12, 0.23, -0.52);
    addBox(g, mats.propDark, 0.04, 0.42, 0.04, 0.12, 0.23, -0.52);
    addBox(g, mats.propDark, 0.04, 0.42, 0.04, -0.12, 0.23, -0.68);
    addBox(g, mats.propDark, 0.04, 0.42, 0.04, 0.12, 0.23, -0.68);
    addBox(g, mats.propCloth, 0.32, 0.05, 0.32, 0, 0.46, -0.6);
    addBox(g, mats.propCloth, 0.32, 0.28, 0.04, 0, 0.62, -0.74);
    parent.add(g);
  }

  function addToilet(parent, x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    // Bowl on floor; stall partition against wall (-Z)
    addBox(g, mats.propPlastic, 0.38, 0.4, 0.48, 0, 0.22, 0.04);
    addBox(g, mats.propPlastic, 0.36, 0.35, 0.12, 0, 0.57, -0.12);
    addBox(g, mats.propMetal, 0.08, 0.08, 0.08, 0.12, 0.74, -0.12);
    addBox(g, mats.propDark, 0.42, 1.7, 0.04, 0, 0.87, -0.42);
    parent.add(g);
  }

  function addSink(parent, x, z, rotY) {
    const g = new THREE.Group();
    // Basin height; pedestal pipe reaches floor
    g.position.set(x, 0.88, z);
    g.rotation.y = rotY;
    addBox(g, mats.propPlastic, 0.5, 0.12, 0.35, 0, 0, 0.04);
    addBox(g, mats.propMetal, 0.06, 0.18, 0.06, 0, 0.12, -0.04);
    addBox(g, mats.pipe, 0.06, 0.86, 0.06, 0, -0.45, 0.02);
    addBox(g, mats.propDark, 0.48, 0.08, 0.04, 0, 0.02, -0.16);
    parent.add(g);
  }

  function addGymBench(parent, x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    addBox(g, mats.propDark, 0.08, 0.38, 0.28, -0.55, 0.21, 0);
    addBox(g, mats.propDark, 0.08, 0.38, 0.28, 0.55, 0.21, 0);
    addBox(g, mats.door, 1.4, 0.08, 0.32, 0, 0.42, 0);
    parent.add(g);
  }

  function addGymMat(parent, x, z) {
    addBox(parent, mats.propCloth, 1.2, 0.06, 0.7, x, 0.04, z);
  }

  function addHoop(parent, x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    // Pole from floor; backboard toward court (+Z)
    addBox(g, mats.propMetal, 0.12, 2.7, 0.12, 0, 1.37, 0);
    addBox(g, mats.propPlastic, 0.9, 0.65, 0.05, 0, 2.55, 0.18);
    addBox(g, mats.emergency, 0.45, 0.05, 0.45, 0, 2.35, 0.4);
    parent.add(g);
  }

  function addClock(parent, x, y, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    addBox(g, mats.propDark, 0.32, 0.32, 0.05, 0, 0, 0);
    addBox(g, mats.chalk, 0.26, 0.26, 0.03, 0, 0, 0.025);
    addBox(g, mats.propDark, 0.02, 0.1, 0.02, 0, 0.04, 0.045);
    addBox(g, mats.propDark, 0.08, 0.02, 0.02, 0.03, 0, 0.045);
    parent.add(g);
  }

  function addWetFloor(parent, x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    addBox(g, mats.propDark, 0.4, 0.04, 0.25, 0, 0.03, 0);
    addBox(g, mats.exitGlow, 0.35, 0.55, 0.08, 0, 0.34, 0);
    addBox(g, mats.stain, 0.9, 0.01, 0.6, 0.1, 0.02, 0.15);
    parent.add(g);
  }

  function addShoePile(parent, x, z) {
    addBox(parent, mats.propDark, 0.22, 0.08, 0.1, x, 0.05, z);
    addBox(parent, mats.propCloth, 0.2, 0.07, 0.09, x + 0.12, 0.05, z + 0.08);
    addBox(parent, mats.propRust, 0.16, 0.06, 0.08, x - 0.08, 0.045, z + 0.1);
  }

  function addCableHang(parent, x, z) {
    // Hang from ceiling plane
    addBox(parent, mats.cable, 0.04, 0.9, 0.04, x, WALL_H - 0.5, z);
    addBox(parent, mats.bulbDead, 0.1, 0.14, 0.1, x, WALL_H - 1.0, z);
  }

  function addCeilingStain(parent, x, z, w) {
    // Paper-thin, flush under ceiling so it never reads as mid-air debris
    const ww = w || 1.2;
    addBox(parent, mats.stain, ww, 0.01, ww * 0.7, x, WALL_H - 0.015, z);
  }

  function addFluorescentFixture(parent, x, z, lit) {
    const g = new THREE.Group();
    // Housing flush under ceiling
    g.position.set(x, WALL_H - 0.05, z);
    addBox(g, mats.propMetal, 1.15, 0.06, 0.28, 0, 0, 0);
    addBox(g, lit ? mats.bulbLit : mats.bulbDead, 1.0, 0.04, 0.16, 0, -0.04, 0);
    if (!lit) {
      addBox(g, mats.cable, 0.03, 0.28, 0.03, 0.4, -0.16, 0);
      deadFixtures.push(g);
    }
    parent.add(g);
    return g;
  }

  function addEmergencyExitSign(parent, x, y, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    addBox(g, mats.propDark, 0.45, 0.22, 0.04, 0, 0, 0);
    addBox(g, mats.emergency, 0.38, 0.14, 0.03, 0, 0, 0.025);
    const pl = new THREE.PointLight(0xaa2218, 6, 4.5, 2);
    pl.position.set(0, 0, 0.2);
    g.add(pl);
    emergencyLights.push(pl);
    parent.add(g);
  }

  function addRoomCladding(parent, x, z, tile) {
    // Low wainscot from floor — no mid-air floating panels
    let mat = mats.wallClass;
    if (tile === 5) mat = mats.wallWC;
    else if (tile === 6) mat = mats.wallTrim;
    const h = Math.min(1.15, WALL_H * 0.38);
    const ty = Math.floor(z);
    const tx = Math.floor(x);
    if (MAP[ty]?.[tx - 1] === 0) {
      addBox(parent, mat, 0.04, h, 0.92, x - 0.48, h / 2, z);
    }
    if (MAP[ty]?.[tx + 1] === 0) {
      addBox(parent, mat, 0.04, h, 0.92, x + 0.48, h / 2, z);
    }
    if (MAP[ty - 1]?.[tx] === 0) {
      addBox(parent, mat, 0.92, h, 0.04, x, h / 2, z - 0.48);
    }
    if (MAP[ty + 1]?.[tx] === 0) {
      addBox(parent, mat, 0.92, h, 0.04, x, h / 2, z + 0.48);
    }
  }

  /** Merge consecutive wall tiles into long solid blocks (fewer gaps / floaters). */
  function buildMergedWalls(parent) {
    const used = Array.from({ length: H }, () => Array(W).fill(false));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (MAP[y][x] !== 0 || used[y][x]) continue;
        let x1 = x;
        while (x1 + 1 < W && MAP[y][x1 + 1] === 0 && !used[y][x1 + 1]) x1++;
        let y1 = y;
        let canGrow = true;
        while (canGrow && y1 + 1 < H) {
          for (let xx = x; xx <= x1; xx++) {
            if (MAP[y1 + 1][xx] !== 0 || used[y1 + 1][xx]) {
              canGrow = false;
              break;
            }
          }
          if (canGrow) y1++;
        }
        for (let yy = y; yy <= y1; yy++) {
          for (let xx = x; xx <= x1; xx++) used[yy][xx] = true;
        }
        const bw = (x1 - x + 1);
        const bd = (y1 - y + 1);
        const cx = x + bw / 2;
        const cz = y + bd / 2;
        // Solid wall mass from ground through ceiling — no floating slabs
        addBox(parent, mats.wall, bw + 0.04, WALL_H, bd + 0.04, cx, WALL_H / 2, cz);
      }
    }
  }

  /** Merge floors/ceilings by material for fewer meshes (mobile-friendly). */
  function buildMergedFloors(parent) {
    const used = Array.from({ length: H }, () => Array(W).fill(false));
    const planeCache = new Map();
    const planeGeo = (bw, bd) => {
      const key = `${bw}x${bd}`;
      let g = planeCache.get(key);
      if (!g) {
        g = new THREE.PlaneGeometry(bw, bd);
        planeCache.set(key, g);
      }
      return g;
    };

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const tile = MAP[y][x];
        if (tile === 0 || used[y][x]) continue;
        const baseMat = floorMatFor(tile);
        let x1 = x;
        while (
          x1 + 1 < W &&
          MAP[y][x1 + 1] !== 0 &&
          floorMatFor(MAP[y][x1 + 1]) === baseMat &&
          !used[y][x1 + 1]
        ) {
          x1++;
        }
        let y1 = y;
        let canGrow = true;
        while (canGrow && y1 + 1 < H) {
          for (let xx = x; xx <= x1; xx++) {
            if (
              MAP[y1 + 1][xx] === 0 ||
              floorMatFor(MAP[y1 + 1][xx]) !== baseMat ||
              used[y1 + 1][xx]
            ) {
              canGrow = false;
              break;
            }
          }
          if (canGrow) y1++;
        }
        for (let yy = y; yy <= y1; yy++) {
          for (let xx = x; xx <= x1; xx++) used[yy][xx] = true;
        }
        const bw = x1 - x + 1;
        const bd = y1 - y + 1;
        const cx = x + bw / 2;
        const cz = y + bd / 2;
        let floorMat = baseMat;
        if (baseMat.map) {
          floorMat = baseMat.clone();
          floorMat.map = baseMat.map.clone();
          floorMat.map.repeat.set(bw, bd);
          floorMat.map.needsUpdate = true;
        }
        const floor = new THREE.Mesh(planeGeo(bw, bd), floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(cx, 0.01, cz);
        parent.add(floor);

        let ceilMat = mats.ceil;
        if (mats.ceil.map) {
          ceilMat = mats.ceil.clone();
          ceilMat.map = mats.ceil.map.clone();
          ceilMat.map.repeat.set(bw, bd);
          ceilMat.map.needsUpdate = true;
        }
        const ceil = new THREE.Mesh(planeGeo(bw, bd), ceilMat);
        ceil.rotation.x = Math.PI / 2;
        ceil.position.set(cx, WALL_H - 0.01, cz);
        parent.add(ceil);
      }
    }
  }

  function buildWorld() {
    while (worldRoot.children.length) {
      const ch = worldRoot.children[0];
      worldRoot.remove(ch);
    }
    lockerMeshes.clear();
    exitPulseMeshes.length = 0;
    exitPortalMats.length = 0;
    hallwayLights.length = 0;
    deadFixtures.length = 0;
    wallDecorLog.length = 0;
    emergencyLights.length = 0;
    moonPoolLights.length = 0;
    exitLight = null;
    hemiLight = null;
    if (exitSignTex) {
      exitSignTex.dispose();
      exitSignTex = null;
    }
    blackoutT = 0;

    // Exterior ground slab so floors never float over void
    addBox(worldRoot, mats.ground, W + 8, 0.5, H + 8, W / 2, -0.25, H / 2);

    buildMergedWalls(worldRoot);
    buildMergedFloors(worldRoot);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const tile = MAP[y][x];
        const cx = x + 0.5;
        const cz = y + 0.5;

        if (tile === 0) {
          if (quality.windows) {
            const nearWalk =
              walkable(x + 1, y) || walkable(x - 1, y) || walkable(x, y + 1) || walkable(x, y - 1);
            const onRim = x === 0 || y === 0 || x === W - 1 || y === H - 1;
            // Sparse windows on mid; denser on high
            const winEvery = quality.decoSparse > 1 ? 5 : 3;
            if (nearWalk && ((x + y) % winEvery === 0)) {
              let wx = cx;
              let wz = cz;
              let inwardX = 0;
              let inwardZ = 0;
              if (x === 0 || (!onRim && walkable(x + 1, y) && !walkable(x - 1, y))) {
                wx = cx + 0.48;
                inwardX = 1;
              } else if (x === W - 1 || (!onRim && walkable(x - 1, y) && !walkable(x + 1, y))) {
                wx = cx - 0.48;
                inwardX = -1;
              }
              if (y === 0 || (!onRim && walkable(x, y + 1) && !walkable(x, y - 1))) {
                wz = cz + 0.48;
                inwardZ = 1;
              } else if (y === H - 1 || (!onRim && walkable(x, y - 1) && !walkable(x, y + 1))) {
                wz = cz - 0.48;
                inwardZ = -1;
              }
              const tall = (x + y) % 6 === 0;
              const wh = tall ? 1.05 : 0.72;
              const wy = tall ? 1.85 : 1.95;
              if (Math.abs(inwardX) && !Math.abs(inwardZ)) {
                addBox(worldRoot, mats.windowNight, 0.05, wh, 0.62, wx, wy, cz);
                addBox(worldRoot, mats.moonGlow, 0.02, wh * 0.72, 0.42, wx + inwardX * 0.03, wy, cz);
                addBox(worldRoot, mats.propMetal, 0.06, wh + 0.12, 0.7, wx - inwardX * 0.02, wy, cz);
                // Cross muntin — skip on mid to cut draw calls
                if (quality.decoSparse <= 1) {
                  addBox(worldRoot, mats.propDark, 0.03, wh, 0.03, wx + inwardX * 0.01, wy, cz);
                  addBox(worldRoot, mats.propDark, 0.03, 0.03, 0.62, wx + inwardX * 0.01, wy, cz);
                }
                if (quality.moonPools && (x + y) % 5 === 0) {
                  const pool = new THREE.PointLight(0x6a88aa, 4.5, 5.5, 2);
                  pool.position.set(wx + inwardX * 0.8, 1.4, cz);
                  worldRoot.add(pool);
                  moonPoolLights.push(pool);
                }
              } else if (Math.abs(inwardZ)) {
                addBox(worldRoot, mats.windowNight, 0.62, wh, 0.05, cx, wy, wz);
                addBox(worldRoot, mats.moonGlow, 0.42, wh * 0.72, 0.02, cx, wy, wz + inwardZ * 0.03);
                addBox(worldRoot, mats.propMetal, 0.7, wh + 0.12, 0.06, cx, wy, wz - inwardZ * 0.02);
                if (quality.decoSparse <= 1) {
                  addBox(worldRoot, mats.propDark, 0.03, wh, 0.03, cx, wy, wz + inwardZ * 0.01);
                  addBox(worldRoot, mats.propDark, 0.62, 0.03, 0.03, cx, wy, wz + inwardZ * 0.01);
                }
                if (quality.moonPools && (x + y) % 5 === 0) {
                  const pool = new THREE.PointLight(0x6a88aa, 4.5, 5.5, 2);
                  pool.position.set(cx, 1.4, wz + inwardZ * 0.8);
                  worldRoot.add(pool);
                  moonPoolLights.push(pool);
                }
              }
            }
          }
          continue;
        }

        if (tile === 4 || tile === 5 || tile === 6) {
          if (quality.decoSparse <= 2 && (x + y * 2) % (4 * quality.decoSparse) === 0) {
            addRoomCladding(worldRoot, cx, cz, tile);
          }
        }

        if (tile === 2) {
          const L = buildLocker(x, y);
          worldRoot.add(L);
          lockerMeshes.set(`${x},${y}`, L);
          if (quality.decoSparse <= 2 && (x + y) % 5 === 0) addShoePile(worldRoot, cx + 0.35, cz + 0.2);
        }

        if (tile === 3) {
          // Open doorway + white portal + EXIT sign (win by walking in)
          addExitDoorway(worldRoot, x, y);
        }

        // Classrooms — desks on floor; boards/radiators/clocks flush to walls only
        if (tile === 4) {
          const openFloor =
            MAP[y]?.[x - 1] !== 0 &&
            MAP[y]?.[x + 1] !== 0 &&
            MAP[y - 1]?.[x] !== 0 &&
            MAP[y + 1]?.[x] !== 0;
          if (openFloor && (x + y * 3) % quality.deskMod === 0) {
            // Face toward nearest E–W hall centerline
            let nearest = level.halls?.[0] || { mid: level.midY };
            let best = Math.abs(y - nearest.mid);
            for (const h of level.halls || []) {
              const d = Math.abs(y - h.mid);
              if (d < best) {
                best = d;
                nearest = h;
              }
            }
            addDesk(worldRoot, cx, cz, y < nearest.mid ? Math.PI : 0);
          }
          if ((x * 5 + y) % (11 * quality.decoSparse) === 0) {
            const m =
              wallMountSide(x, y, "N", 0.48) ||
              wallMountSide(x, y, "S", 0.48) ||
              wallMount(x, y, 0.48);
            if (m) addBlackboard(worldRoot, m.x, 1.65, m.z, m.rotY);
          }
          if ((x + y) % (9 * quality.decoSparse) === 0) {
            const m =
              wallMountSide(x, y, "W", 0.46) ||
              wallMountSide(x, y, "E", 0.46) ||
              wallMount(x, y, 0.46);
            if (m) addRadiator(worldRoot, m.x, m.z, m.rotY);
          }
          if (quality.decoSparse <= 2 && (x + y * 2) % 13 === 0) {
            const m = wallMount(x, y, 0.48);
            if (m) addClock(worldRoot, m.x, 2.45, m.z, m.rotY);
          }
        }

        // WC — stalls/sinks against walls; cones & stains on floor/ceiling
        if (tile === 5) {
          if ((x + y) % (3 * quality.decoSparse) === 0) {
            const m = wallMount(x, y, 0.4);
            if (m) addToilet(worldRoot, m.x, m.z, m.rotY);
          }
          if ((x * 2 + y) % (4 * quality.decoSparse) === 0) {
            const m = wallMount(x, y, 0.45);
            if (m) addSink(worldRoot, m.x, m.z, m.rotY);
          }
          if (quality.decoSparse <= 2 && (x + y) % 5 === 0) addWetFloor(worldRoot, cx + 0.15, cz + 0.1);
          if (quality.decoSparse <= 1 && (x + y) % 4 === 0) addCeilingStain(worldRoot, cx, cz, 0.9);
        }

        // Gym — benches/mats on floor; hoops only on wall tiles
        if (tile === 6) {
          const openFloor =
            MAP[y]?.[x - 1] !== 0 &&
            MAP[y]?.[x + 1] !== 0 &&
            MAP[y - 1]?.[x] !== 0 &&
            MAP[y + 1]?.[x] !== 0;
          if (openFloor && (x + y * 2) % (8 * quality.decoSparse) === 0) {
            addGymBench(worldRoot, cx, cz, x % 2 === 0 ? 0 : Math.PI / 2);
          }
          if (openFloor && quality.decoSparse <= 2 && (x * 3 + y) % 9 === 0) addGymMat(worldRoot, cx, cz);
          if ((x + y) % (17 * quality.decoSparse) === 0) {
            const m = wallMount(x, y, 0.42);
            if (m) addHoop(worldRoot, m.x, m.z, m.rotY);
          }
          if (quality.decoSparse <= 1 && (x + y) % 6 === 0) addCeilingStain(worldRoot, cx, cz, 1.6);
        }

        // Hall debris / stains — grounded on floor
        if (quality.decoSparse <= 2 && tile === 1 && (x + y * 5) % 19 === 0) {
          addBox(worldRoot, mats.stain, 0.7, 0.01, 0.4, cx, 0.02, cz);
        }
        if (quality.decoSparse <= 1 && tile === 1 && (x * 3 + y) % 23 === 0) {
          addBox(worldRoot, mats.propDark, 0.25, 0.08, 0.18, cx, 0.05, cz);
        }
      }
    }

    // Doorframes from generated door punches — hall facing keeps leaf/frame flush
    for (const prop of level.doorwayProps) {
      const [dx, dz, facingX, hallDx, hallDy] = prop;
      if (!solidAt(dx, dz)) addDoorway(worldRoot, dx, dz, facingX, hallDx, hallDy);
    }

    // Sparse props along every E–W Flur — wall mounts ONLY flush to solid walls
    const midY = level.midY;
    const hallList = level.halls?.length
      ? level.halls
      : [{ y0: level.hallY0, y1: level.hallY1, mid: midY }];
    const boardXs = [W * 0.18, W * 0.35, W * 0.52, W * 0.7, W * 0.82];
    for (const h of hallList) {
      const hallNorth = h.y0;
      const hallSouth = h.y1;
      for (let bi = 0; bi < boardXs.length; bi++) {
        const bx = boardXs[bi];
        const onNorth = bi % 2 === 0;
        const tx = Math.floor(bx);
        const ty = onNorth ? hallNorth : hallSouth;
        const side = onNorth ? "N" : "S";
        placeFlushWallDecor("notice-board", tx, ty, side, 0.48, (m) => {
          addNoticeBoard(worldRoot, m.x, 1.7, m.z, m.rotY);
        });
      }
      // Fire extinguishers + clocks per hall — skip openings / mid-hall crossings
      const fx = Math.floor(W * (0.25 + (h.mid % 7) * 0.03));
      placeFlushWallDecor("fire-ext", fx, hallNorth, "N", 0.46, (m) => {
        addFireExt(worldRoot, m.x, m.z, m.rotY);
      });
      placeFlushWallDecor("fire-ext", Math.floor(W * 0.6), hallSouth, "S", 0.46, (m) => {
        addFireExt(worldRoot, m.x, m.z, m.rotY);
      });
      placeFlushWallDecor("clock", Math.floor(W * 0.3), hallNorth, "N", 0.48, (m) => {
        addClock(worldRoot, m.x, 2.55, m.z, m.rotY);
      });
      placeFlushWallDecor("clock", Math.floor(W * 0.65), hallSouth, "S", 0.48, (m) => {
        addClock(worldRoot, m.x, 2.55, m.z, m.rotY);
      });
      // Radiators along corridor walls
      const radStep = 8 * quality.decoSparse;
      for (let x = 7; x < W - 7; x += radStep) {
        placeFlushWallDecor("radiator", x, hallNorth, "N", 0.46, (m) => {
          addRadiator(worldRoot, m.x, m.z, m.rotY);
        });
        placeFlushWallDecor("radiator", x + 2, hallSouth, "S", 0.46, (m) => {
          addRadiator(worldRoot, m.x, m.z, m.rotY);
        });
      }
      // Decorative wall Spinde — same wall-only rule as interactive Spinde
      const decoStep = 10 * quality.decoSparse;
      for (let x = 8; x < W - 8; x += decoStep) {
        const decoSides = [
          [hallNorth, "N"],
          [hallSouth, "S"],
        ];
        for (const [walkRow, side] of decoSides) {
          // Don't stack deco bodies on interactive Spind / EXIT tiles
          const t = MAP[walkRow]?.[x];
          if (t === 2 || t === 3) continue;
          placeFlushWallDecor("deco-spind", x, walkRow, side, LOCKER_WALL_NUDGE, (m) => {
            const g = new THREE.Group();
            g.position.set(m.x, 0, m.z);
            g.rotation.y = m.rotY;
            const bodyY = LOCKER_H * 0.5 - 0.02;
            const bodyZ = -0.05;
            const doorZ = bodyZ + LOCKER_D * 0.5 + 0.03;
            const handleZ = doorZ + 0.05;
            const doorW = LOCKER_W / 3 - 0.04;
            const doorH = LOCKER_H - 0.16;
            const col = LOCKER_W / 3;
            addBox(g, mats.locker, LOCKER_W, LOCKER_H, LOCKER_D, 0, bodyY, bodyZ);
            addBox(g, mats.lockerDoor, doorW, doorH, 0.05, -col, bodyY - 0.02, doorZ);
            addBox(g, mats.lockerDoor, doorW, doorH, 0.05, 0, bodyY - 0.02, doorZ);
            addBox(g, mats.lockerDoor, doorW, doorH, 0.05, col, bodyY - 0.02, doorZ);
            addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, -col + 0.1, bodyY, handleZ);
            addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, 0.1, bodyY, handleZ);
            addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, col + 0.1, bodyY, handleZ);
            worldRoot.add(g);
            if (quality.decoSparse <= 1 && x % 20 === 8) addShoePile(worldRoot, m.x + 0.35, walkRow + 0.55);
          });
        }
      }
      // Overhead pipes per hall
      if (quality.pipes) {
        const pipeStep = 5 * quality.decoSparse;
        for (let x = 5; x < W - 5; x += pipeStep) {
          if (solidAt(x + 0.5, h.mid)) continue;
          addBox(worldRoot, mats.pipe, 3.6, 0.08, 0.08, x + 0.5, WALL_H - 0.08, h.mid - 0.35);
          if (quality.decoSparse <= 1) {
            addBox(worldRoot, mats.pipe, 3.6, 0.06, 0.06, x + 0.8, WALL_H - 0.16, h.mid + 0.4);
          }
          if (x % 10 === 5) addCableHang(worldRoot, x + 1.2, h.mid + 0.15);
          if (quality.decoSparse <= 1 && x % 15 === 5) addCeilingStain(worldRoot, x + 0.5, h.mid, 1.4);
        }
      }
      if (!solidAt(W * 0.4, h.mid + 0.9)) addTrashCan(worldRoot, W * 0.4, h.mid + 0.95);
      if (!solidAt(W * 0.33, h.mid + 0.4)) addWetFloor(worldRoot, W * 0.33, h.mid + 0.4);
    }
    // Cross-corridor notices on Quergänge — west wall only when solid
    for (const c of level.crosses || [{ x: level.qx, w: level.qw, y0: level.hallY0, y1: level.gymTop }]) {
      const qz = (c.y0 + c.y1) / 2;
      const qtx = Math.floor(c.x + 0.5);
      const qty = Math.floor(qz);
      placeFlushWallDecor("notice-board", qtx, qty, "W", 0.48, (m) => {
        addNoticeBoard(worldRoot, m.x, 1.7, m.z, m.rotY);
      });
      if (quality.pipes) {
        for (let z = c.y0 + 2; z < c.y1; z += 4 * quality.decoSparse) {
          if (solidAt(c.x + c.w / 2, z)) continue;
          addBox(worldRoot, mats.pipe, 0.08, 0.08, 2.8, c.x + c.w / 2, WALL_H - 0.1, z);
          if (quality.decoSparse <= 1 && z % 8 < 4) addCableHang(worldRoot, c.x + 0.5, z);
        }
      }
    }
    if (!solidAt(SPAWN.x, SPAWN.y - 1.2)) addTrashCan(worldRoot, SPAWN.x - 0.8, SPAWN.y - 1.1);
    if (!solidAt(level.qx + 1, level.gymTop - 1)) addTrashCan(worldRoot, level.qx + 1.2, level.gymTop - 1.2);
    {
      const fx1 = Math.min(W - 4, Math.floor(SPAWN.x + 4));
      placeFlushWallDecor("fire-ext", fx1, level.hallY0, "N", 0.46, (m) => {
        addFireExt(worldRoot, m.x, m.z, m.rotY);
      });
    }
    if (!solidAt(level.qx + 1, (level.hallY1 + level.gymTop) / 2)) {
      addWetFloor(worldRoot, level.qx + 1, (level.hallY1 + level.gymTop) / 2);
    }
    {
      const ex = Math.floor(SPAWN.x + (level.lookYaw < 0 ? 2 : -2));
      const ey = Math.floor(midY);
      placeFlushWallDecor("exit-sign", ex, ey, "N", 0.48, (m) => {
        addEmergencyExitSign(worldRoot, m.x, 2.5, m.z, m.rotY);
      }) ||
        placeFlushWallDecor("exit-sign", ex, ey, "S", 0.48, (m) => {
          addEmergencyExitSign(worldRoot, m.x, 2.5, m.z, m.rotY);
        }) ||
        placeFlushWallDecor("exit-sign", ex, ey, "W", 0.48, (m) => {
          addEmergencyExitSign(worldRoot, m.x, 2.5, m.z, m.rotY);
        }) ||
        placeFlushWallDecor("exit-sign", ex, ey, "E", 0.48, (m) => {
          addEmergencyExitSign(worldRoot, m.x, 2.5, m.z, m.rotY);
        });
    }
    {
      const gx = Math.floor(level.qx + level.qw / 2);
      const gy = Math.floor(level.gymTop - 1);
      placeFlushWallDecor("exit-sign", gx, gy, "N", 0.48, (m) => {
        addEmergencyExitSign(worldRoot, m.x, 2.5, m.z, m.rotY);
      }) ||
        placeFlushWallDecor("exit-sign", gx, gy, "W", 0.48, (m) => {
          addEmergencyExitSign(worldRoot, m.x, 2.5, m.z, m.rotY);
        }) ||
        placeFlushWallDecor("exit-sign", gx, gy, "E", 0.48, (m) => {
          addEmergencyExitSign(worldRoot, m.x, 2.5, m.z, m.rotY);
        });
    }
    if (quality.pipes) {
      for (let z = level.hallY1 + 2; z < level.gymTop; z += 3 * quality.decoSparse) {
        if (solidAt(level.qx + level.qw / 2, z)) continue;
        addBox(worldRoot, mats.pipe, 0.08, 0.08, 2.8, level.qx + level.qw / 2, WALL_H - 0.1, z);
        if (quality.decoSparse <= 1 && z % 6 < 3) addCableHang(worldRoot, level.qx + 0.5, z);
      }
      for (let z = level.gymTop + 1; z < H - 4; z += 3 * quality.decoSparse) {
        if (solidAt(level.gymCx, z)) continue;
        addBox(worldRoot, mats.pipe, 8.0, 0.08, 0.08, level.gymCx, WALL_H - 0.08, z);
        if (quality.decoSparse <= 1) {
          addBox(worldRoot, mats.pipe, 6.0, 0.06, 0.06, level.gymCx + 1, WALL_H - 0.18, z + 0.5);
        }
      }
    }

    // Flickering / dead fluorescent rows — step skips PointLights on weak GPUs
    let lightI = 0;
    const hallStep = Math.max(1, quality.hallwayStep | 0);
    for (const [lx, lz] of level.lightSpots) {
      if (solidAt(lx, lz)) continue;
      const dead = lightI % 4 === 2;
      const sick = lightI % 3 === 1;
      const skipLive = !dead && lightI % hallStep !== 0;
      if (!skipLive) addFluorescentFixture(worldRoot, lx, lz, !dead);
      else if (quality.id !== "low") addFluorescentFixture(worldRoot, lx, lz, false);
      if (!dead && !skipLive) {
        const color = sick ? 0xc8a060 : 0xd8e0d0;
        // Slightly brighter when sparse so halls stay readable
        const boost = hallStep > 1 ? 1.25 : 1;
        const pl = new THREE.PointLight(color, (sick ? 14 : 18) * boost, hallStep > 1 ? 13 : 11, 2);
        pl.position.set(lx, WALL_H - 0.45, lz);
        pl.userData = { base: (sick ? 14 : 18) * boost, sick, phase: lightI * 1.7 };
        worldRoot.add(pl);
        hallwayLights.push(pl);
      }
      lightI++;
    }
    // Sparse class fixtures across wings (keep light count sane on large maps)
    if (quality.classLights) {
      const classStep = quality.decoSparse > 1 ? 12 : 9;
      for (let x = 5; x < W - 5; x += classStep) {
        for (let y = 3; y < H - 4; y += quality.decoSparse > 1 ? 10 : 7) {
          if (MAP[y]?.[x] !== 4) continue;
          if (solidAt(x + 0.5, y + 0.5)) continue;
          const dead = (x + y) % 5 === 0;
          addFluorescentFixture(worldRoot, x + 0.5, y + 0.5, !dead);
          if (!dead) {
            const pl = new THREE.PointLight(0xb8a878, 8, 7, 2);
            pl.position.set(x + 0.5, WALL_H - 0.5, y + 0.5);
            pl.userData = { base: 8, sick: true, phase: x * 0.3 };
            worldRoot.add(pl);
            hallwayLights.push(pl);
          }
        }
      }
    }
    // Gym / aula light grid — keep the big room readable in the fog
    const gymLightCount = quality.id === "low" ? 2 : 4;
    for (let gi = 0; gi < gymLightCount; gi++) {
      const gx = level.gymCx + (gi % 2 === 0 ? -3.5 : 3.5);
      const gz = level.gymTop + 2.5 + Math.floor(gi / 2) * 4.5;
      if (solidAt(gx, gz)) continue;
      addFluorescentFixture(worldRoot, gx, gz, true);
      const gpl = new THREE.PointLight(0xc8b898, quality.id === "low" ? 22 : 18, 13, 2);
      gpl.position.set(gx, WALL_H - 0.4, gz);
      gpl.userData = { base: quality.id === "low" ? 22 : 18, sick: gi === 1, phase: gi * 0.9 };
      worldRoot.add(gpl);
      hallwayLights.push(gpl);
    }
    if (!solidAt(level.qx + level.qw / 2, level.gymTop - 1)) {
      const qpl = new THREE.PointLight(0xb8a070, 12, 9, 2);
      qpl.position.set(level.qx + level.qw / 2, 2.6, level.gymTop - 1);
      qpl.userData = { base: 12, sick: true, phase: 2.1 };
      worldRoot.add(qpl);
      hallwayLights.push(qpl);
      addFluorescentFixture(worldRoot, level.qx + level.qw / 2, level.gymTop - 1, true);
    }

    const moon = new THREE.DirectionalLight(0x6a84a0, quality.id === "low" ? 0.28 : 0.22);
    moon.position.set(-8, 10, -4);
    worldRoot.add(moon);
    if (quality.id !== "low") {
      const moonFill = new THREE.DirectionalLight(0x3a4a58, 0.08);
      moonFill.position.set(5, 4, 8);
      worldRoot.add(moonFill);
    }

    teacherMesh = buildTeacher();
    worldRoot.add(teacherMesh);

    // Slightly higher fill on low so sparse PointLights still read the halls
    const ambI = quality.id === "low" ? 0.52 : 0.42;
    ambientLight = new THREE.AmbientLight(0x243038, ambI);
    worldRoot.add(ambientLight);
    hemiLight = new THREE.HemisphereLight(0x3a4858, 0x0c0a08, ambI);
    worldRoot.add(hemiLight);

    if (flashlight) {
      camera.remove(flashlight);
      if (flashlight.target) camera.remove(flashlight.target);
    }
    flashlight = new THREE.SpotLight(0xffe8c0, 55, quality.id === "low" ? 14 : 18, Math.PI / 4.2, 0.48, 1.35);
    flashlight.position.set(0.14, -0.1, 0.04);
    camera.add(flashlight);
    flashlight.target.position.set(0, -0.05, -1);
    camera.add(flashlight.target);
    scene.add(camera);

    worldBuilt = true;
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (w < 2 || h < 2) return;
    setPixelRatioForQuality();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.far = quality.camFar;
    camera.updateProjectionMatrix();
  }

  function ensureAudio() {
    if (muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (!ambienceNode) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();
      osc.type = "sawtooth";
      osc.frequency.value = 48;
      filter.type = "lowpass";
      filter.frequency.value = 120;
      gain.gain.value = 0.012;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      ambienceNode = { osc, gain, filter };
    }
    ensureTeacherVoice();
    ensureLehrerClipGain();
    ensureDeathScreamGain();
    ensureFootstepGain();
    ensureBgmGain();
    preloadLehrerVoices();
    preloadLehrerStandard();
    preloadDeathScream();
    preloadFootsteps();
    preloadBgm().then((buf) => {
      if (buf && running && !muted) startBgmLoop();
    });
  }

  function ensureTeacherVoice() {
    if (!audioCtx || teacherVoice) return;
    // Continuous menacing vocal: noise + formant bandpass + LFO “breath”
    const bufferSize = 2 * audioCtx.sampleRate;
    const noiseBuf = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = audioCtx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const band = audioCtx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 420;
    band.Q.value = 4.5;

    const band2 = audioCtx.createBiquadFilter();
    band2.type = "bandpass";
    band2.frequency.value = 980;
    band2.Q.value = 2.8;

    const osc = audioCtx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 110;

    const oscGain = audioCtx.createGain();
    oscGain.gain.value = 0.035;

    const growl = audioCtx.createGain();
    growl.gain.value = 0.0001;

    const lfo = audioCtx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 2.6;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(band.frequency);

    const lfo2 = audioCtx.createOscillator();
    lfo2.type = "triangle";
    lfo2.frequency.value = 0.55;
    const lfo2Gain = audioCtx.createGain();
    lfo2Gain.gain.value = 0.012;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(growl.gain);

    noise.connect(band);
    band.connect(band2);
    band2.connect(growl);
    osc.connect(oscGain);
    oscGain.connect(growl);
    growl.connect(audioCtx.destination);

    noise.start();
    osc.start();
    lfo.start();
    lfo2.start();

    teacherVoice = { noise, osc, growl, band, band2, lfo, lfo2 };
  }

  function setAmbience(tension) {
    if (!ambienceNode || muted) return;
    const g = 0.008 + tension * 0.04;
    ambienceNode.gain.gain.setTargetAtTime(g, audioCtx.currentTime, 0.15);
    ambienceNode.filter.frequency.setTargetAtTime(90 + tension * 420, audioCtx.currentTime, 0.2);
    ambienceNode.osc.frequency.setTargetAtTime(42 + tension * 28, audioCtx.currentTime, 0.25);
  }

  function setTeacherVoiceLevel(level) {
    if (!teacherVoice || !audioCtx) return;
    const target = muted || !running ? 0.0001 : Math.max(0.0001, level);
    teacherVoice.growl.gain.cancelScheduledValues(audioCtx.currentTime);
    teacherVoice.growl.gain.setTargetAtTime(target, audioCtx.currentTime, 0.12);
    if (!muted && running) {
      teacherVoice.band.frequency.setTargetAtTime(380 + state.tension * 220, audioCtx.currentTime, 0.2);
      teacherVoice.osc.frequency.setTargetAtTime(95 + state.tension * 40, audioCtx.currentTime, 0.2);
    }
  }

  function teacherDistToPlayer() {
    return Math.hypot(state.player.x - state.teacher.x, state.player.y - state.teacher.y);
  }

  /** Smooth falloff 1 (near) → 0 (beyond hear range). Uses smoothstep for a gradual fade. */
  function lehrerProximityFactor(dist) {
    if (dist >= LEHRER_VOICE_FAR) return 0;
    if (dist <= LEHRER_VOICE_NEAR) return 1;
    const t = 1 - (dist - LEHRER_VOICE_NEAR) / (LEHRER_VOICE_FAR - LEHRER_VOICE_NEAR);
    // smoothstep, then ease a bit more so mid-range stays audible
    const s = t * t * (3 - 2 * t);
    return Math.sqrt(s);
  }

  function lehrerLineBusy() {
    return lehrerClipPlaying;
  }

  function ensureLehrerClipGain() {
    if (!audioCtx) return null;
    if (!lehrerClipGain) {
      lehrerClipGain = audioCtx.createGain();
      lehrerClipGain.gain.value = 0.0001;
      lehrerClipGain.connect(audioCtx.destination);
    }
    return lehrerClipGain;
  }

  function preloadLehrerVoices() {
    if (!audioCtx) return Promise.resolve(null);
    if (lehrerVoiceBuffers) return Promise.resolve(lehrerVoiceBuffers);
    if (lehrerVoiceLoadPromise) return lehrerVoiceLoadPromise;
    lehrerVoiceLoadPromise = Promise.all(
      LEHRER_VOICE_URLS.map(async (url) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Lehrer voice HTTP ${res.status}: ${url}`);
        const ab = await res.arrayBuffer();
        return audioCtx.decodeAudioData(ab.slice(0));
      })
    )
      .then((bufs) => {
        lehrerVoiceBuffers = bufs;
        return bufs;
      })
      .catch((err) => {
        console.warn("Lehrer voices failed to load", err);
        lehrerVoiceLoadPromise = null;
        return null;
      });
    return lehrerVoiceLoadPromise;
  }

  function preloadLehrerStandard() {
    if (!audioCtx) return Promise.resolve(null);
    if (lehrerStandardBuffer) return Promise.resolve(lehrerStandardBuffer);
    if (lehrerStandardLoadPromise) return lehrerStandardLoadPromise;
    lehrerStandardLoadPromise = fetch(LEHRER_STANDARD_URL)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Lehrer standard HTTP ${res.status}`);
        const ab = await res.arrayBuffer();
        return audioCtx.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        lehrerStandardBuffer = buf;
        return buf;
      })
      .catch((err) => {
        console.warn("Lehrer standard clip failed to load", err);
        lehrerStandardLoadPromise = null;
        return null;
      });
    return lehrerStandardLoadPromise;
  }

  function setLehrerClipVolumeFromDist(dist) {
    if (!lehrerClipGain || !audioCtx) return;
    const prox = lehrerProximityFactor(dist);
    const target =
      muted || !running || !lehrerClipPlaying
        ? 0.0001
        : Math.max(0.0001, prox * LEHRER_VOICE_MAX_GAIN);
    lehrerClipGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.08);
  }

  /** Hard-stop only on win/lose/reset — never used mid-chase to cut a line. */
  function stopLehrerClip() {
    if (lehrerClipSource) {
      try {
        lehrerClipSource.onended = null;
        lehrerClipSource.stop();
      } catch (_) { /* already stopped */ }
      lehrerClipSource = null;
    }
    lehrerClipPlaying = false;
    if (lehrerClipGain && audioCtx) {
      lehrerClipGain.gain.cancelScheduledValues(audioCtx.currentTime);
      lehrerClipGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.04);
    }
  }

  /** Start a decoded Lehrer buffer on the shared proximity gain bus; lets the clip finish. */
  function startLehrerClipFromBuffer(buf) {
    if (!buf || !audioCtx || !ensureLehrerClipGain() || !running || muted || lehrerLineBusy()) {
      if (running && !lehrerLineBusy()) teacherBarkT = nextLehrerBarkGap();
      return false;
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(lehrerClipGain);
    lehrerClipSource = src;
    lehrerClipPlaying = true;
    setLehrerClipVolumeFromDist(teacherDistToPlayer());
    showTeacherBubble(Math.max(1600, buf.duration * 1000 + 250));
    src.onended = () => {
      if (lehrerClipSource === src) {
        lehrerClipSource = null;
        lehrerClipPlaying = false;
        if (running) teacherBarkT = nextLehrerBarkGap();
      }
    };
    try {
      src.start(0);
      return true;
    } catch (_) {
      lehrerClipSource = null;
      lehrerClipPlaying = false;
      if (running) teacherBarkT = nextLehrerBarkGap();
      return false;
    }
  }

  function ensureDeathScreamGain() {
    if (!audioCtx) return null;
    if (!deathScreamGain) {
      deathScreamGain = audioCtx.createGain();
      deathScreamGain.gain.value = 0.0001;
      deathScreamGain.connect(audioCtx.destination);
    }
    return deathScreamGain;
  }

  function preloadDeathScream() {
    if (!audioCtx) return Promise.resolve(null);
    if (deathScreamBuffer) return Promise.resolve(deathScreamBuffer);
    if (deathScreamLoadPromise) return deathScreamLoadPromise;
    deathScreamLoadPromise = fetch(DEATH_SCREAM_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Death scream HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => audioCtx.decodeAudioData(ab.slice(0)))
      .then((buf) => {
        deathScreamBuffer = buf;
        return buf;
      })
      .catch((err) => {
        console.warn("Death scream failed to load", err);
        deathScreamLoadPromise = null;
        return null;
      });
    return deathScreamLoadPromise;
  }

  function stopDeathScream() {
    if (deathScreamSource) {
      try {
        deathScreamSource.onended = null;
        deathScreamSource.stop();
      } catch (_) { /* already stopped */ }
      deathScreamSource = null;
    }
    if (deathScreamGain && audioCtx) {
      deathScreamGain.gain.cancelScheduledValues(audioCtx.currentTime);
      deathScreamGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.04);
    }
  }

  /** Loud player scream on Lehrer catch — separate bus from Lehrer MP3 clips. */
  function playDeathScream() {
    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") {
      try {
        audioCtx.resume();
      } catch (_) { /* ignore */ }
    }
    ensureDeathScreamGain();
    stopDeathScream();

    const startLoud = (buf) => {
      if (!buf || muted || !deathScreamGain) return;
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(deathScreamGain);
      deathScreamSource = src;
      const t0 = audioCtx.currentTime;
      deathScreamGain.gain.cancelScheduledValues(t0);
      deathScreamGain.gain.setValueAtTime(0.0001, t0);
      deathScreamGain.gain.exponentialRampToValueAtTime(DEATH_SCREAM_GAIN, t0 + 0.02);
      deathScreamGain.gain.setValueAtTime(DEATH_SCREAM_GAIN, t0 + Math.max(0.05, buf.duration - 0.22));
      deathScreamGain.gain.exponentialRampToValueAtTime(0.0001, t0 + buf.duration + 0.02);
      src.onended = () => {
        if (deathScreamSource === src) deathScreamSource = null;
      };
      try {
        src.start(0);
      } catch (_) {
        deathScreamSource = null;
      }
    };

    if (deathScreamBuffer) {
      startLoud(deathScreamBuffer);
      return;
    }
    preloadDeathScream().then((buf) => {
      if (buf) startLoud(buf);
    });
  }

  function nextLehrerBarkGap() {
    return state.teacher.mode === "chase"
      ? 0.85 + Math.random() * 0.75
      : 1.7 + Math.random() * 1.5;
  }

  function showTeacherBubble(ms) {
    if (!teacherBubble) return;
    teacherBubble.hidden = false;
    teacherBubble.classList.add("is-speaking");
    teacherBubble.classList.toggle("is-muted", muted);
    teacherBubbleVisibleUntil = performance.now() + (ms || 3200);
  }

  /** Classic standard Lehrer spruch MP3 on the shared proximity bus. */
  function playStandardLehrerSpruch() {
    ensureLehrerClipGain();
    preloadLehrerStandard().then((buf) => {
      if (!buf) {
        // Standard missing — fall back to one of the four Raus clips
        playLehrerMp3Clip();
        return;
      }
      startLehrerClipFromBuffer(buf);
    });
  }

  function playLehrerMp3Clip() {
    ensureLehrerClipGain();
    preloadLehrerVoices().then((bufs) => {
      if (!bufs || !bufs.length || !running || muted || lehrerLineBusy()) {
        if (running && !lehrerLineBusy()) teacherBarkT = nextLehrerBarkGap();
        return;
      }
      let idx = Math.floor(Math.random() * bufs.length);
      if (bufs.length > 1 && idx === lehrerLastClipIdx) {
        idx = (idx + 1) % bufs.length;
      }
      lehrerLastClipIdx = idx;
      startLehrerClipFromBuffer(bufs[idx]);
    });
  }

  function barkRaus() {
    if (!running) return;
    // Never interrupt a Lehrer MP3 mid-playback — let clips finish
    if (lehrerLineBusy()) return;

    // Bubble always (dims when muted); hold bark timer until line ends / mute gap
    teacherBarkT = 99;
    showTeacherBubble(2800);

    if (muted) {
      teacherBarkT = nextLehrerBarkGap() + 1.2;
      return;
    }

    ensureAudio();
    // Mix classic standard spruch with the four recorded Raus clips
    if (Math.random() < LEHRER_SPRUCH_CHANCE || !audioCtx) {
      playStandardLehrerSpruch();
      return;
    }
    playLehrerMp3Clip();
  }

  function beep(freq, dur, vol) {
    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "square";
    o.frequency.value = freq;
    g.gain.value = vol || 0.04;
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.stop(audioCtx.currentTime + dur + 0.02);
  }

  function ensureFootstepGain() {
    if (!audioCtx) return null;
    if (!footstepGain) {
      footstepGain = audioCtx.createGain();
      footstepGain.gain.value = 0.0001;
      footstepGain.connect(audioCtx.destination);
    }
    return footstepGain;
  }

  function preloadFootsteps() {
    if (!audioCtx) return Promise.resolve(null);
    if (footstepBuffers) return Promise.resolve(footstepBuffers);
    if (footstepLoadPromise) return footstepLoadPromise;
    footstepLoadPromise = Promise.all(
      FOOTSTEP_URLS.map(async (url) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Footstep HTTP ${res.status}: ${url}`);
        const ab = await res.arrayBuffer();
        return audioCtx.decodeAudioData(ab.slice(0));
      })
    )
      .then((bufs) => {
        footstepBuffers = bufs;
        return bufs;
      })
      .catch((err) => {
        console.warn("Footsteps failed to load", err);
        footstepLoadPromise = null;
        return null;
      });
    return footstepLoadPromise;
  }

  function playFootstep(sprinting) {
    if (muted || !running) return;
    ensureAudio();
    if (!audioCtx || !footstepGain) return;
    const bufs = footstepBuffers;
    if (!bufs || !bufs.length) {
      preloadFootsteps();
      return;
    }
    let idx = (Math.random() * bufs.length) | 0;
    if (bufs.length > 1 && idx === footstepLastIdx) {
      idx = (idx + 1) % bufs.length;
    }
    footstepLastIdx = idx;
    const src = audioCtx.createBufferSource();
    src.buffer = bufs[idx];
    const rate = sprinting ? 1.12 + Math.random() * 0.08 : 0.92 + Math.random() * 0.1;
    src.playbackRate.value = rate;
    const g = audioCtx.createGain();
    const peak = sprinting ? FOOTSTEP_SPRINT_GAIN : FOOTSTEP_WALK_GAIN;
    const t0 = audioCtx.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    src.connect(g);
    g.connect(footstepGain);
    footstepGain.gain.setTargetAtTime(1, t0, 0.02);
    try {
      src.start();
    } catch (_) { /* ignore */ }
  }

  /** Advance footstep cadence from movement; silent while hidden / muted. */
  function updateFootsteps(dt, moving, sprinting) {
    if (!running || muted || state.player.hidden || !moving) {
      footstepAccum = 0;
      return;
    }
    const interval = sprinting ? FOOTSTEP_SPRINT_INTERVAL : FOOTSTEP_WALK_INTERVAL;
    footstepAccum += dt;
    if (footstepAccum >= interval) {
      footstepAccum %= interval;
      playFootstep(sprinting);
    }
  }

  function ensureBgmGain() {
    if (!audioCtx) return null;
    if (!bgmGain) {
      bgmGain = audioCtx.createGain();
      bgmGain.gain.value = 0.0001;
      bgmGain.connect(audioCtx.destination);
    }
    return bgmGain;
  }

  function preloadBgm() {
    if (!audioCtx) return Promise.resolve(null);
    if (bgmBuffer) return Promise.resolve(bgmBuffer);
    if (bgmLoadPromise) return bgmLoadPromise;
    bgmLoadPromise = fetch(BGM_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`BGM HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => audioCtx.decodeAudioData(ab.slice(0)))
      .then((buf) => {
        bgmBuffer = buf;
        return buf;
      })
      .catch((err) => {
        console.warn("BGM failed to load", err);
        bgmLoadPromise = null;
        return null;
      });
    return bgmLoadPromise;
  }

  function stopBgmLoop() {
    if (bgmSource) {
      try {
        bgmSource.onended = null;
        bgmSource.stop();
      } catch (_) { /* already stopped */ }
      bgmSource = null;
    }
    if (bgmGain && audioCtx) {
      bgmGain.gain.cancelScheduledValues(audioCtx.currentTime);
      bgmGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
    }
  }

  function setBgmMuted(isMuted) {
    if (!bgmGain || !audioCtx) return;
    const target = isMuted || !running ? 0.0001 : BGM_GAIN;
    bgmGain.gain.cancelScheduledValues(audioCtx.currentTime);
    bgmGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.08);
  }

  function startBgmLoop() {
    if (!audioCtx || muted || !running) return;
    ensureBgmGain();
    if (!bgmGain) return;
    const bumpGain = () => {
      if (!bgmGain || muted || !running) return;
      const t0 = audioCtx.currentTime;
      bgmGain.gain.cancelScheduledValues(t0);
      const cur = Math.max(0.0001, bgmGain.gain.value || 0.0001);
      bgmGain.gain.setValueAtTime(cur, t0);
      bgmGain.gain.exponentialRampToValueAtTime(BGM_GAIN, t0 + 0.8);
    };
    if (audioCtx.state === "suspended") {
      audioCtx.resume().then(() => {
        if (running && !muted) bumpGain();
      }).catch(() => { /* ignore */ });
    }
    if (bgmSource) {
      bumpGain();
      return;
    }
    const start = (buf) => {
      if (!buf || muted || !running || !bgmGain || bgmSource) return;
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(bgmGain);
      bgmSource = src;
      bumpGain();
      try {
        src.start();
      } catch (_) {
        bgmSource = null;
      }
    };
    if (bgmBuffer) start(bgmBuffer);
    else preloadBgm().then(start);
  }

  function scheduleNextEvent(minGap = EVENT_COOLDOWN) {
    const span = 40 + Math.random() * 55;
    nextEventAt = eventClock + minGap + span;
  }

  function triggerLightsOut(duration = LIGHTS_OUT_DURATION) {
    const dur = Math.max(3, Number(duration) || LIGHTS_OUT_DURATION);
    lightsOutDuration = dur;
    lightsOutT = Math.max(lightsOutT, dur);
    activeEvent = "lightsOut";
    eventCooldownT = EVENT_COOLDOWN;
    scheduleNextEvent(EVENT_COOLDOWN + 20);
    if (hintEl && running) {
      hintEl.textContent = "Licht aus… Notlicht · EXIT finden";
    }
    // Soft thump — not Lehrer / death buses
    if (!muted) beep(55, 0.35, 0.05);
  }

  function triggerFlickerStorm() {
    flickerStormT = 2.4 + Math.random() * 1.8;
    activeEvent = "flickerStorm";
    eventCooldownT = EVENT_COOLDOWN * 0.55;
    scheduleNextEvent();
    blackoutT = Math.max(blackoutT, 0.45);
    if (hintEl && running && !state.prompt) {
      hintEl.textContent = "Neon flackert…";
    }
  }

  function triggerLockerSlam() {
    nearbyLockerRattle = Math.max(nearbyLockerRattle, 1.35);
    activeEvent = "lockerSlam";
    eventCooldownT = EVENT_COOLDOWN * 0.4;
    scheduleNextEvent();
    if (!muted) {
      beep(90, 0.08, 0.045);
      setTimeout(() => {
        if (!muted) beep(70, 0.12, 0.04);
      }, 90);
    }
    if (hintEl && running && !state.prompt) {
      hintEl.textContent = "Irgendwo knallt ein Spind…";
    }
  }

  function pickRandomEvent() {
    // Prefer lights-out when it hasn't fired yet this run; otherwise mix
    if (lightsOutT <= 0 && eventClock > LIGHTS_OUT_FIRST_MIN * 0.85 && Math.random() < 0.55) {
      triggerLightsOut();
      return;
    }
    const roll = Math.random();
    if (roll < 0.38) triggerFlickerStorm();
    else if (roll < 0.62) triggerLockerSlam();
    else if (lightsOutT <= 0) triggerLightsOut();
    else triggerFlickerStorm();
  }

  function updateHorrorEvents(dt) {
    if (!running) return;
    eventClock += dt;
    eventCooldownT = Math.max(0, eventCooldownT - dt);

    const wasLightsOut = lightsOutT > 0;
    lightsOutT = Math.max(0, lightsOutT - dt);
    if (wasLightsOut && lightsOutT <= 0) {
      activeEvent = null;
      if (hintEl && !state.prompt) {
        hintEl.textContent = "Licht wieder da… vorsichtig";
      }
    }

    flickerStormT = Math.max(0, flickerStormT - dt);
    if (flickerStormT > 0 && Math.random() < 0.18) {
      blackoutT = Math.max(blackoutT, 0.12 + Math.random() * 0.28);
    }
    if (flickerStormT <= 0 && activeEvent === "flickerStorm") activeEvent = null;
    if (activeEvent === "lockerSlam" && nearbyLockerRattle <= 0) activeEvent = null;

    if (eventCooldownT <= 0 && eventClock >= nextEventAt) {
      pickRandomEvent();
    }
  }

  function lightsOutFactor() {
    if (lightsOutT <= 0) return 0;
    const total = Math.max(3, lightsOutDuration || LIGHTS_OUT_DURATION);
    const elapsed = total - lightsOutT;
    const fade = Math.min(2.5, total * 0.2);
    let f = 1;
    if (elapsed < fade) f = elapsed / fade;
    if (lightsOutT < fade) f = Math.min(f, lightsOutT / fade);
    return Math.max(0, Math.min(1, f));
  }

  function clearInputState() {
    pressed.clear();
    stick.x = 0;
    stick.y = 0;
    stick.active = false;
    sprintHeld = false;
    lookTouchId = null;
    stickId = null;
    if (typeof endStickFn === "function") endStickFn();
    else if (typeof endStick === "function") endStick();
    const sprintBtn = document.getElementById("sprintBtn");
    if (sprintBtn) {
      sprintBtn.classList.remove("is-held");
      sprintBtn.setAttribute("aria-pressed", "false");
    }
  }

  function keyDown(code) {
    return pressed.has(code);
  }

  /** Classic FPS wish: +fwd = W, +right = D. Stick up = forward. */
  function readMoveWish() {
    let fwd = 0;
    let right = 0;
    if (keyDown("KeyW") || keyDown("ArrowUp")) fwd += 1;
    if (keyDown("KeyS") || keyDown("ArrowDown")) fwd -= 1;
    if (keyDown("KeyD") || keyDown("ArrowRight")) right += 1;
    if (keyDown("KeyA") || keyDown("ArrowLeft")) right -= 1;
    fwd += -stick.y;
    right += stick.x;
    const len = Math.hypot(fwd, right);
    if (len > 1) {
      fwd /= len;
      right /= len;
    }
    return { fwd, right, moving: len > 0.001 };
  }

  /** World delta from look yaw (Three.js YXZ). forward=(-sin,-cos), right=(cos,-sin). */
  function wishToWorld(fwd, right, yaw) {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    return {
      dx: -fwd * sin + right * cos,
      dy: -fwd * cos - right * sin,
    };
  }

  function interact() {
    if (!running) return;
    const p = state.player;
    const t = state.teacher;

    if (p.hidden) {
      const d = Math.hypot(p.x - t.x, p.y - t.y);
      p.hidden = false;
      p.locker = null;
      p.hideStill = 0;
      lockerSlats.hidden = true;
      hintEl.textContent = "Leise weiter…";
      beep(180, 0.08, 0.03);
      if (d < 1.65) {
        catchPlayer();
      }
      return;
    }

    // E near EXIT still wins (walk-in is the primary path)
    if (nearExit(p.x, p.y) || inExitVolume(p.x, p.y, p.r)) {
      winGame();
      return;
    }

    const L = nearestLocker(p.x, p.y);
    if (L) {
      p.hidden = true;
      p.locker = L;
      p.x = L.x + 0.5;
      p.y = L.y + 0.5;
      p.hideStill = 0;
      state.safeStreak = 0;
      lockerSlats.hidden = false;
      // Soft hint only — no compass / cardinal direction
      if (state.spindLoot === 0) {
        state.spindLoot = 1;
        hintEl.textContent = "Versteckt. Zettel: „Der Ausgang ist irgendwo…“";
        beep(160, 0.1, 0.04);
        setTimeout(() => beep(240, 0.08, 0.03), 90);
      } else {
        hintEl.textContent = "Versteckt. Still bleiben. E zum Raus.";
        beep(110, 0.12, 0.035);
      }
      nearbyLockerRattle = 0.55;
    }
  }

  function hideTeacherBubble() {
    teacherBubbleVisibleUntil = 0;
    if (teacherBubble) {
      teacherBubble.hidden = true;
      teacherBubble.classList.remove("is-speaking");
    }
  }

  function catchPlayer() {
    if (!running) return;
    running = false;
    clearInputState();
    exitPointerLock();
    // Duck continuous growl / end-state stop of Lehrer lines (mid-chase still never cut)
    setTeacherVoiceLevel(0.0001);
    stopLehrerClip();
    hideTeacherBubble();
    playDeathScream();
    setBgmMuted(true);
    if (mpActive() && window.NachtschuleMP) {
      window.NachtschuleMP.announce("caught");
      window.NachtschuleMP.leavePlay();
    }
    mpSession = null;
    clearRemoteMeshes();
    playScreen.hidden = true;
    loseScreen.hidden = false;
    loseScreen.querySelector(".btn").focus();
    setAmbience(0);
    lockerSlats.hidden = true;
  }

  function winGame() {
    if (!running) return;
    running = false;
    clearInputState();
    exitPointerLock();
    setTeacherVoiceLevel(0.0001);
    stopLehrerClip();
    hideTeacherBubble();
    setBgmMuted(true);
    // Freeze Lehrer / chase — no catch after win
    state.teacher.mode = "patrol";
    state.tension = 0;
    root.style.setProperty("--chase-vignette", "0");
    hintEl.textContent = "Du bist entkommen!";
    if (mpActive() && window.NachtschuleMP) {
      window.NachtschuleMP.announce("win");
      window.NachtschuleMP.leavePlay();
    }
    mpSession = null;
    clearRemoteMeshes();
    beep(320, 0.15, 0.05);
    setTimeout(() => {
      if (!muted) beep(420, 0.2, 0.05);
    }, 120);
    playScreen.hidden = true;
    winScreen.hidden = false;
    winScreen.querySelector(".btn").focus();
    setAmbience(0);
    lockerSlats.hidden = true;
  }

  function requestPointerLock() {
    if (!running) return;
    const el = canvas;
    if (el.requestPointerLock) {
      el.requestPointerLock().catch(() => { /* mobile / denied */ });
    }
  }

  function exitPointerLock() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  /**
   * Start / restart a run.
   * - no arg / null / Event → always a fresh random school (solo); never reuses last seed
   * - number → fixed seed for QA (wall-decor / Spinde audits)
   * - { seed, seat|host } → multiplayer shared seed (Flieger pattern; guests keep host seed)
   */
  function resetGame(opts) {
    clearInputState();
    const mpOpts = isMpStartOpts(opts) ? opts : null;
    let seed;
    if (mpOpts) {
      seed = (Number(mpOpts.seed) >>> 0);
    } else if (typeof opts === "number" && Number.isFinite(opts)) {
      seed = opts >>> 0;
    } else {
      // Solo Spiel starten / Nochmal — never sticky last layout seed
      seed = newSeed();
      lastSoloSeed = seed;
    }
    if (!mpOpts) {
      mpSession = null;
      if (window.NachtschuleMP && window.NachtschuleMP.isPlaying()) {
        window.NachtschuleMP.leavePlay();
      }
    } else {
      mpSession = {
        seed,
        seat: mpOpts.seat | 0,
        host: !!mpOpts.host,
      };
      // MP round seed is intentional sticky for guests; remember so solo after MP still refreshes
      lastSoloSeed = seed;
    }
    skinDemoActive = false;
    clearRemoteMeshes();
    applyLevel(generateSchool(seed));
    buildWorld();
    resize();

    const spawn = mpSession ? spawnOffsetForSeat(mpSession.seat) : { x: SPAWN.x, y: SPAWN.y };
    state.player.x = spawn.x;
    state.player.y = spawn.y;
    state.player.hidden = false;
    state.player.locker = null;
    state.player.hideStill = 0;
    state.player.stamina = 1;
    state.player.sprinting = false;
    state.player.staminaLocked = false;
    syncStaminaUI();
    state.teacher.x = level.teacher.x;
    state.teacher.y = level.teacher.y;
    state.teacher.mode = "patrol";
    state.teacher.patrolIdx = 0;
    state.teacher.searchT = 0;
    state.teacher.lastSeen = null;
    state.teacher.facing = spawnFacingTeacher();
    state.tension = 0;
    state.caughtGrace = 0.55;
    state.prompt = "";
    state.spindLoot = 0;
    state.safeStreak = 0;
    softHintT = 0;
    stopLehrerClip();
    stopDeathScream();
    footstepAccum = 0;
    lightsOutT = 0;
    lightsOutDuration = LIGHTS_OUT_DURATION;
    flickerStormT = 0;
    activeEvent = null;
    eventClock = 0;
    eventCooldownT = 0;
    nextEventAt = LIGHTS_OUT_FIRST_MIN + Math.random() * (LIGHTS_OUT_FIRST_MAX - LIGHTS_OUT_FIRST_MIN);
    teacherBarkT = 0.55;
    teacherBubbleVisibleUntil = 0;
    if (teacherBubble) {
      teacherBubble.hidden = true;
      teacherBubble.classList.remove("is-speaking", "is-muted");
    }
    look.yaw = level.lookYaw;
    look.pitch = -0.1;
    hintEl.textContent = mpSession
      ? "Mehrspieler · gleiche Schule · Spinde: E · EXIT finden"
      : "Finde den Ausgang. Spinde: E · Lehrer meiden";
    tensionEl.textContent = "";
    root.style.setProperty("--chase-vignette", "0");
    lockerSlats.hidden = true;
    winScreen.hidden = true;
    loseScreen.hidden = true;
    startScreen.hidden = true;
    playScreen.hidden = false;
    const mpPanel = document.getElementById("mpPanel");
    if (mpPanel) mpPanel.hidden = true;
    // Solo QA / demo: ?skins=1 places five clothed pupils in front of spawn
    if (!mpSession && new URLSearchParams(location.search).get("skins") === "1") {
      placeSkinDemoLineup(seed);
      hintEl.textContent = "Skin-Demo · fünf zufällige Schüler-Outfits (Seed + Sitz)";
    }
    running = true;
    lastTs = 0;
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    startBgmLoop();
    setLehrerClipVolumeFromDist(teacherDistToPlayer());
    setTeacherVoiceLevel(0.01 * lehrerProximityFactor(teacherDistToPlayer()));
    pointerHint.hidden = false;
    requestAnimationFrame(frame);
    setTimeout(() => {
      if (running) {
        clearInputState();
        requestPointerLock();
      }
    }, 120);
  }

  function spawnFacingTeacher() {
    return Math.atan2(SPAWN.y - level.teacher.y, SPAWN.x - level.teacher.x);
  }

  function updateTeacher(dt) {
    const t = state.teacher;
    const p = state.player;
    const MP = window.NachtschuleMP;
    const guestSync = mpActive() && MP && !MP.isHost();

    // Guests apply host-authoritative Lehrer (Flieger: host mediates world state)
    if (guestSync) {
      const sync = MP.getTeacherSync();
      if (sync) {
        const k = 1 - Math.exp(-dt * 10);
        t.x += (sync.x - t.x) * k;
        t.y += (sync.y - t.y) * k;
        let df = sync.facing - t.facing;
        while (df > Math.PI) df -= Math.PI * 2;
        while (df < -Math.PI) df += Math.PI * 2;
        t.facing += df * k;
        t.mode = MODE_FROM_NET[sync.mode | 0] || "patrol";
        if (t.mode === "chase") t.lastSeen = { x: p.x, y: p.y };
      }
      t.bob += dt * (t.mode === "chase" ? 10 : 6);
    } else {
      const spotted = teacherAcquireTarget();

      if (spotted) {
        t.mode = "chase";
        t.lastSeen = { x: spotted.x, y: spotted.y };
        t.searchT = 3.6;
      } else if (t.mode === "chase") {
        t.mode = "search";
      }

      let target = null;
      let spd = t.speed;

      if (t.mode === "chase" && t.lastSeen) {
        target = t.lastSeen;
        const close = Math.hypot(p.x - t.x, p.y - t.y);
        spd = t.chaseSpeed + (close < 5 ? 0.35 : 0);
      } else if (t.mode === "search" && t.lastSeen) {
        target = t.lastSeen;
        t.searchT -= dt;
        if (t.searchT <= 0 || Math.hypot(t.x - t.lastSeen.x, t.y - t.lastSeen.y) < 0.4) {
          t.mode = "patrol";
          t.lastSeen = null;
        }
      }

      if (t.mode === "patrol") {
        const wp = PATROL[t.patrolIdx];
        target = wp;
        if (Math.hypot(t.x - wp.x, t.y - wp.y) < 0.4) {
          t.patrolIdx = (t.patrolIdx + 1) % PATROL.length;
        }
      }

      if (target) {
        const dx = target.x - t.x;
        const dy = target.y - t.y;
        tryMove(t, dx, dy, dt, spd);
        if (Math.hypot(dx, dy) > 0.02) {
          t.facing = Math.atan2(dy, dx);
        }
      }

      t.bob += dt * (t.mode === "chase" ? 10 : 6);
    }

    const dist = Math.hypot(p.x - t.x, p.y - t.y);
    if (!p.hidden && dist < 0.6 && state.caughtGrace <= 0) {
      catchPlayer();
      return;
    }

    if (p.hidden && dist < 1.55) {
      nearbyLockerRattle = Math.max(nearbyLockerRattle, 0.9);
      // Brief settle window — Spinde are useful if you duck in early
      if (p.hideStill < 0.42 && dist < 0.78 && state.caughtGrace <= 0) {
        catchPlayer();
      }
    } else if (p.hidden && dist > 3.2) {
      state.safeStreak += dt;
      if (state.safeStreak > 1.1 && p.hideStill > 1.4) {
        state.safeStreak = 0;
        p.stamina = Math.min(1, p.stamina + 0.18);
        syncStaminaUI();
        hintEl.textContent = "Vorbei. Ausdauer + · E zum Raus";
      }
    } else if (!p.hidden) {
      state.safeStreak = 0;
    }
  }

  function wantsSprint() {
    return !!(sprintHeld || keyDown("ShiftLeft") || keyDown("ShiftRight"));
  }

  function syncStaminaUI() {
    const p = state.player;
    if (staminaFill) {
      staminaFill.style.width = `${Math.round(p.stamina * 100)}%`;
    }
    if (staminaBar) {
      staminaBar.classList.toggle("is-low", p.stamina < 0.28);
      staminaBar.classList.toggle("is-empty", p.stamina <= 0.001);
      staminaBar.classList.toggle("is-sprinting", p.sprinting);
      staminaBar.setAttribute("aria-valuenow", String(Math.round(p.stamina * 100)));
    }
  }

  function updatePlayer(dt) {
    const p = state.player;
    if (state.caughtGrace > 0) state.caughtGrace -= dt;

    if (p.hidden) {
      p.hideStill += dt;
      p.sprinting = false;
      p.stamina = Math.min(1, p.stamina + STAMINA_REGEN * dt);
      if (p.stamina >= STAMINA_MIN) p.staminaLocked = false;
      syncStaminaUI();
      updateFootsteps(dt, false, false);
      return;
    }

    const wish = readMoveWish();
    const canSprint = !p.staminaLocked && p.stamina > 0.001;
    p.sprinting = wish.moving && wantsSprint() && canSprint;

    if (p.sprinting) {
      p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
      if (p.stamina <= 0.001) {
        p.stamina = 0;
        p.staminaLocked = true;
        p.sprinting = false;
      }
    } else {
      p.stamina = Math.min(1, p.stamina + STAMINA_REGEN * dt);
      if (p.stamina >= STAMINA_MIN) p.staminaLocked = false;
    }
    syncStaminaUI();

    if (wish.moving) {
      const { dx, dy } = wishToWorld(wish.fwd, wish.right, look.yaw);
      const spd = p.sprinting ? p.speed * SPRINT_MULT : p.speed;
      tryMove(p, dx, dy, dt, spd);
    }
    updateFootsteps(dt, wish.moving, p.sprinting);

    // Walk into the glowing EXIT doorway → win (AABB vs portal volume)
    if (inExitVolume(p.x, p.y, p.r)) {
      winGame();
      return;
    }

    const exitDist = Math.hypot(p.x - (EXIT.x + 0.5), p.y - (EXIT.y + 0.5));
    softHintT += dt;

    if (nearExit(p.x, p.y)) {
      state.prompt = "Ausgang — hineinlaufen!";
      hintEl.textContent = state.prompt;
    } else {
      const L = nearestLocker(p.x, p.y);
      const t = state.teacher;
      const teacherNear = Math.hypot(p.x - t.x, p.y - t.y) < 4.5;
      if (L && teacherNear && (t.mode === "chase" || t.mode === "search")) {
        state.prompt = "Spind! Rein — E";
        hintEl.textContent = state.prompt;
      } else if (L) {
        state.prompt = "Spind — E (verstecken)";
        hintEl.textContent = state.prompt;
      } else {
        state.prompt = "";
        // Soft proximity hints only — no compass / cardinal directions
        if (exitDist < 5.5) {
          hintEl.textContent = exitDist < 3.2 ? "Zugluft… der Ausgang ist nah" : "Kühler hier…";
        } else if (softHintT > 9) {
          softHintT = 0;
          hintEl.textContent = "Finde den Ausgang. Spinde: E";
        }
      }
    }
  }

  function updateTension(dt) {
    const p = state.player;
    const t = state.teacher;
    const dist = Math.hypot(p.x - t.x, p.y - t.y);
    let target = 0;
    if (t.mode === "chase") target = 1;
    else if (t.mode === "search") target = 0.65;
    else target = Math.max(0, 1 - dist / 12);

    if (p.hidden) target *= 0.45;
    state.tension += (target - state.tension) * Math.min(1, dt * 3);
    setAmbience(state.tension);

    // Soft continuous growl underlayer + recorded lines, both proximity-scaled
    const prox = lehrerProximityFactor(dist);
    const voiceBase = (0.01 + state.tension * 0.028) * prox;
    setTeacherVoiceLevel(voiceBase);
    setLehrerClipVolumeFromDist(dist);

    teacherBarkT -= dt;
    if (teacherBarkT <= 0 && !lehrerLineBusy()) {
      barkRaus();
    }

    if (t.mode === "chase") {
      tensionEl.textContent = "ER SIEHT DICH — Spind / Sprint";
    } else if (state.tension > 0.72) {
      tensionEl.textContent = "Ganz nah… still!";
    } else if (state.tension > 0.4) {
      tensionEl.textContent = "Schritte… raus raus…";
    } else {
      tensionEl.textContent = "";
    }

    // Chase vignette pulse via CSS var
    const chasePulse = t.mode === "chase" ? 0.55 + Math.sin(breathT * 6) * 0.2 : state.tension * 0.25;
    root.style.setProperty("--chase-vignette", String(chasePulse));
  }

  function updateAtmosphere(dt) {
    flickerT += dt;
    breathT += dt;
    blackoutT = Math.max(0, blackoutT - dt);
    updateHorrorEvents(dt);
    const out = lightsOutFactor();

    if (quality.grain) {
      let f = 0;
      const pulse = Math.sin(flickerT * 1.7) * 0.5 + 0.5;
      const flickHash = Math.sin(flickerT * 19.3) * 0.5 + 0.5;
      if (flickHash < 0.04 + state.tension * 0.07 + out * 0.05) f = 0.65 + flickHash * 0.35;
      else f = 0.1 + pulse * 0.14 + state.tension * 0.18 + out * 0.22;
      root.style.setProperty("--flicker-opacity", String(f * 0.62));

      const b = 1 + Math.sin(breathT * 0.7) * 0.02 + state.tension * 0.025;
      root.style.setProperty("--breath-scale", String(b));
    }

    // Occasional short corridor flicker (horror beat) — separate from timed lights-out
    const blackoutHash = Math.sin(flickerT * 11.7 + breathT) * 0.5 + 0.5;
    if (blackoutT <= 0 && out < 0.85 && blackoutHash < 0.004 + state.tension * 0.012) {
      blackoutT = 0.18 + blackoutHash * 0.35;
    }

    if (nearbyLockerRattle > 0) nearbyLockerRattle -= dt;

    // Fog thickens when tension rises — corridor eats the distance
    if (scene.fog) {
      const fogTarget = quality.fogBase + state.tension * FOG_TENSION
        + (blackoutT > 0 ? 0.012 : 0)
        + out * 0.018;
      scene.fog.density += (fogTarget - scene.fog.density) * Math.min(1, dt * 2.2);
    }

    renderer.toneMappingExposure = 0.95 + (1 - state.tension) * 0.16
      + Math.sin(breathT * 0.9) * 0.025
      - (blackoutT > 0 ? 0.28 : 0)
      - out * 0.42;

    if (!reduceMotion && quality.id !== "low") {
      const fov = BASE_FOV + state.tension * 9 + Math.sin(breathT * 1.4) * (0.7 + state.tension * 1.3);
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }

    lightUpdateClock++;
    const doLights = lightUpdateClock % Math.max(1, quality.lightUpdateEvery) === 0;
    if (doLights) {
      for (const pl of hallwayLights) {
        const base = pl.userData?.base || 12;
        const phase = pl.userData?.phase || 0;
        const sick = pl.userData?.sick;
        let wave = 0.72 + Math.sin(flickerT * (sick ? 7.5 : 2.4) + phase) * (sick ? 0.28 : 0.12);
        // Deterministic flicker — avoid Math.random GC / branch noise every frame
        const flickerHash = Math.sin(flickerT * 37.1 + phase * 4.2) * 0.5 + 0.5;
        if (flickerHash < 0.035 + state.tension * 0.05) wave *= 0.25 + flickerHash * 0.35;
        if (blackoutT > 0) wave *= 0.08;
        // Timed lights-out: kill hall fluorescents hard (Notlicht / EXIT stay up)
        wave *= 1 - out * 0.97;
        pl.intensity = base * wave * (1 + state.tension * 0.15);
      }
      for (const pl of emergencyLights) {
        pl.intensity = (blackoutT > 0 || out > 0.2 ? 10 + out * 6 : 5.5) + Math.sin(breathT * 5.5) * 2.5;
      }
      for (const pl of moonPoolLights) {
        if (!pl.visible) continue;
        pl.intensity = (3.8 + out * 1.6) + Math.sin(breathT * 0.55) * 0.8;
      }
      if (flashlight) {
        flashlight.intensity = state.player.hidden
          ? 6
          : (48 + state.tension * 16 + (blackoutT > 0 ? 22 : 0) + out * 28);
        flashlight.angle = state.player.hidden ? Math.PI / 9 : Math.PI / 4.2;
        flashlight.color.setHex(blackoutT > 0 || out > 0.35 ? 0xffd8a0 : 0xffe8c0);
      }
      if (exitLight) {
        // Keep the doorway blazing white — brighter in blackout so EXIT stays findable
        exitLight.intensity = 82 + Math.sin(breathT * 2.0) * 10
          + (blackoutT > 0 ? 16 : 0)
          + out * 28;
      }
      if (ambientLight) {
        ambientLight.intensity = (blackoutT > 0 || out > 0.5 ? 0.14 : 0.36)
          + (1 - state.tension) * 0.12
          - out * 0.12;
      }
      if (hemiLight) {
        hemiLight.intensity = blackoutT > 0 || out > 0.5 ? 0.18 : 0.4;
      }
    }
    // Soft scale breathe on bloom only — solid portal slabs stay full size / opaque
    if (quality.id !== "low" || doLights) {
      const exitPulse = 1.0 + Math.sin(breathT * 2.6) * 0.04;
      for (const m of exitPulseMeshes) {
        m.scale.set(exitPulse, 1, exitPulse);
      }
      for (const mat of exitPortalMats) {
        mat.opacity = 0.48 + Math.sin(breathT * 2.2) * 0.12;
      }
    }
  }

  function syncMeshes(dt) {
    const p = state.player;
    const t = state.teacher;

    const moving = keyDown("KeyW") || keyDown("ArrowUp") || stick.y < -0.2;
    const bob = p.hidden || reduceMotion
      ? 0
      : Math.sin(breathT * (moving ? 9 : 2.2)) * 0.025;
    camera.position.set(p.x, EYE + bob, p.y);
    camera.rotation.y = look.yaw;
    camera.rotation.x = look.pitch;

    if (teacherMesh) {
      if (skinDemoActive) {
        teacherMesh.visible = false;
      }
      const ud = teacherMesh.userData;
      const chase = t.mode === "chase";
      const walkBob = Math.sin(t.bob) * (chase ? 0.06 : 0.035);
      teacherMesh.position.set(t.x, walkBob, t.y);

      // Full sticker Y-billboard — always faces the camera
      const dx = camera.position.x - teacherMesh.position.x;
      const dz = camera.position.z - teacherMesh.position.z;
      teacherMesh.rotation.y = Math.atan2(dx, dz);

      if (ud.eyeLight) {
        ud.eyeLight.intensity = chase ? 20 : 11;
        ud.eyeLight.color.setHex(chase ? 0xff2200 : 0xff5533);
      }

      // Project speech bubble above Lehrer
      if (teacherBubble && ud.bubbleAnchor) {
        const now = performance.now();
        if (now > teacherBubbleVisibleUntil) {
          teacherBubble.hidden = true;
          teacherBubble.classList.remove("is-speaking");
        } else if (!teacherBubble.hidden) {
          ud.bubbleAnchor.getWorldPosition(teacherBubbleWorld);
          const wp = teacherBubbleWorld;
          wp.project(camera);
          const behind = wp.z > 1;
          const onScreen = !behind && wp.x > -1.15 && wp.x < 1.15 && wp.y > -1.2 && wp.y < 1.2;
          teacherBubble.style.visibility = onScreen ? "visible" : "hidden";
          if (onScreen) {
            const w = canvas.clientWidth || window.innerWidth;
            const h = canvas.clientHeight || window.innerHeight;
            teacherBubble.style.left = `${(wp.x * 0.5 + 0.5) * w}px`;
            teacherBubble.style.top = `${(-wp.y * 0.5 + 0.5) * h}px`;
          }
          teacherBubble.classList.toggle("is-muted", muted);
        }
      }
    }

    lockerAnimClock++;
    if (lockerAnimClock % Math.max(1, quality.lockerAnimEvery) === 0) {
      const now = performance.now();
      for (const [, mesh] of lockerMeshes) {
        const { tx, ty, door } = mesh.userData;
        let rattle = 0;
        if (nearbyLockerRattle > 0) {
          const nearTeacher = Math.hypot(t.x - (tx + 0.5), t.y - (ty + 0.5)) < 1.6;
          const isPlayer = p.locker && p.locker.x === tx && p.locker.y === ty;
          if (nearTeacher || isPlayer) {
            rattle = Math.sin(now / 35) * 0.012;
          }
        }
        if (door) door.position.x = -0.28 + rattle;
        // Nudge Spind when Lehrer is close — readable “use me” under pressure
        const urg = Math.max(0, 1 - Math.hypot(t.x - (tx + 0.5), t.y - (ty + 0.5)) / 5.5);
        if (urg > 0.4) {
          mesh.position.y = Math.sin(now / 90) * 0.012 * urg;
        } else {
          mesh.position.y = 0;
        }
      }
    }

    syncRemoteAvatars();
    void dt;
  }

  function frame(ts) {
    if (!running) return;
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    dt = Math.min(0.05, dt);

    // Adaptive quality: if FPS stays low, drop a tier (or squeeze DPR on low)
    if (dt > 0) {
      const fps = 1 / dt;
      fpsEma = fpsEma * 0.9 + fps * 0.1;
      fpsSampleT += dt;
      if (fpsSampleT > 1.6) {
        fpsSampleT = 0;
        if (fpsEma < 22) {
          lowFpsStreak++;
          if (lowFpsStreak >= 2) {
            lowFpsStreak = 0;
            downgradeQuality(`fps~${fpsEma | 0}`);
          }
        } else {
          lowFpsStreak = 0;
        }
      }
    }

    updatePlayer(dt);
    updateTeacher(dt);
    if (!running) return;
    updateTension(dt);
    updateAtmosphere(dt);
    syncMeshes(dt);

    const MP = window.NachtschuleMP;
    if (MP) {
      const local = {
        x: state.player.x,
        y: state.player.y,
        yaw: look.yaw,
        hidden: state.player.hidden,
        caught: false,
        won: false,
        teacher: MP.isHost()
          ? {
              x: state.teacher.x,
              y: state.teacher.y,
              facing: state.teacher.facing,
              mode: state.teacher.mode,
            }
          : null,
      };
      MP.netTick(dt, ts / 1000, local);
    }
    if (mpToastT && performance.now() > mpToastT) {
      const el = document.getElementById("mpToast");
      if (el) el.hidden = true;
      mpToastT = 0;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // —— Input (rebuilt classic FPS) ——
  function onKeyDown(e) {
    if (e.repeat) return;
    pressed.add(e.code);
    if (e.code === "KeyE" || e.code === "Space") {
      e.preventDefault();
      if (running) interact();
    }
  }
  function onKeyUp(e) {
    pressed.delete(e.code);
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clearInputState);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearInputState();
  });

  document.addEventListener("pointerlockchange", () => {
    pointerLocked = document.pointerLockElement === canvas;
    if (pointerHint) pointerHint.hidden = !running || pointerLocked || ("ontouchstart" in window);
    // Unlock often drops keyup — wipe sticky movement keys, keep look
    if (!pointerLocked) clearInputState();
  });

  document.addEventListener("mousemove", (e) => {
    if (!running || !pointerLocked) return;
    look.yaw -= e.movementX * LOOK_SENS;
    look.pitch -= e.movementY * LOOK_SENS;
    look.pitch = Math.max(-1.2, Math.min(1.2, look.pitch));
  });

  canvas.addEventListener("click", () => {
    if (running && !pointerLocked) requestPointerLock();
  });

  let lookTouchId = null;
  let lookLastX = 0;
  let lookLastY = 0;

  playScreen.addEventListener("pointerdown", (e) => {
    if (!running) return;
    if (e.target.closest(".stick-wrap, .touch-act, .btn-icon, .hud")) return;
    if (e.pointerType === "touch" || e.pointerType === "pen") {
      lookTouchId = e.pointerId;
      lookLastX = e.clientX;
      lookLastY = e.clientY;
      try { playScreen.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    }
  });
  playScreen.addEventListener("pointermove", (e) => {
    if (e.pointerId !== lookTouchId) return;
    const dx = e.clientX - lookLastX;
    const dy = e.clientY - lookLastY;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    look.yaw -= dx * TOUCH_LOOK;
    look.pitch -= dy * TOUCH_LOOK;
    look.pitch = Math.max(-1.2, Math.min(1.2, look.pitch));
  });
  function endLookTouch(e) {
    if (e.pointerId === lookTouchId) lookTouchId = null;
  }
  playScreen.addEventListener("pointerup", endLookTouch);
  playScreen.addEventListener("pointercancel", endLookTouch);

  function returnToMenu(openMp) {
    running = false;
    clearInputState();
    exitPointerLock();
    mpSession = null;
    clearRemoteMeshes();
    playScreen.hidden = true;
    winScreen.hidden = true;
    loseScreen.hidden = true;
    startScreen.hidden = false;
    lockerSlats.hidden = true;
    setAmbience(0);
    setTeacherVoiceLevel(0.0001);
    setBgmMuted(true);
    stopLehrerClip();
    stopDeathScream();
    const panel = document.getElementById("mpPanel");
    const openBtn = document.getElementById("mpOpenBtn");
    if (openMp && panel) {
      panel.hidden = false;
      if (openBtn) openBtn.setAttribute("aria-expanded", "true");
      if (window.NachtschuleMP) window.NachtschuleMP.buildMp();
    }
    document.getElementById("startBtn")?.focus();
    heroLoop();
  }

  function startSoloFresh() {
    // Explicit null — ignore click Event if listener is ever rebound to resetGame directly
    resetGame(null);
  }

  document.getElementById("startBtn").addEventListener("click", () => {
    startSoloFresh();
  });
  document.getElementById("winAgain").addEventListener("click", () => {
    const MP = window.NachtschuleMP;
    if (MP && MP.isActive()) returnToMenu(true);
    else startSoloFresh();
  });
  document.getElementById("loseAgain").addEventListener("click", () => {
    const MP = window.NachtschuleMP;
    if (MP && MP.isActive()) returnToMenu(true);
    else startSoloFresh();
  });

  const howBtn = document.getElementById("howBtn");
  const howPanel = document.getElementById("howPanel");
  howBtn.addEventListener("click", () => {
    const open = howPanel.hidden;
    howPanel.hidden = !open;
    howBtn.setAttribute("aria-expanded", String(open));
  });

  if (window.NachtschuleMP) {
    window.NachtschuleMP.init({
      toast: mpToast,
      isPlaying: () => running && !!mpSession,
      onStart: (info) => {
        resetGame({
          seed: info.seed,
          seat: info.seat,
          host: info.host,
        });
        if (info.room) mpToast("Raum " + info.room + " · los");
      },
      onDisconnect: (msg) => {
        if (running && mpSession) {
          running = false;
          clearInputState();
          exitPointerLock();
          mpSession = null;
          clearRemoteMeshes();
          playScreen.hidden = true;
          startScreen.hidden = false;
          winScreen.hidden = true;
          loseScreen.hidden = true;
          setAmbience(0);
          stopLehrerClip();
          stopDeathScream();
          if (msg) mpToast(msg);
          const panel = document.getElementById("mpPanel");
          if (panel) panel.hidden = false;
          heroLoop();
        }
      },
    });
  }

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.textContent = muted ? "✕♪" : "♪";
    if (teacherBubble) teacherBubble.classList.toggle("is-muted", muted);
    if (muted) {
      if (ambienceNode && audioCtx) ambienceNode.gain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
      setTeacherVoiceLevel(0.0001);
      // Silence MP3s via gain — do not stop mid-clip so unmute can resume level
      setLehrerClipVolumeFromDist(teacherDistToPlayer());
      setBgmMuted(true);
      stopDeathScream();
      if (running && !lehrerClipPlaying) teacherBarkT = nextLehrerBarkGap();
    } else {
      ensureAudio();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
      setAmbience(state.tension);
      if (running) {
        startBgmLoop();
        setBgmMuted(false);
        const dist = teacherDistToPlayer();
        const prox = lehrerProximityFactor(dist);
        setTeacherVoiceLevel((0.01 + state.tension * 0.028) * prox);
        setLehrerClipVolumeFromDist(dist);
      }
    }
  });

  document.getElementById("actBtn").addEventListener("click", (e) => {
    e.preventDefault();
    interact();
  });

  const sprintBtn = document.getElementById("sprintBtn");
  if (sprintBtn) {
    const setSprint = (on) => {
      sprintHeld = on;
      sprintBtn.classList.toggle("is-held", on);
      sprintBtn.setAttribute("aria-pressed", String(on));
    };
    sprintBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      sprintBtn.setPointerCapture(e.pointerId);
      setSprint(true);
    });
    sprintBtn.addEventListener("pointerup", () => setSprint(false));
    sprintBtn.addEventListener("pointercancel", () => setSprint(false));
    sprintBtn.addEventListener("pointerleave", () => setSprint(false));
  }

  const stickWrap = document.getElementById("stickWrap");
  const stickKnob = document.getElementById("stickKnob");
  let stickId = null;

  function setStick(clientX, clientY) {
    const rect = stickWrap.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const max = rect.width * 0.38;
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    stick.x = dx / max;
    stick.y = dy / max;
    stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  function endStick() {
    stick.x = 0;
    stick.y = 0;
    stick.active = false;
    stickId = null;
    stickKnob.style.transform = "translate(0,0)";
  }
  endStickFn = endStick;

  stickWrap.addEventListener("pointerdown", (e) => {
    stickId = e.pointerId;
    stick.active = true;
    stickWrap.setPointerCapture(e.pointerId);
    setStick(e.clientX, e.clientY);
  });
  stickWrap.addEventListener("pointermove", (e) => {
    if (e.pointerId !== stickId) return;
    setStick(e.clientX, e.clientY);
  });
  stickWrap.addEventListener("pointerup", endStick);
  stickWrap.addEventListener("pointercancel", endStick);

  window.addEventListener("resize", () => {
    if (running || worldBuilt) resize();
  });

  // Start menu: keep overlay vars static. Animated breath/flicker (esp. random
  // spikes + scale) made hover hit-testing and button paint flicker on the menu.
  function heroLoop() {
    if (!startScreen || startScreen.hidden) return;
    root.style.setProperty("--flicker-opacity", "0.08");
    root.style.setProperty("--breath-scale", "1");
    root.style.setProperty("--chase-vignette", "0");
  }
  heroLoop();

  document.getElementById("startBtn").focus();

  function sideHasWall(tx, ty, side) {
    if (side === "N") return MAP[ty - 1]?.[tx] === 0;
    if (side === "S") return MAP[ty + 1]?.[tx] === 0;
    if (side === "W") return MAP[ty]?.[tx - 1] === 0;
    if (side === "E") return MAP[ty]?.[tx + 1] === 0;
    return false;
  }

  // Demo / QA helpers (no gameplay effect unless called)
  window.__nachtschule = {
    start: resetGame,
    /** Solo only: always a brand-new layout seed (ignores sticky last / Events). */
    startSolo: startSoloFresh,
    clearInput: clearInputState,
    seed: () => level?.seed,
    lockerSize: () => ({ w: LOCKER_W, h: LOCKER_H, d: LOCKER_D, nudge: LOCKER_WALL_NUDGE }),
    /** QA: every logged wall deco must still have a solid wall on its mount side. */
    wallDecorAudit() {
      if (!worldBuilt) resetGame();
      const freestanding = [];
      for (const p of wallDecorLog) {
        if (!sideHasWall(p.tx, p.ty, p.side)) freestanding.push(p);
      }
      const byKind = {};
      for (const p of wallDecorLog) byKind[p.kind] = (byKind[p.kind] || 0) + 1;
      return {
        seed: level.seed,
        placed: wallDecorLog.length,
        freestanding: freestanding.length,
        samples: freestanding.slice(0, 12),
        byKind,
      };
    },
    /**
     * QA: doorway props must carry hall facing and sit on walkable opening tiles.
     * Jamb depth matches wall tile (~1.02) so frames are coplanar with openings.
     */
    doorFlushAudit() {
      if (!worldBuilt) resetGame();
      const props = level.doorwayProps || [];
      const missingFacing = [];
      const solidDoor = [];
      let withSideWall = 0;
      for (const prop of props) {
        const [x, z, facingX, hallDx, hallDy] = prop;
        const tx = Math.floor(x);
        const ty = Math.floor(z);
        if (MAP[ty]?.[tx] === 0) solidDoor.push({ tx, ty });
        const hx = hallDx | 0;
        const hz = hallDy | 0;
        if (hx === 0 && hz === 0) missingFacing.push({ tx, ty, facingX });
        const sideWall =
          (hx !== 0 && (MAP[ty - 1]?.[tx] === 0 || MAP[ty + 1]?.[tx] === 0)) ||
          (hz !== 0 && (MAP[ty]?.[tx - 1] === 0 || MAP[ty]?.[tx + 1] === 0));
        if (sideWall) withSideWall += 1;
      }
      return {
        seed: level.seed,
        doors: props.length,
        missingFacing: missingFacing.length,
        solidDoor: solidDoor.length,
        withSideWall,
        jambDepth: 1.02,
        samplesMissing: missingFacing.slice(0, 8),
        samplesSolid: solidDoor.slice(0, 8),
      };
    },
    /** QA: stand in the hall looking at a classroom doorway (dist meters back). */
    poseNearDoor(index = 0, dist = 1.7) {
      if (!running) resetGame();
      const props = level.doorwayProps || [];
      if (!props.length) return null;
      const prop = props[Math.max(0, Math.min(index, props.length - 1))];
      const [x, z, , hallDx, hallDy] = prop;
      let hx = hallDx | 0;
      let hz = hallDy | 0;
      if (hx === 0 && hz === 0) hz = 1;
      const p = state.player;
      const d = Math.max(0.9, Number(dist) || 1.7);
      p.x = x + hx * d;
      p.y = z + hz * d;
      p.hidden = false;
      look.yaw = Math.atan2(-hx, -hz);
      look.pitch = 0.04;
      return { x: p.x, y: p.y, door: { x, z, hx, hz }, yaw: look.yaw, dist: d };
    },
    /** QA: interactive Spinde must have an orthogonal solid wall neighbor. */
    spindWallAudit() {
      if (!worldBuilt) resetGame();
      const freestanding = [];
      for (const L of LOCKERS) {
        const hasWall =
          MAP[L.y - 1]?.[L.x] === 0 ||
          MAP[L.y + 1]?.[L.x] === 0 ||
          MAP[L.y]?.[L.x - 1] === 0 ||
          MAP[L.y]?.[L.x + 1] === 0;
        if (!hasWall) freestanding.push(L);
      }
      return {
        seed: level.seed,
        lockers: LOCKERS.length,
        freestanding: freestanding.length,
        samples: freestanding.slice(0, 12),
        size: { w: LOCKER_W, h: LOCKER_H, d: LOCKER_D },
      };
    },
    placeTeacherInView() {
      if (!running) resetGame();
      const p = state.player;
      const t = state.teacher;
      p.x = SPAWN.x + (level.lookYaw < 0 ? 4 : -4);
      p.y = level.midY;
      look.yaw = level.lookYaw;
      look.pitch = 0.05;
      t.x = p.x + (level.lookYaw < 0 ? 4 : -4);
      t.y = p.y;
      t.mode = "chase";
      t.searchT = 8;
      t.lastSeen = { x: p.x, y: p.y };
      t.facing = Math.atan2(p.y - t.y, p.x - t.x);
      t.bob = 0;
      p.stamina = 0.48;
      p.sprinting = false;
      p.staminaLocked = false;
      syncStaminaUI();
      showTeacherBubble(5000);
      return { px: p.x, py: p.y, tx: t.x, ty: t.y, yaw: look.yaw, seed: level.seed };
    },
    poseLongHall() {
      if (!running) resetGame();
      const p = state.player;
      const t = state.teacher;
      p.x = SPAWN.x + (level.lookYaw < 0 ? 5 : -5);
      p.y = level.midY;
      p.hidden = false;
      p.locker = null;
      look.yaw = level.lookYaw;
      look.pitch = -0.05;
      t.x = level.teacher.x;
      t.y = level.teacher.y;
      t.mode = "patrol";
      t.patrolIdx = Math.min(2, PATROL.length - 1);
      p.stamina = 0.72;
      p.sprinting = false;
      p.staminaLocked = false;
      syncStaminaUI();
      hideTeacherBubble();
      teacherBarkT = 8;
      return { px: p.x, py: p.y, yaw: look.yaw, seed: level.seed };
    },
    poseSpinde() {
      if (!running) resetGame();
      const L = LOCKERS[Math.floor(LOCKERS.length / 2)] || LOCKERS[0];
      const p = state.player;
      if (!L) return null;
      p.x = L.x + 0.5;
      p.y = L.y + 0.5;
      p.hidden = false;
      p.locker = null;
      look.yaw = MAP[L.y - 1]?.[L.x] === 0 ? Math.PI : 0;
      look.pitch = -0.08;
      state.teacher.x = level.teacher.x;
      state.teacher.y = level.teacher.y;
      state.teacher.mode = "patrol";
      p.stamina = 0.7;
      syncStaminaUI();
      hideTeacherBubble();
      teacherBarkT = 8;
      return { px: p.x, py: p.y, yaw: look.yaw, locker: L };
    },
    poseGym() {
      if (!running) resetGame();
      const p = state.player;
      p.x = level.gymCx;
      p.y = level.gymTop + 2.5;
      p.hidden = false;
      look.yaw = Math.PI;
      look.pitch = -0.12;
      state.teacher.x = level.teacher.x;
      state.teacher.y = level.teacher.y;
      state.teacher.mode = "patrol";
      hideTeacherBubble();
      return { px: p.x, py: p.y, yaw: look.yaw };
    },
    poseClassroom() {
      if (!running) resetGame();
      const p = state.player;
      // Prefer a class tile that actually has a wall-mounted blackboard spawn
      let found = null;
      let faceYaw = 0;
      for (let y = 2; y < H - 3; y++) {
        for (let x = 3; x < W - 3; x++) {
          if (MAP[y][x] !== 4) continue;
          if ((x * 5 + y) % 11 !== 0) continue;
          const m =
            wallMountSide(x, y, "N", 0.48) ||
            wallMountSide(x, y, "S", 0.48) ||
            wallMount(x, y, 0.48);
          if (!m) continue;
          // Stand ~1.6m back from the board, looking at it
          const back = 1.6;
          const fx = Math.sin(m.rotY);
          const fz = Math.cos(m.rotY);
          found = { x: m.x + fx * back, y: m.z + fz * back, board: m };
          faceYaw = Math.atan2(-fx, -fz);
          break;
        }
        if (found) break;
      }
      if (!found) {
        for (let y = 3; y < H - 3; y++) {
          for (let x = 5; x < W - 5; x++) {
            if (MAP[y][x] !== 4) continue;
            if (MAP[y - 1]?.[x] === 0) {
              found = { x: x + 0.5, y: y + 1.6 };
              faceYaw = 0;
              break;
            }
          }
          if (found) break;
        }
      }
      if (!found) return null;
      if (solidAt(found.x, found.y)) {
        found.x = Math.floor(found.x) + 0.5;
        found.y = Math.floor(found.y) + 0.5;
      }
      p.x = found.x;
      p.y = found.y;
      p.hidden = false;
      look.yaw = faceYaw;
      look.pitch = -0.12;
      hideTeacherBubble();
      teacherBarkT = 8;
      return { ...found, yaw: faceYaw };
    },
    poseNearExit() {
      if (!running) resetGame();
      const p = state.player;
      const face = exitDoorFacing(EXIT.x, EXIT.y);
      // Stand farther back so EXIT sign + white portal read clearly (not inside win volume)
      let dist = 2.45;
      p.x = EXIT.x + 0.5 - face.dx * dist;
      p.y = EXIT.y + 0.5 - face.dy * dist;
      if (solidAt(p.x, p.y)) {
        dist = 1.7;
        p.x = EXIT.x + 0.5 - face.dx * dist;
        p.y = EXIT.y + 0.5 - face.dy * dist;
      }
      if (solidAt(p.x, p.y)) {
        p.x = EXIT.x + 0.5 - face.dx * 1.2;
        p.y = EXIT.y + 0.5 - face.dy * 1.2;
      }
      look.yaw = Math.atan2(-face.dx, -face.dy);
      look.pitch = 0.12; // tip up to catch the EXIT plate above the lintel
      state.teacher.x = SPAWN.x;
      state.teacher.y = SPAWN.y;
      state.teacher.mode = "patrol";
      return { px: p.x, py: p.y, exit: { ...EXIT }, facing: { ...face } };
    },
    /** QA: set player world position (walkable). Next frames run normal collision / EXIT win. */
    setPlayerPos(x, y) {
      if (!running) resetGame();
      state.player.x = x;
      state.player.y = y;
      state.player.hidden = false;
      return { x: state.player.x, y: state.player.y };
    },
    /** QA: step into EXIT volume and trigger win. */
    triggerExitWin() {
      if (!running) resetGame();
      const p = state.player;
      p.x = EXIT.x + 0.5;
      p.y = EXIT.y + 0.5;
      winGame();
      return { won: !running, exit: { ...EXIT } };
    },
    setStamina(v) {
      state.player.stamina = Math.max(0, Math.min(1, v));
      state.player.staminaLocked = state.player.stamina <= 0;
      syncStaminaUI();
      return state.player.stamina;
    },
    snapshot() {
      return {
        running,
        seed: level?.seed,
        player: { ...state.player },
        teacher: { ...state.teacher },
        look: { ...look },
        pressed: [...pressed],
        stick: { ...stick },
        muted,
        lightsOutT,
        lightsOutDuration,
        activeEvent,
        eventClock,
        nextEventAt,
        quality: qualityId,
        dprCap: quality.dprCap,
        hallLights: hallwayLights.length,
        map: { W, H, exit: { ...EXIT }, spawn: { ...SPAWN }, lockers: LOCKERS.length },
      };
    },
    /** QA / debug: current auto quality tier. */
    getQuality() {
      return {
        id: qualityId,
        initial: adaptiveFloor,
        dpr: renderer.getPixelRatio(),
        dprCap: quality.dprCap,
        fpsEma: +fpsEma.toFixed(1),
        hallLights: hallwayLights.length,
        moonPools: moonPoolLights.length,
        camFar: quality.camFar,
      };
    },
    /** QA: force quality tier before next buildWorld (call then restart). */
    setQuality(id) {
      if (!QUALITY_TIERS[id]) return { ok: false, id: qualityId };
      qualityId = id;
      adaptiveFloor = id;
      quality = { ...QUALITY_TIERS[id] };
      applyToneMapping();
      setPixelRatioForQuality();
      applyQualityDom();
      camera.far = quality.camFar;
      camera.updateProjectionMatrix();
      return { ok: true, id: qualityId };
    },
    /** QA: force timed lights-out (default ~3 min). Gameplay stays playable. */
    triggerLightsOut(duration = LIGHTS_OUT_DURATION) {
      if (!running) resetGame();
      triggerLightsOut(duration);
      return {
        lightsOutT,
        duration: lightsOutDuration,
        exitLit: !!exitLight,
        hallLights: hallwayLights.length,
      };
    },
    triggerFlickerStorm() {
      if (!running) resetGame();
      triggerFlickerStorm();
      return { flickerStormT, blackoutT };
    },
    audioBuses() {
      return {
        muted,
        hasBgm: !!bgmSource,
        hasFootsteps: !!(footstepBuffers && footstepBuffers.length),
        hasDeath: !!deathScreamBuffer || !!deathScreamLoadPromise,
        hasLehrer: !!(lehrerVoiceBuffers && lehrerVoiceBuffers.length),
        hasLehrerStandard: !!lehrerStandardBuffer || !!lehrerStandardLoadPromise,
        bgmGain: bgmGain?.gain?.value ?? null,
      };
    },
    /** QA: list meshes whose AABB bottom is clearly above the floor (likely floaters). */
    propAudit(minBottom = 0.12, maxBottom = 2.2) {
      if (!worldBuilt) resetGame();
      const floaters = [];
      const box = new THREE.Box3();
      worldRoot.traverse((obj) => {
        if (!obj.isMesh) return;
        // Skip floor/ceiling planes and lights' non-mesh
        box.setFromObject(obj);
        if (!Number.isFinite(box.min.y)) return;
        const h = box.max.y - box.min.y;
        const w = box.max.x - box.min.x;
        const d = box.max.z - box.min.z;
        // Ignore thin ceiling stains / pipes / wall cladding strips
        if (h < 0.08 && box.min.y > WALL_H - 0.3) return;
        if (box.min.y > minBottom && box.min.y < maxBottom) {
          // Wall-mounted signs/boards/clocks are expected mid-height if thin and against wall
          const thinWall = h < 1.1 && (w > 0.4 || d > 0.4) && Math.min(w, d) < 0.2;
          const wallLight = h < 0.7 && w < 0.5 && d < 0.5 && box.min.y > 0.8;
          if (thinWall || wallLight) return;
          floaters.push({
            bottom: +box.min.y.toFixed(3),
            top: +box.max.y.toFixed(3),
            cx: +((box.min.x + box.max.x) / 2).toFixed(2),
            cz: +((box.min.z + box.max.z) / 2).toFixed(2),
            size: [+w.toFixed(2), +h.toFixed(2), +d.toFixed(2)],
          });
        }
      });
      floaters.sort((a, b) => a.bottom - b.bottom);
      return { count: floaters.length, floaters: floaters.slice(0, 40) };
    },
  };
})();
