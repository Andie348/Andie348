(() => {
  "use strict";

  // Nachtschule — classic FPS + random Flurschule each run.
  // Tiles ≈ 1 m. 0 wall, 1 hall, 2 locker, 3 exit, 4 class, 5 WC, 6 gym.
  const WALL_H = 3.15;
  const EYE = 1.55;
  const BASE_FOV = 68;
  const LOOK_SENS = 0.0022;
  const TOUCH_LOOK = 0.0034;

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

  function newSeed() {
    return ((Math.random() * 0xffffffff) ^ (performance.now() | 0)) >>> 0;
  }

  /** Procedural Flurschule: Mittelkorridor, Klassen, WC, Quergang, Turnhalle, Spinde, EXIT far from spawn. */
  function generateSchool(seed) {
    const rand = mulberry32(seed);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const hallish = new Set([1, 2, 3]);
    const roomTiles = new Set([4, 5, 6]);
    const walk = new Set([1, 2, 3, 4, 5, 6]);

    for (let attempt = 0; attempt < 48; attempt++) {
      const W = 48 + ((rand() * 5) | 0);
      const H = 34 + ((rand() * 4) | 0);
      const map = Array.from({ length: H }, () => Array(W).fill(0));
      const paint = (x0, y0, x1, y1, tile) => {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) continue;
            map[y][x] = tile;
          }
        }
      };

      const hallW = rand() < 0.45 ? 3 : 4;
      const hallY0 = 8 + ((rand() * 5) | 0);
      const hallY1 = hallY0 + hallW - 1;
      const spawnWest = rand() < 0.55;

      paint(1, hallY0, W - 2, hallY1, 1);
      paint(1, hallY0 - 1, 6, hallY1 + 1, 1);
      paint(W - 7, hallY0 - 1, W - 2, hallY1 + 1, 1);

      const spawn = spawnWest
        ? { x: 3.5, y: hallY0 + hallW / 2 }
        : { x: W - 3.5, y: hallY0 + hallW / 2 };

      const rooms = [];
      let x = 2;
      while (x < W - 8) {
        const rw = 6 + ((rand() * 4) | 0);
        if (x + rw >= W - 2) break;
        paint(x, 1, x + rw - 1, hallY0 - 1, 4);
        rooms.push({ side: "n", x0: x, y0: 1, x1: x + rw - 1, y1: hallY0 - 1 });
        x += rw + 1 + ((rand() * 2) | 0);
      }

      const gymTop = hallY1 + 8 + ((rand() * 4) | 0);
      x = 2;
      while (x < W - 10) {
        const rw = 5 + ((rand() * 4) | 0);
        const rh = Math.min(6, gymTop - hallY1 - 3);
        if (rh < 4) break;
        if (x + rw >= W - 3) break;
        paint(x, hallY1 + 1, x + rw - 1, hallY1 + rh, 4);
        rooms.push({ side: "s", x0: x, y0: hallY1 + 1, x1: x + rw - 1, y1: hallY1 + rh });
        x += rw + 1 + ((rand() * 2) | 0);
      }

      const qx = 10 + ((rand() * Math.max(1, W - 24)) | 0);
      const qw = 4 + ((rand() * 2) | 0);
      paint(qx, hallY1, qx + qw - 1, gymTop, 1);

      const gx0 = Math.max(4, qx - 8);
      const gx1 = Math.min(W - 5, qx + qw + 10);
      paint(gx0, gymTop, gx1, H - 3, 6);
      paint(qx, gymTop, qx + qw - 1, gymTop, 1);

      paint(1, hallY1 + 1, 4, hallY1 + 5, 5);
      paint(W - 6, hallY1 + 1, W - 3, hallY1 + 5, 5);

      paint(1, hallY0, W - 2, hallY1, 1);
      paint(1, hallY0 - 1, 6, hallY1 + 1, 1);
      paint(W - 7, hallY0 - 1, W - 2, hallY1 + 1, 1);
      paint(qx, hallY1, qx + qw - 1, gymTop, 1);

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

      const doors = [];
      for (const r of rooms) {
        const mid = (r.x0 + r.x1) >> 1;
        if (r.side === "n") {
          doors.push([mid, hallY0 - 1]);
          if (mid + 1 <= r.x1) doors.push([mid + 1, hallY0 - 1]);
        } else {
          doors.push([mid, hallY1 + 1]);
          if (mid + 1 <= r.x1) doors.push([mid + 1, hallY1 + 1]);
        }
      }
      doors.push([3, hallY1], [3, hallY1 + 1], [W - 4, hallY1], [W - 4, hallY1 + 1]);
      for (let i = 0; i < qw; i++) doors.push([qx + i, gymTop]);
      for (const [dx, dy] of doors) {
        if (dx > 0 && dy > 0 && dx < W - 1 && dy < H - 1) map[dy][dx] = 1;
      }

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

      const lockers = [];
      for (let y = hallY0; y <= hallY1; y++) {
        for (let xx = 3; xx < W - 3; xx++) {
          if (map[y][xx] !== 1) continue;
          const againstN = y === hallY0 && map[y - 1][xx] === 0;
          const againstS = y === hallY1 && map[y + 1][xx] === 0;
          if ((againstN || againstS) && xx % 4 === 0) {
            map[y][xx] = 2;
            lockers.push({ x: xx, y });
          }
        }
      }
      for (let y = hallY1 + 2; y < gymTop; y += 3) {
        for (const side of [qx, qx + qw - 1]) {
          if (map[y]?.[side] === 1) {
            map[y][side] = 2;
            lockers.push({ x: side, y });
          }
        }
      }

      let exit;
      if (spawnWest) {
        paint(W - 5, hallY1, W - 2, hallY1 + 3, 1);
        const ex = W - 3;
        const ey = hallY1 + 2;
        map[ey][ex] = 3;
        map[ey][ex - 1] = 1;
        exit = { x: ex, y: ey };
      } else {
        paint(1, hallY1, 5, hallY1 + 3, 1);
        const ex = 2;
        const ey = hallY1 + 2;
        map[ey][ex] = 3;
        map[ey][ex + 1] = 1;
        exit = { x: ex, y: ey };
      }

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
      if (lockers.length < 8) continue;

      const patrol = [];
      const midY = hallY0 + hallW / 2;
      for (let px = 4; px < W - 4; px += 6) {
        const ty = Math.floor(midY);
        if (hallish.has(map[ty][px]) || map[ty][px] === 2) {
          patrol.push({ x: px + 0.5, y: midY });
        }
      }
      const qcx = qx + qw / 2;
      for (let py = hallY1 + 2; py <= Math.min(gymTop + 2, H - 4); py += 4) {
        const tx = Math.floor(qcx);
        if (walk.has(map[py]?.[tx])) patrol.push({ x: qcx, y: py + 0.5 });
      }
      const gymCx = (gx0 + gx1) / 2;
      if (walk.has(map[Math.min(H - 4, gymTop + 3)]?.[Math.floor(gymCx)])) {
        patrol.push({ x: gymCx, y: gymTop + 3.5 });
        patrol.push({ x: gx0 + 2.5, y: gymTop + 3.5 });
        patrol.push({ x: gx1 - 2.5, y: gymTop + 3.5 });
      }
      if (patrol.length < 5) continue;

      const teacher = spawnWest
        ? { x: W - 8.5, y: midY }
        : { x: 8.5, y: midY };

      const doorwayProps = [];
      for (const [dx, dy] of doors) {
        if (!walk.has(map[dy]?.[dx])) continue;
        const openNS = walk.has(map[dy - 1]?.[dx]) || walk.has(map[dy + 1]?.[dx]);
        const openEW = walk.has(map[dy]?.[dx - 1]) || walk.has(map[dy]?.[dx + 1]);
        const facingX = openEW && !openNS;
        doorwayProps.push([dx + 0.5, dy + 0.5, facingX]);
      }

      const lightSpots = [];
      for (let px = 3; px < W - 3; px += 4) lightSpots.push([px + 0.5, midY]);
      for (let py = hallY1 + 3; py < gymTop; py += 4) lightSpots.push([qcx, py + 0.5]);
      lightSpots.push([gymCx, gymTop + 3.5], [exit.x + 0.5, exit.y + 0.5], [spawn.x, spawn.y]);

      const lookYaw = spawnWest ? -Math.PI / 2 : Math.PI / 2;

      return {
        seed, W, H, map, lockers, exit, spawn, patrol, teacher,
        doorwayProps, lightSpots, lookYaw, hallY0, hallY1, qx, qw, gymTop, midY, gymCx,
      };
    }

    const W = 40;
    const H = 28;
    const map = Array.from({ length: H }, () => Array(W).fill(0));
    for (let y = 10; y <= 13; y++) for (let x = 1; x < W - 1; x++) map[y][x] = 1;
    for (let x = 4; x < W - 4; x += 4) map[10][x] = 2;
    map[12][W - 3] = 3;
    const lockers = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map[y][x] === 2) lockers.push({ x, y });
    return {
      seed, W, H, map, lockers,
      exit: { x: W - 3, y: 12 },
      spawn: { x: 3.5, y: 11.5 },
      patrol: [{ x: 8, y: 11.5 }, { x: 20, y: 11.5 }, { x: 32, y: 11.5 }],
      teacher: { x: 28, y: 11.5 },
      doorwayProps: [],
      lightSpots: [[8, 11.5], [20, 11.5], [32, 11.5]],
      lookYaw: -Math.PI / 2,
      hallY0: 10, hallY1: 13, qx: 15, qw: 4, gymTop: 20, midY: 11.5, gymCx: 20,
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

  const TEACHER_LINE = "raus raus raus ich muss nach abudabi";

  // Classic FPS input — track KeyboardEvent.code only; wipe on blur/unlock/restart
  const pressed = new Set();
  const stick = { x: 0, y: 0, active: false };
  const look = { yaw: level.lookYaw, pitch: -0.1 };
  let muted = false;
  let audioCtx = null;
  let ambienceNode = null;
  let teacherVoice = null;
  let teacherBarkT = 0;
  let running = false;
  let lastTs = 0;
  let flickerT = 0;
  let breathT = 0;
  let nearbyLockerRattle = 0;
  let pointerLocked = false;
  let reduceMotion = false;
  let softHintT = 0;
  let endStickFn = null;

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

  // —— Three.js ——
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x050708, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070b09, 0.018);
  scene.background = new THREE.Color(0x050708);

  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.08, 80);
  camera.rotation.order = "YXZ";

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
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1);
    return tex;
  }

  function noiseRect(ctx, x, y, w, h, a) {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.fillRect(x, y, w, h);
  }

  const texWall = makeCanvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#3a463e";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const x = (Math.random() * s) | 0;
      const y = (Math.random() * s) | 0;
      const g = 48 + ((Math.random() * 28) | 0);
      ctx.fillStyle = `rgba(${g},${g + 8},${g + 4},${0.08 + Math.random() * 0.12})`;
      ctx.fillRect(x, y, 2 + ((Math.random() * 10) | 0), 2 + ((Math.random() * 8) | 0));
    }
    for (let i = 0; i < 3; i++) {
      const x = ((i * 37 + 11) % s);
      ctx.fillStyle = "rgba(20,28,24,0.08)";
      ctx.fillRect(x, s * 0.15, 3, s * 0.7);
    }
    ctx.fillStyle = "rgba(18,22,20,0.18)";
    ctx.fillRect(0, s * 0.72, s, s * 0.28);
  });

  const texFloor = makeCanvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#1a221e";
    ctx.fillRect(0, 0, s, s);
    const tile = s / 4;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const shade = 22 + ((gx + gy) % 2) * 6 + ((Math.random() * 5) | 0);
        ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 2})`;
        ctx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      }
    }
    for (let i = 0; i < 40; i++) {
      noiseRect(ctx, (Math.random() * s) | 0, (Math.random() * s) | 0, 3, 1, 0.15);
    }
    ctx.strokeStyle = "rgba(8,10,9,0.55)";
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

  const texFloorClass = makeCanvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#243028";
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) {
      const shade = 30 + ((y / 8) % 2) * 5;
      ctx.fillStyle = `rgb(${shade + 4},${shade + 10},${shade})`;
      ctx.fillRect(0, y, s, 7);
      ctx.fillStyle = "rgba(10,12,10,0.35)";
      ctx.fillRect(0, y + 6, s, 1);
    }
  });

  const texFloorWC = makeCanvasTexture(64, (ctx, s) => {
    ctx.fillStyle = "#1e2826";
    ctx.fillRect(0, 0, s, s);
    const tile = s / 4;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const shade = 28 + ((gx + gy) % 2) * 8;
        ctx.fillStyle = `rgb(${shade},${shade + 6},${shade + 4})`;
        ctx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      }
    }
    ctx.strokeStyle = "rgba(60,80,75,0.35)";
    ctx.strokeRect(2, 2, s - 4, s - 4);
  });

  const texFloorGym = makeCanvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#2a2418";
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 10) {
      const shade = 38 + ((x / 10) % 2) * 6;
      ctx.fillStyle = `rgb(${shade + 8},${shade},${shade - 6})`;
      ctx.fillRect(x, 0, 9, s);
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(x + 8, 0, 1, s);
    }
    ctx.strokeStyle = "rgba(180,160,90,0.25)";
    ctx.lineWidth = 2;
    ctx.strokeRect(s * 0.15, s * 0.15, s * 0.7, s * 0.7);
  });

  const texCeil = makeCanvasTexture(64, (ctx, s) => {
    ctx.fillStyle = "#141a17";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(255,255,240,${0.015 + Math.random() * 0.03})`;
      ctx.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 4, 3);
    }
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.strokeRect(1, 1, s - 2, s - 2);
  });

  const texLocker = makeCanvasTexture(64, (ctx, s) => {
    const grd = ctx.createLinearGradient(0, 0, s, 0);
    grd.addColorStop(0, "#2e3c48");
    grd.addColorStop(0.45, "#4a5c6a");
    grd.addColorStop(1, "#334450");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(4, 4, s * 0.2, s - 8);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(0, s * 0.48, s, 2);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(10, 10 + i * 5, s - 28, 2);
    }
  });

  const mats = {
    wall: new THREE.MeshLambertMaterial({ map: texWall, color: 0xffffff }),
    wallTrim: new THREE.MeshLambertMaterial({ color: 0x5a4a38 }),
    wainscot: new THREE.MeshLambertMaterial({ color: 0x3a342c }),
    floor: new THREE.MeshLambertMaterial({ map: texFloor, color: 0xffffff }),
    floorClass: new THREE.MeshLambertMaterial({ map: texFloorClass, color: 0xffffff }),
    floorWC: new THREE.MeshLambertMaterial({ map: texFloorWC, color: 0xffffff }),
    floorGym: new THREE.MeshLambertMaterial({ map: texFloorGym, color: 0xffffff }),
    ceil: new THREE.MeshLambertMaterial({ map: texCeil, color: 0xffffff }),
    // Plain body — vent texture only on doors so sides don’t read as front faces
    locker: new THREE.MeshLambertMaterial({ color: 0x3a4a56 }),
    lockerDoor: new THREE.MeshLambertMaterial({ map: texLocker, color: 0xffffff }),
    lockerHandle: new THREE.MeshLambertMaterial({ color: 0xc4a35a, emissive: 0xc4a35a, emissiveIntensity: 0.22 }),
    exitFrame: new THREE.MeshLambertMaterial({ color: 0x1a3020, emissive: 0x3a5a28, emissiveIntensity: 0.55 }),
    exitGlow: new THREE.MeshBasicMaterial({ color: 0xc4a35a }),
    door: new THREE.MeshLambertMaterial({ color: 0x4a3428 }),
    doorFrame: new THREE.MeshLambertMaterial({ color: 0x2a241c }),
    board: new THREE.MeshLambertMaterial({ color: 0x2a3828 }),
    boardFrame: new THREE.MeshLambertMaterial({ color: 0x5a4a30 }),
    propDark: new THREE.MeshLambertMaterial({ color: 0x1c2220 }),
    propMetal: new THREE.MeshLambertMaterial({ color: 0x6a5a48 }),
    windowNight: new THREE.MeshLambertMaterial({
      color: 0x1a2838,
      emissive: 0x6a90b8,
      emissiveIntensity: 0.35,
    }),
    moonGlow: new THREE.MeshBasicMaterial({ color: 0x9bb8d4 }),
    pipe: new THREE.MeshLambertMaterial({ color: 0x4a4540 }),
    ground: new THREE.MeshLambertMaterial({ color: 0x0a0e0c }),
  };

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);

  const lockerMeshes = new Map();
  const exitPulseMeshes = [];
  const hallwayLights = [];
  let teacherMesh = null;
  let teacherMat = null;
  let teacherBubbleVisibleUntil = 0;
  const teacherBubbleWorld = new THREE.Vector3();
  let flashlight = null;
  let ambientLight = null;
  let exitLight = null;
  let worldBuilt = false;

  const boxGeoCache = new Map();
  function boxGeo(w, h, d) {
    const key = `${w}_${h}_${d}`;
    let g = boxGeoCache.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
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

  function teacherCanSeePlayer() {
    const p = state.player;
    const t = state.teacher;
    if (p.hidden) return false;
    const dist = Math.hypot(p.x - t.x, p.y - t.y);
    if (dist > 9.5) return false;
    const angleTo = Math.atan2(p.y - t.y, p.x - t.x);
    let diff = angleTo - t.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const fov = t.mode === "chase" ? 2.5 : 1.65;
    if (Math.abs(diff) > fov / 2 && dist > 2.0) return false;
    return los(t.x, t.y, p.x, p.y);
  }

  function nearestLocker(px, py) {
    let best = null;
    let bestD = 1.15;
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

  function nearExit(px, py) {
    return Math.hypot(px - (EXIT.x + 0.5), py - (EXIT.y + 0.5)) < 1.15;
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
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1);
    teacherMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), teacherMat);
    plane.position.set(0, 1.22, 0);
    g.add(plane);

    const eyeLight = new THREE.PointLight(0xff2208, 12, 6.5, 2);
    eyeLight.position.set(0, 1.45, 0.35);
    g.add(eyeLight);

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
      if (isSolid(tx + o.bx, ty + o.by)) score += 4;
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
    const nudge = 0.36;
    g.position.set(c.x + face.bx * nudge, 0, c.z + face.by * nudge);
    g.rotation.y = face.rot;
    addBox(g, mats.locker, 0.92, 2.25, 0.3, 0, 1.125, -0.04);
    const door = addBox(g, mats.lockerDoor, 0.28, 2.05, 0.05, -0.28, 1.12, 0.13);
    addBox(g, mats.lockerDoor, 0.28, 2.05, 0.05, 0, 1.12, 0.13);
    addBox(g, mats.lockerDoor, 0.28, 2.05, 0.05, 0.28, 1.12, 0.13);
    addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, -0.18, 1.1, 0.19);
    addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, 0.1, 1.1, 0.19);
    addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, 0.38, 1.1, 0.19);
    for (let col = -1; col <= 1; col++) {
      for (let i = 0; i < 3; i++) {
        addBox(g, mats.wallTrim, 0.2, 0.025, 0.03, col * 0.28, 1.85 - i * 0.07, 0.16);
      }
    }
    addBox(g, mats.propMetal, 0.16, 0.08, 0.02, 0, 1.95, 0.17);
    g.userData = { door, baseX: g.position.x, baseZ: g.position.z, tx, ty, face };
    return g;
  }

  function addDoorway(parent, x, z, facingX) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    if (facingX) {
      addBox(g, mats.doorFrame, 0.14, 2.45, 0.95, 0, 1.22, 0);
      addBox(g, mats.door, 0.06, 2.15, 0.75, 0.04, 1.12, -0.05);
      addBox(g, mats.lockerHandle, 0.04, 0.04, 0.04, 0.1, 1.05, 0.28);
    } else {
      addBox(g, mats.doorFrame, 0.95, 2.45, 0.14, 0, 1.22, 0);
      addBox(g, mats.door, 0.75, 2.15, 0.06, -0.05, 1.12, 0.04);
      addBox(g, mats.lockerHandle, 0.04, 0.04, 0.04, 0.28, 1.05, 0.1);
    }
    parent.add(g);
  }

  function addNoticeBoard(parent, x, y, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    addBox(g, mats.boardFrame, 0.85, 0.55, 0.04, 0, 0, 0);
    addBox(g, mats.board, 0.75, 0.45, 0.03, 0, 0, 0.02);
    addBox(g, mats.exitGlow, 0.12, 0.16, 0.01, -0.2, 0.05, 0.04);
    addBox(g, mats.propMetal, 0.14, 0.1, 0.01, 0.12, -0.05, 0.04);
    parent.add(g);
  }

  function addTrashCan(parent, x, z) {
    addBox(parent, mats.propDark, 0.28, 0.42, 0.28, x, 0.21, z);
    addBox(parent, mats.propMetal, 0.3, 0.04, 0.3, x, 0.42, z);
  }

  function addFireExt(parent, x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 1.1, z);
    g.rotation.y = rotY;
    addBox(g, mats.exitFrame, 0.14, 0.45, 0.14, 0, 0, 0);
    addBox(g, mats.propMetal, 0.06, 0.08, 0.06, 0, 0.28, 0.04);
    parent.add(g);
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
    hallwayLights.length = 0;
    exitLight = null;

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
          const nearWalk =
            walkable(x + 1, y) || walkable(x - 1, y) || walkable(x, y + 1) || walkable(x, y - 1);
          const onRim = x === 0 || y === 0 || x === W - 1 || y === H - 1;
          if (nearWalk && onRim && ((x + y) % 4 === 0)) {
            let wx = cx;
            let wz = cz;
            if (x === 0) wx = cx + 0.52;
            else if (x === W - 1) wx = cx - 0.52;
            if (y === 0) wz = cz + 0.52;
            else if (y === H - 1) wz = cz - 0.52;
            if (x === 0 || x === W - 1) {
              addBox(worldRoot, mats.windowNight, 0.04, 0.75, 0.55, wx, 1.9, cz);
              addBox(worldRoot, mats.moonGlow, 0.02, 0.55, 0.4, wx + (x === 0 ? 0.02 : -0.02), 1.9, cz);
            } else {
              addBox(worldRoot, mats.windowNight, 0.55, 0.75, 0.04, cx, 1.9, wz);
              addBox(worldRoot, mats.moonGlow, 0.4, 0.55, 0.02, cx, 1.9, wz + (y === 0 ? 0.02 : -0.02));
            }
          }
          continue;
        }

        // No per-tile wainscot stubs — those read as random mini-walls at edges.
        // Solid merged walls already form the corridor shell.

        if (tile === 2) {
          const L = buildLocker(x, y);
          worldRoot.add(L);
          lockerMeshes.set(`${x},${y}`, L);
        }

        if (tile === 3) {
          // Local exit marker only — no corridor compass / path beacons
          addBox(worldRoot, mats.exitFrame, 0.95, 2.4, 0.22, cx, 1.2, cz);
          const bar = addBox(worldRoot, mats.exitGlow, 0.55, 0.08, 0.05, cx, 1.95, cz + 0.12);
          exitPulseMeshes.push(bar);
          addBox(worldRoot, mats.exitGlow, 0.5, 0.04, 0.04, cx, 1.65, cz + 0.12);
          addBox(worldRoot, mats.exitGlow, 0.08, 0.35, 0.04, cx - 0.22, 1.55, cz + 0.12);
          addBox(worldRoot, mats.exitGlow, 0.08, 0.35, 0.04, cx + 0.22, 1.55, cz + 0.12);
          exitLight = new THREE.PointLight(0xc4a35a, 28, 7.5, 2);
          exitLight.position.set(cx, 2.3, cz);
          worldRoot.add(exitLight);
        }

        if (tile === 4 && ((x + y * 3) % 5 === 0)) {
          addBox(worldRoot, mats.door, 0.55, 0.06, 0.35, cx, 0.72, cz);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx - 0.2, 0.35, cz - 0.12);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx + 0.2, 0.35, cz - 0.12);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx - 0.2, 0.35, cz + 0.12);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx + 0.2, 0.35, cz + 0.12);
        }

        if (tile === 5 && ((x + y) % 3 === 0)) {
          addBox(worldRoot, mats.propDark, 0.45, 1.35, 0.12, cx, 0.7, cz);
          addBox(worldRoot, mats.propMetal, 0.12, 0.08, 0.12, cx + 0.18, 0.9, cz + 0.1);
        }

        if (tile === 6 && ((x + y * 2) % 7 === 0)) {
          addBox(worldRoot, mats.wallTrim, 0.9, 0.35, 0.35, cx, 0.2, cz);
        }
      }
    }

    // Doorframes from generated door punches
    for (const [dx, dz, facingX] of level.doorwayProps) {
      if (!solidAt(dx, dz)) addDoorway(worldRoot, dx, dz, facingX);
    }

    // Sparse props along the Hauptflur (no EXIT compass / path beacons)
    const midY = level.midY;
    const boards = [
      [W * 0.22, level.hallY0 - 0.15, Math.PI],
      [W * 0.48, level.hallY0 - 0.15, Math.PI],
      [W * 0.7, level.hallY1 + 0.15, 0],
      [level.qx - 0.15, (level.hallY1 + level.gymTop) / 2, Math.PI / 2],
    ];
    for (const [bx, bz, rot] of boards) {
      if (!solidAt(bx, bz)) addNoticeBoard(worldRoot, bx, 1.7, bz, rot);
    }
    if (!solidAt(SPAWN.x, SPAWN.y - 1.2)) addTrashCan(worldRoot, SPAWN.x - 0.8, SPAWN.y - 1.1);
    if (!solidAt(level.qx + 1, level.gymTop - 1)) addTrashCan(worldRoot, level.qx + 1.2, level.gymTop - 1.2);
    addFireExt(worldRoot, Math.min(W - 4, SPAWN.x + 4), level.hallY0 - 0.35, Math.PI);
    addFireExt(worldRoot, level.qx + level.qw / 2, level.hallY1 + 0.35, 0);

    // Decorative wall Spinde along flur edges
    for (let x = 8; x < W - 8; x += 9) {
      const nZ = level.hallY0 - 0.28;
      const sZ = level.hallY1 + 0.28;
      for (const [lz, rot] of [[nZ, 0], [sZ, Math.PI]]) {
        if (solidAt(x + 0.5, midY)) continue;
        const g = new THREE.Group();
        g.position.set(x + 0.5, 0, lz);
        g.rotation.y = rot;
        addBox(g, mats.locker, 0.95, 2.15, 0.18, 0, 1.08, -0.02);
        addBox(g, mats.lockerDoor, 0.28, 1.95, 0.04, -0.3, 1.08, 0.1);
        addBox(g, mats.lockerDoor, 0.28, 1.95, 0.04, 0, 1.08, 0.1);
        addBox(g, mats.lockerDoor, 0.28, 1.95, 0.04, 0.3, 1.08, 0.1);
        addBox(g, mats.lockerHandle, 0.03, 0.08, 0.04, -0.2, 1.05, 0.14);
        addBox(g, mats.lockerHandle, 0.03, 0.08, 0.04, 0.1, 1.05, 0.14);
        addBox(g, mats.lockerHandle, 0.03, 0.08, 0.04, 0.4, 1.05, 0.14);
        worldRoot.add(g);
      }
    }

    for (let x = 6; x < W - 6; x += 5) {
      addBox(worldRoot, mats.pipe, 3.2, 0.07, 0.07, x + 0.5, WALL_H - 0.25, midY);
    }
    for (let z = level.gymTop + 1; z < H - 4; z += 3) {
      addBox(worldRoot, mats.pipe, 8.0, 0.07, 0.07, level.gymCx, WALL_H - 0.25, z);
    }

    for (const [lx, lz] of level.lightSpots) {
      if (solidAt(lx, lz)) continue;
      const pl = new THREE.PointLight(0xd8c090, 18, 11, 2);
      pl.position.set(lx, 2.65, lz);
      worldRoot.add(pl);
      hallwayLights.push(pl);
      addBox(worldRoot, mats.propMetal, 0.7, 0.05, 0.28, lx, WALL_H - 0.2, lz);
      addBox(worldRoot, mats.wallTrim, 0.5, 0.06, 0.16, lx, WALL_H - 0.28, lz);
    }

    const moon = new THREE.DirectionalLight(0x8aa8c8, 0.32);
    moon.position.set(-6, 8, -3);
    worldRoot.add(moon);

    teacherMesh = buildTeacher();
    worldRoot.add(teacherMesh);

    ambientLight = new THREE.AmbientLight(0x3a4840, 0.7);
    worldRoot.add(ambientLight);
    const hemi = new THREE.HemisphereLight(0x4a5a58, 0x0a0c0a, 0.5);
    worldRoot.add(hemi);

    if (flashlight) {
      camera.remove(flashlight);
      if (flashlight.target) camera.remove(flashlight.target);
    }
    flashlight = new THREE.SpotLight(0xfff2d8, 48, 22, Math.PI / 3.8, 0.42, 1.2);
    flashlight.position.set(0.12, -0.08, 0.05);
    camera.add(flashlight);
    flashlight.target.position.set(0, 0, -1);
    camera.add(flashlight.target);
    scene.add(camera);

    worldBuilt = true;
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (w < 2 || h < 2) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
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

  function showTeacherBubble(ms) {
    if (!teacherBubble) return;
    teacherBubble.hidden = false;
    teacherBubble.classList.add("is-speaking");
    teacherBubble.classList.toggle("is-muted", muted);
    teacherBubbleVisibleUntil = performance.now() + (ms || 3200);
  }

  function barkRaus() {
    if (!running) return;
    // Bubble always (dims when muted); audio only when unmuted
    showTeacherBubble(3800);

    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;

    // Harsh layered blurt under the spoken line
    const t0 = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const nGain = audioCtx.createGain();
    const filt = audioCtx.createBiquadFilter();
    o.type = "square";
    o.frequency.setValueAtTime(175, t0);
    o.frequency.exponentialRampToValueAtTime(72, t0 + 0.55);
    filt.type = "bandpass";
    filt.frequency.value = 640;
    filt.Q.value = 2.8;
    nGain.gain.setValueAtTime(0.0001, t0);
    nGain.gain.exponentialRampToValueAtTime(0.065, t0 + 0.04);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    o.connect(filt);
    filt.connect(nGain);
    nGain.connect(audioCtx.destination);
    o.start(t0);
    o.stop(t0 + 0.75);

    try {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(TEACHER_LINE);
        u.lang = "de-DE";
        u.rate = 0.95;
        u.pitch = 0.35;
        u.volume = 0.95;
        window.speechSynthesis.speak(u);
      }
    } catch (_) { /* ignore */ }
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

    if (nearExit(p.x, p.y)) {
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
    setTeacherVoiceLevel(0.0001);
    hideTeacherBubble();
    try { window.speechSynthesis?.cancel(); } catch (_) { /* ignore */ }
    beep(70, 0.45, 0.08);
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
    hideTeacherBubble();
    try { window.speechSynthesis?.cancel(); } catch (_) { /* ignore */ }
    beep(320, 0.15, 0.05);
    setTimeout(() => beep(420, 0.2, 0.05), 120);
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

  function resetGame() {
    clearInputState();
    // New random school every start / restart
    applyLevel(generateSchool(newSeed()));
    buildWorld();
    resize();

    state.player.x = SPAWN.x;
    state.player.y = SPAWN.y;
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
    teacherBarkT = 0.55;
    teacherBubbleVisibleUntil = 0;
    if (teacherBubble) {
      teacherBubble.hidden = true;
      teacherBubble.classList.remove("is-speaking", "is-muted");
    }
    look.yaw = level.lookYaw;
    look.pitch = -0.1;
    hintEl.textContent = "Finde den Ausgang. Spinde: E · Lehrer meiden";
    tensionEl.textContent = "";
    root.style.setProperty("--chase-vignette", "0");
    lockerSlats.hidden = true;
    winScreen.hidden = true;
    loseScreen.hidden = true;
    startScreen.hidden = true;
    playScreen.hidden = false;
    running = true;
    lastTs = 0;
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    setTeacherVoiceLevel(0.028);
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
    const sees = teacherCanSeePlayer();

    if (sees) {
      t.mode = "chase";
      t.lastSeen = { x: p.x, y: p.y };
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

    const exitDist = Math.hypot(p.x - (EXIT.x + 0.5), p.y - (EXIT.y + 0.5));
    softHintT += dt;

    if (nearExit(p.x, p.y)) {
      state.prompt = "Ausgang — E / Interagieren";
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

    // Continuous teacher vocal; louder when close / chasing
    const voiceBase = 0.022 + state.tension * 0.05;
    const nearBoost = Math.max(0, 1 - dist / 14) * 0.03;
    setTeacherVoiceLevel(voiceBase + nearBoost);

    teacherBarkT -= dt;
    if (teacherBarkT <= 0) {
      teacherBarkT = t.mode === "chase" ? 2.2 + Math.random() * 0.8 : 3.4 + Math.random() * 1.4;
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
    let f = 0;
    const pulse = Math.sin(flickerT * 1.7) * 0.5 + 0.5;
    if (Math.random() < 0.035 + state.tension * 0.05) f = 0.55 + Math.random() * 0.45;
    else f = 0.08 + pulse * 0.12 + state.tension * 0.15;
    root.style.setProperty("--flicker-opacity", String(f * 0.55));

    const b = 1 + Math.sin(breathT * 0.7) * 0.018 + state.tension * 0.02;
    root.style.setProperty("--breath-scale", String(b));

    if (nearbyLockerRattle > 0) nearbyLockerRattle -= dt;

    if (!reduceMotion) {
      const fov = BASE_FOV + state.tension * 8 + Math.sin(breathT * 1.4) * (0.6 + state.tension * 1.2);
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }

    const flick = (Math.random() < 0.04 + state.tension * 0.06)
      ? 7 + Math.random() * 10
      : 18 + pulse * 8;
    for (const pl of hallwayLights) {
      pl.intensity = flick * (1 + state.tension * 0.2);
    }
    if (flashlight) {
      flashlight.intensity = state.player.hidden ? 8 : (42 + state.tension * 12);
      flashlight.angle = state.player.hidden ? Math.PI / 9 : Math.PI / 3.8;
    }
    if (exitLight) {
      exitLight.intensity = 28 + Math.sin(breathT * 2.2) * 12;
    }
    if (ambientLight) {
      ambientLight.intensity = 0.55 + (1 - state.tension) * 0.22;
    }
    const exitPulse = 0.75 + Math.sin(breathT * 2.8) * 0.35;
    for (const m of exitPulseMeshes) {
      m.scale.set(1, exitPulse, 1);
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

    for (const [, mesh] of lockerMeshes) {
      const { tx, ty, door } = mesh.userData;
      let rattle = 0;
      if (nearbyLockerRattle > 0) {
        const nearTeacher = Math.hypot(t.x - (tx + 0.5), t.y - (ty + 0.5)) < 1.6;
        const isPlayer = p.locker && p.locker.x === tx && p.locker.y === ty;
        if (nearTeacher || isPlayer) {
          rattle = Math.sin(performance.now() / 35) * 0.012;
        }
      }
      if (door) door.position.x = -0.28 + rattle;
      // Nudge Spind when Lehrer is close — readable “use me” under pressure
      const urg = Math.max(0, 1 - Math.hypot(t.x - (tx + 0.5), t.y - (ty + 0.5)) / 5.5);
      if (urg > 0.4) {
        mesh.position.y = Math.sin(performance.now() / 90) * 0.012 * urg;
      } else {
        mesh.position.y = 0;
      }
    }

    void dt;
  }

  function frame(ts) {
    if (!running) return;
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    dt = Math.min(0.05, dt);

    updatePlayer(dt);
    updateTeacher(dt);
    if (!running) return;
    updateTension(dt);
    updateAtmosphere(dt);
    syncMeshes(dt);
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

  document.getElementById("startBtn").addEventListener("click", () => {
    resetGame();
  });
  document.getElementById("winAgain").addEventListener("click", resetGame);
  document.getElementById("loseAgain").addEventListener("click", resetGame);

  const howBtn = document.getElementById("howBtn");
  const howPanel = document.getElementById("howPanel");
  howBtn.addEventListener("click", () => {
    const open = howPanel.hidden;
    howPanel.hidden = !open;
    howBtn.setAttribute("aria-expanded", String(open));
  });

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.textContent = muted ? "✕♪" : "♪";
    if (teacherBubble) teacherBubble.classList.toggle("is-muted", muted);
    if (muted) {
      if (ambienceNode && audioCtx) ambienceNode.gain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
      setTeacherVoiceLevel(0.0001);
      try { window.speechSynthesis?.cancel(); } catch (_) { /* ignore */ }
    } else {
      ensureAudio();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
      setAmbience(state.tension);
      if (running) setTeacherVoiceLevel(0.028 + state.tension * 0.04);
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

  function heroLoop(ts) {
    if (!startScreen || startScreen.hidden) return;
    const t = ts / 1000;
    const f = 0.1 + (Math.sin(t * 2.1) * 0.5 + 0.5) * 0.12 + (Math.random() < 0.02 ? 0.4 : 0);
    root.style.setProperty("--flicker-opacity", String(f));
    root.style.setProperty("--breath-scale", String(1 + Math.sin(t * 0.65) * 0.02));
    requestAnimationFrame(heroLoop);
  }
  requestAnimationFrame(heroLoop);

  document.getElementById("startBtn").focus();

  // Demo / QA helpers (no gameplay effect unless called)
  window.__nachtschule = {
    start: resetGame,
    clearInput: clearInputState,
    seed: () => level?.seed,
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
      return { px: p.x, py: p.y, yaw: look.yaw, seed: level.seed };
    },
    poseSpinde() {
      if (!running) resetGame();
      const L = LOCKERS[Math.floor(LOCKERS.length / 2)] || LOCKERS[0];
      const p = state.player;
      if (!L) return null;
      p.x = L.x + 0.5;
      p.y = level.midY;
      p.hidden = false;
      p.locker = null;
      look.yaw = L.y <= level.hallY0 ? Math.PI : 0;
      look.pitch = -0.08;
      state.teacher.x = level.teacher.x;
      state.teacher.y = level.teacher.y;
      state.teacher.mode = "patrol";
      p.stamina = 0.7;
      syncStaminaUI();
      return { px: p.x, py: p.y, yaw: look.yaw, locker: L };
    },
    poseGym() {
      if (!running) resetGame();
      const p = state.player;
      p.x = level.qx + level.qw / 2;
      p.y = level.gymTop - 1.5;
      p.hidden = false;
      look.yaw = Math.PI;
      look.pitch = -0.08;
      state.teacher.x = level.teacher.x;
      state.teacher.y = level.teacher.y;
      state.teacher.mode = "patrol";
      hideTeacherBubble();
      return { px: p.x, py: p.y, yaw: look.yaw };
    },
    poseNearExit() {
      if (!running) resetGame();
      const p = state.player;
      p.x = EXIT.x + 0.5;
      p.y = EXIT.y + 0.5;
      look.yaw = level.lookYaw;
      look.pitch = -0.05;
      state.teacher.x = SPAWN.x;
      state.teacher.y = SPAWN.y;
      return { px: p.x, py: p.y, exit: { ...EXIT } };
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
        map: { W, H, exit: { ...EXIT }, spawn: { ...SPAWN }, lockers: LOCKERS.length },
      };
    },
  };
})();
