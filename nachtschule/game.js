(() => {
  "use strict";

  const W = 24;
  const H = 16;
  const WALL_H = 2.95;
  const EYE = 1.55;
  const BASE_FOV = 68;
  const LOOK_SENS = 0.0022;
  const TOUCH_LOOK = 0.0034;

  // 0 wall, 1 floor, 2 locker, 3 exit, 4 classroom
  // Main Gänge are 3 tiles wide (clearly open vs the old 1-tile pinch).
  const MAP = [
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,4,4,4,4,0,1,1,1,1,1,1,1,1,1,1,1,1,0,4,4,4,4,0],
    [0,4,4,4,4,0,1,0,0,2,0,0,0,0,2,0,0,1,0,4,4,4,4,0],
    [0,4,4,4,4,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,4,4,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,1,0,2,0,0,1,1,0,4,4,4,4,4,4,0,1,1,0,0,2,0,1,0],
    [0,1,0,1,1,1,1,1,0,4,4,4,4,4,4,0,1,1,1,1,1,0,1,0],
    [0,1,0,1,0,0,1,1,0,4,4,4,4,4,4,0,1,1,0,0,1,0,1,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,1,0,0,2,0,1,1,1,1,1,1,1,1,1,1,1,1,0,2,0,0,1,0],
    [0,4,4,4,4,1,1,1,1,1,2,1,1,2,1,1,1,1,1,4,4,4,3,0],
    [0,4,4,4,4,0,1,1,1,1,1,1,1,1,1,1,1,1,0,4,4,4,4,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  ];

  const LOCKERS = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (MAP[y][x] === 2) LOCKERS.push({ x, y });
    }
  }

  const EXIT = { x: 22, y: 13 };
  // Center of the 3-tile main Gang (rows 4–6 → z 4..7)
  const SPAWN = { x: 2.5, y: 5.5 };

  const PATROL = [
    { x: 6.5, y: 5.5 },
    { x: 17.5, y: 5.5 },
    { x: 17.5, y: 11.0 },
    { x: 6.5, y: 11.0 },
    { x: 11.5, y: 11.0 },
    { x: 11.5, y: 3.5 },
  ];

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
  const root = document.documentElement;

  const keys = Object.create(null);
  const stick = { x: 0, y: 0, active: false };
  const look = { yaw: 0, pitch: 0 };
  let muted = false;
  let audioCtx = null;
  let ambienceNode = null;
  let running = false;
  let lastTs = 0;
  let flickerT = 0;
  let breathT = 0;
  let nearbyLockerRattle = 0;
  let pointerLocked = false;
  let reduceMotion = false;

  try {
    reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (_) { /* ignore */ }

  const state = {
    player: {
      x: SPAWN.x,
      y: SPAWN.y,
      r: 0.26,
      speed: 2.55,
      hidden: false,
      locker: null,
      hideStill: 0,
    },
    teacher: {
      x: 17.5,
      y: 11.0,
      r: 0.34,
      speed: 1.85,
      chaseSpeed: 2.85,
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
  scene.fog = new THREE.FogExp2(0x070b09, 0.024);
  scene.background = new THREE.Color(0x050708);

  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.08, 52);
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
    // plaster mottling
    for (let i = 0; i < 90; i++) {
      const x = (Math.random() * s) | 0;
      const y = (Math.random() * s) | 0;
      const g = 48 + ((Math.random() * 28) | 0);
      ctx.fillStyle = `rgba(${g},${g + 8},${g + 4},${0.08 + Math.random() * 0.12})`;
      ctx.fillRect(x, y, 2 + ((Math.random() * 10) | 0), 2 + ((Math.random() * 8) | 0));
    }
    // faint water stains (sparse — avoid loud stripe look)
    for (let i = 0; i < 3; i++) {
      const x = ((i * 37 + 11) % s);
      ctx.fillStyle = "rgba(20,28,24,0.08)";
      ctx.fillRect(x, s * 0.15, 3, s * 0.7);
    }
    // scuffs near bottom band
    ctx.fillStyle = "rgba(18,22,20,0.18)";
    ctx.fillRect(0, s * 0.72, s, s * 0.28);
  });
  texWall.repeat.set(1, 1);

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
    // linoleum wear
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
  texFloor.repeat.set(1, 1);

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
    ceil: new THREE.MeshLambertMaterial({ map: texCeil, color: 0xffffff }),
    locker: new THREE.MeshLambertMaterial({ map: texLocker, color: 0xffffff }),
    lockerDoor: new THREE.MeshLambertMaterial({ color: 0x4a5c6a }),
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
    teacherBody: new THREE.MeshLambertMaterial({ color: 0x1a1010 }),
    teacherCoat: new THREE.MeshLambertMaterial({ color: 0x2a1616 }),
    teacherHead: new THREE.MeshLambertMaterial({ color: 0x3a2420 }),
    teacherEye: new THREE.MeshBasicMaterial({ color: 0xe8e4dc }),
  };

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);

  const lockerMeshes = new Map();
  const hallwayLights = [];
  let teacherMesh = null;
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
    return t === 1 || t === 2 || t === 3 || t === 4;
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
    if (dist > 7.2) return false;
    const angleTo = Math.atan2(p.y - t.y, p.x - t.x);
    let diff = angleTo - t.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const fov = t.mode === "chase" ? 2.4 : 1.55;
    if (Math.abs(diff) > fov / 2 && dist > 1.8) return false;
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
    return Math.hypot(px - (EXIT.x + 0.5), py - (EXIT.y + 0.5)) < 1.1;
  }

  function addBox(parent, mat, w, h, d, x, y, z) {
    const mesh = new THREE.Mesh(boxGeo(w, h, d), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function buildTeacher() {
    const g = new THREE.Group();
    addBox(g, mats.teacherCoat, 0.52, 1.15, 0.34, 0, 0.95, 0);
    addBox(g, mats.teacherBody, 0.38, 0.55, 0.28, 0, 1.55, 0);
    addBox(g, mats.teacherHead, 0.32, 0.34, 0.3, 0, 2.05, 0.02);
    const eyeL = addBox(g, mats.teacherEye, 0.06, 0.05, 0.04, -0.08, 2.08, 0.16);
    const eyeR = addBox(g, mats.teacherEye, 0.06, 0.05, 0.04, 0.08, 2.08, 0.16);
    addBox(g, mats.teacherCoat, 0.14, 0.85, 0.14, -0.22, 0.55, 0);
    addBox(g, mats.teacherCoat, 0.14, 0.85, 0.14, 0.22, 0.55, 0);
    const eyeLight = new THREE.PointLight(0xffcc88, 6, 4.5, 2);
    eyeLight.position.set(0, 2.05, 0.2);
    g.add(eyeLight);
    g.userData = { eyeLight, eyeL, eyeR };
    return g;
  }

  function buildLocker(tx, ty) {
    const g = new THREE.Group();
    const c = tileCenter(tx, ty);
    g.position.set(c.x, 0, c.z);
    // bank of three thin lockers for denser school look
    addBox(g, mats.locker, 0.9, 2.25, 0.52, 0, 1.125, -0.05);
    const door = addBox(g, mats.lockerDoor, 0.28, 2.05, 0.05, -0.28, 1.12, 0.24);
    addBox(g, mats.lockerDoor, 0.28, 2.05, 0.05, 0, 1.12, 0.24);
    addBox(g, mats.lockerDoor, 0.28, 2.05, 0.05, 0.28, 1.12, 0.24);
    addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, -0.18, 1.1, 0.3);
    addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, 0.1, 1.1, 0.3);
    addBox(g, mats.lockerHandle, 0.03, 0.1, 0.05, 0.38, 1.1, 0.3);
    for (let col = -1; col <= 1; col++) {
      for (let i = 0; i < 3; i++) {
        addBox(g, mats.wallTrim, 0.2, 0.025, 0.03, col * 0.28, 1.85 - i * 0.07, 0.27);
      }
    }
    // number plate
    addBox(g, mats.propMetal, 0.16, 0.08, 0.02, 0, 1.95, 0.28);
    g.userData = { door, baseX: c.x, baseZ: c.z, tx, ty };
    return g;
  }

  function addDoorway(parent, x, z, facingX) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    if (facingX) {
      addBox(g, mats.doorFrame, 0.14, 2.35, 0.9, 0, 1.175, 0);
      addBox(g, mats.door, 0.06, 2.1, 0.72, 0.04, 1.1, -0.05);
      addBox(g, mats.lockerHandle, 0.04, 0.04, 0.04, 0.1, 1.05, 0.28);
    } else {
      addBox(g, mats.doorFrame, 0.9, 2.35, 0.14, 0, 1.175, 0);
      addBox(g, mats.door, 0.72, 2.1, 0.06, -0.05, 1.1, 0.04);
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

  function buildWorld() {
    while (worldRoot.children.length) {
      const ch = worldRoot.children[0];
      worldRoot.remove(ch);
    }
    lockerMeshes.clear();
    hallwayLights.length = 0;
    exitLight = null;

    const floorGeo = new THREE.PlaneGeometry(1, 1);
    const ceilGeo = new THREE.PlaneGeometry(1, 1);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const tile = MAP[y][x];
        const cx = x + 0.5;
        const cz = y + 0.5;

        if (tile === 0) {
          addBox(worldRoot, mats.wall, 1.02, WALL_H, 1.02, cx, WALL_H / 2, cz);
          // outer moonlight windows on perimeter wall faces toward walkable
          const nearWalk =
            walkable(x + 1, y) || walkable(x - 1, y) || walkable(x, y + 1) || walkable(x, y - 1);
          const onRim = x === 0 || y === 0 || x === W - 1 || y === H - 1;
          if (nearWalk && onRim && ((x + y) % 3 === 0)) {
            let wx = cx;
            let wz = cz;
            if (x === 0) wx = cx + 0.52;
            else if (x === W - 1) wx = cx - 0.52;
            if (y === 0) wz = cz + 0.52;
            else if (y === H - 1) wz = cz - 0.52;
            if (x === 0 || x === W - 1) {
              addBox(worldRoot, mats.windowNight, 0.04, 0.7, 0.55, wx, 1.85, cz);
              addBox(worldRoot, mats.moonGlow, 0.02, 0.55, 0.4, wx + (x === 0 ? 0.02 : -0.02), 1.85, cz);
            } else {
              addBox(worldRoot, mats.windowNight, 0.55, 0.7, 0.04, cx, 1.85, wz);
              addBox(worldRoot, mats.moonGlow, 0.4, 0.55, 0.02, cx, 1.85, wz + (y === 0 ? 0.02 : -0.02));
            }
          }
          continue;
        }

        const floor = new THREE.Mesh(floorGeo, tile === 4 ? mats.floorClass : mats.floor);
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(cx, 0, cz);
        worldRoot.add(floor);

        const ceil = new THREE.Mesh(ceilGeo, mats.ceil);
        ceil.rotation.x = Math.PI / 2;
        ceil.position.set(cx, WALL_H, cz);
        worldRoot.add(ceil);

        // wainscot / baseboard where a wall neighbors this floor tile
        const neighbors = [
          [1, 0, 0.48, 0, 0.96, 0.08, 0.12],
          [-1, 0, -0.48, 0, 0.96, 0.08, 0.12],
          [0, 1, 0, 0.48, 0.12, 0.08, 0.96],
          [0, -1, 0, -0.48, 0.12, 0.08, 0.96],
        ];
        for (const [dx, dy, ox, oz, bw, bh, bd] of neighbors) {
          if (!walkable(x + dx, y + dy) && (MAP[y + dy]?.[x + dx] === 0)) {
            // single baseboard strip (avoid floating mid-wall rails)
            addBox(worldRoot, mats.wainscot, bw, 0.55, bd, cx + ox, 0.28, cz + oz);
            addBox(worldRoot, mats.wallTrim, bw * 0.98, 0.04, bd * 0.98, cx + ox, 0.56, cz + oz);
          }
        }

        if (tile === 2) {
          const L = buildLocker(x, y);
          worldRoot.add(L);
          lockerMeshes.set(`${x},${y}`, L);
        }

        if (tile === 3) {
          addBox(worldRoot, mats.exitFrame, 0.95, 2.3, 0.2, cx, 1.15, cz);
          const bar = addBox(worldRoot, mats.exitGlow, 0.55, 0.08, 0.05, cx, 1.9, cz + 0.12);
          bar.userData.exitPulse = true;
          addBox(worldRoot, mats.exitGlow, 0.5, 0.04, 0.04, cx, 1.6, cz + 0.12);
          addBox(worldRoot, mats.exitGlow, 0.08, 0.35, 0.04, cx - 0.22, 1.55, cz + 0.12);
          addBox(worldRoot, mats.exitGlow, 0.08, 0.35, 0.04, cx + 0.22, 1.55, cz + 0.12);
          exitLight = new THREE.PointLight(0xc4a35a, 30, 9, 2);
          exitLight.position.set(cx, 2.2, cz);
          worldRoot.add(exitLight);
        }

        // classroom desks (sparse, only some tiles)
        if (tile === 4 && ((x + y * 3) % 5 === 0)) {
          addBox(worldRoot, mats.door, 0.55, 0.06, 0.35, cx, 0.72, cz);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx - 0.2, 0.35, cz - 0.12);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx + 0.2, 0.35, cz - 0.12);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx - 0.2, 0.35, cz + 0.12);
          addBox(worldRoot, mats.propDark, 0.05, 0.7, 0.05, cx + 0.2, 0.35, cz + 0.12);
        }
      }
    }

    // Doorways into classrooms / hall junctions
    addDoorway(worldRoot, 5.5, 3.5, true);
    addDoorway(worldRoot, 18.5, 3.5, true);
    addDoorway(worldRoot, 5.5, 13.5, true);
    addDoorway(worldRoot, 18.5, 13.5, true);
    addDoorway(worldRoot, 8.5, 7.5, false);
    addDoorway(worldRoot, 15.5, 7.5, false);

    // Notice boards at eye height on corridor walls (readable from spawn look)
    addNoticeBoard(worldRoot, 4.5, 1.65, 6.95, Math.PI);
    addNoticeBoard(worldRoot, 12.5, 1.65, 6.95, Math.PI);
    addNoticeBoard(worldRoot, 19.5, 1.65, 10.05, 0);
    addNoticeBoard(worldRoot, 8.05, 1.65, 8.5, -Math.PI / 2);

    addTrashCan(worldRoot, 3.35, 4.45);
    addTrashCan(worldRoot, 20.7, 5.5);
    addTrashCan(worldRoot, 7.25, 11.0);
    addFireExt(worldRoot, 6.2, 6.85, Math.PI);
    addFireExt(worldRoot, 16.8, 10.15, 0);

    // Decorative locker banks flush to corridor walls (thin depth — don't eat Gang width)
    const decoLockers = [
      // south face of upper 3-wide Gang (against row-7 walls, z≈7)
      [5.5, 6.92, Math.PI], [9.5, 6.92, Math.PI], [14.5, 6.92, Math.PI], [18.5, 6.92, Math.PI],
      // north face of lower 3-wide Gang (against row-9 walls, z≈10)
      [5.5, 10.08, 0], [10.5, 10.08, 0], [15.5, 10.08, 0],
    ];
    for (const [lx, lz, rot] of decoLockers) {
      const g = new THREE.Group();
      g.position.set(lx, 0, lz);
      g.rotation.y = rot;
      addBox(g, mats.locker, 0.95, 2.15, 0.2, 0, 1.08, 0);
      addBox(g, mats.lockerDoor, 0.28, 1.95, 0.04, -0.3, 1.08, 0.1);
      addBox(g, mats.lockerDoor, 0.28, 1.95, 0.04, 0, 1.08, 0.1);
      addBox(g, mats.lockerDoor, 0.28, 1.95, 0.04, 0.3, 1.08, 0.1);
      addBox(g, mats.lockerHandle, 0.03, 0.08, 0.04, -0.2, 1.05, 0.14);
      addBox(g, mats.lockerHandle, 0.03, 0.08, 0.04, 0.1, 1.05, 0.14);
      addBox(g, mats.lockerHandle, 0.03, 0.08, 0.04, 0.4, 1.05, 0.14);
      worldRoot.add(g);
    }

    // ceiling pipes along main hall (keep thin — atmosphere, not a light bar)
    for (let x = 2; x < 22; x += 3) {
      addBox(worldRoot, mats.pipe, 2.6, 0.06, 0.06, x + 0.5, WALL_H - 0.22, 5.5);
      addBox(worldRoot, mats.pipe, 2.6, 0.06, 0.06, x + 0.5, WALL_H - 0.22, 11.0);
    }

    // hallway lights — few, warm, school-night
    const lightSpots = [
      [3.5, 5.5], [7.5, 5.5], [12.5, 5.5], [17.5, 5.5], [20.5, 5.5],
      [3.5, 11.0], [7.5, 11.0], [12.5, 11.0], [17.5, 11.0],
      [6.5, 3.5], [17.5, 3.5], [11.5, 8.5], [21.5, 13.5],
      [2.5, 13.5],
    ];
    for (const [lx, lz] of lightSpots) {
      if (solidAt(lx, lz)) continue;
      const pl = new THREE.PointLight(0xd8c090, 22, 10, 2);
      pl.position.set(lx, 2.55, lz);
      worldRoot.add(pl);
      hallwayLights.push(pl);
      // fixture plate + bulb housing
      addBox(worldRoot, mats.propMetal, 0.7, 0.05, 0.28, lx, 2.88, lz);
      addBox(worldRoot, mats.wallTrim, 0.5, 0.06, 0.16, lx, 2.8, lz);
    }

    // soft moonlight fill from windows
    const moon = new THREE.DirectionalLight(0x8aa8c8, 0.35);
    moon.position.set(-4, 6, -2);
    worldRoot.add(moon);

    teacherMesh = buildTeacher();
    worldRoot.add(teacherMesh);

    ambientLight = new THREE.AmbientLight(0x3a4840, 0.72);
    worldRoot.add(ambientLight);
    const hemi = new THREE.HemisphereLight(0x4a5a58, 0x0a0c0a, 0.55);
    worldRoot.add(hemi);

    if (flashlight) {
      camera.remove(flashlight);
      if (flashlight.target) camera.remove(flashlight.target);
    }
    flashlight = new THREE.SpotLight(0xfff2d8, 48, 18, Math.PI / 3.8, 0.42, 1.2);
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
    if (muted || audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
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

  function setAmbience(tension) {
    if (!ambienceNode || muted) return;
    const g = 0.008 + tension * 0.04;
    ambienceNode.gain.gain.setTargetAtTime(g, audioCtx.currentTime, 0.15);
    ambienceNode.filter.frequency.setTargetAtTime(90 + tension * 420, audioCtx.currentTime, 0.2);
    ambienceNode.osc.frequency.setTargetAtTime(42 + tension * 28, audioCtx.currentTime, 0.25);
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
      lockerSlats.hidden = false;
      hintEl.textContent = "Versteckt. Still bleiben. E zum Verlassen.";
      beep(110, 0.12, 0.035);
      nearbyLockerRattle = 0.6;
    }
  }

  function catchPlayer() {
    if (!running) return;
    running = false;
    exitPointerLock();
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
    exitPointerLock();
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
    if (!worldBuilt) buildWorld();
    resize();

    state.player.x = SPAWN.x;
    state.player.y = SPAWN.y;
    state.player.hidden = false;
    state.player.locker = null;
    state.player.hideStill = 0;
    state.teacher.x = 17.5;
    state.teacher.y = 11.0;
    state.teacher.mode = "patrol";
    state.teacher.patrolIdx = 0;
    state.teacher.searchT = 0;
    state.teacher.lastSeen = null;
    state.teacher.facing = Math.PI;
    state.tension = 0;
    state.caughtGrace = 0.4;
    state.prompt = "";
    // Face +X (east) down the main Gang. Three.js YXZ: yaw 0 = -Z, yaw -π/2 = +X
    look.yaw = -Math.PI / 2;
    // Three.js YXZ: +pitch looks up; slight negative shows floor and Gang width
    look.pitch = -0.12;
    hintEl.textContent = "Finde den Ausgang. Spinde: E / Interagieren";
    tensionEl.textContent = "";
    lockerSlats.hidden = true;
    winScreen.hidden = true;
    loseScreen.hidden = true;
    startScreen.hidden = true;
    playScreen.hidden = false;
    running = true;
    lastTs = 0;
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    pointerHint.hidden = false;
    requestAnimationFrame(frame);
    setTimeout(() => {
      if (running) requestPointerLock();
    }, 120);
  }

  function updateTeacher(dt) {
    const t = state.teacher;
    const p = state.player;
    const sees = teacherCanSeePlayer();

    if (sees) {
      t.mode = "chase";
      t.lastSeen = { x: p.x, y: p.y };
      t.searchT = 2.8;
    } else if (t.mode === "chase") {
      t.mode = "search";
    }

    let target = null;
    let spd = t.speed;

    if (t.mode === "chase" && t.lastSeen) {
      target = t.lastSeen;
      spd = t.chaseSpeed;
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
      if (Math.hypot(t.x - wp.x, t.y - wp.y) < 0.35) {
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
    if (!p.hidden && dist < 0.55 && state.caughtGrace <= 0) {
      catchPlayer();
      return;
    }

    if (p.hidden && dist < 1.4) {
      nearbyLockerRattle = Math.max(nearbyLockerRattle, 0.9);
      if (p.hideStill < 0.55 && dist < 0.85 && state.caughtGrace <= 0) {
        catchPlayer();
      }
    }
  }

  function updatePlayer(dt) {
    const p = state.player;
    if (state.caughtGrace > 0) state.caughtGrace -= dt;

    if (p.hidden) {
      p.hideStill += dt;
      return;
    }

    // Input in view space: W/stick-up = forward, D/stick-right = right
    let mx = 0;
    let mz = 0;
    if (keys.ArrowLeft || keys.a || keys.A) mx -= 1;
    if (keys.ArrowRight || keys.d || keys.D) mx += 1;
    if (keys.ArrowUp || keys.w || keys.W) mz -= 1;
    if (keys.ArrowDown || keys.s || keys.S) mz += 1;
    mx += stick.x;
    mz += stick.y;

    if (mx || mz) {
      // Classic FPS vs Three.js YXZ camera:
      // forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw))
      // Map Y is world Z. W (mz<0) must always walk where the camera looks.
      const forward = -mz;
      const right = mx;
      const sin = Math.sin(look.yaw);
      const cos = Math.cos(look.yaw);
      const dx = -forward * sin + right * cos;
      const dy = -forward * cos - right * sin;
      tryMove(p, dx, dy, dt);
    }

    if (nearExit(p.x, p.y)) {
      state.prompt = "Ausgang — E / Interagieren";
      hintEl.textContent = state.prompt;
    } else {
      const L = nearestLocker(p.x, p.y);
      if (L) {
        state.prompt = "Spind — E / Interagieren";
        hintEl.textContent = state.prompt;
      } else if (state.prompt) {
        state.prompt = "";
        hintEl.textContent = "Finde den Ausgang. Spinde: E / Interagieren";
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
    else target = Math.max(0, 1 - dist / 9);

    if (p.hidden) target *= 0.45;
    state.tension += (target - state.tension) * Math.min(1, dt * 3);
    setAmbience(state.tension);

    if (state.tension > 0.72) {
      tensionEl.textContent = t.mode === "chase" ? "Er sieht dich" : "Ganz nah…";
    } else if (state.tension > 0.4) {
      tensionEl.textContent = "Schritte…";
    } else {
      tensionEl.textContent = "";
    }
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
      exitLight.intensity = 22 + Math.sin(breathT * 2.2) * 8;
    }
    if (ambientLight) {
      ambientLight.intensity = 0.55 + (1 - state.tension) * 0.22;
    }
  }

  function syncMeshes(dt) {
    const p = state.player;
    const t = state.teacher;

    const bob = p.hidden || reduceMotion
      ? 0
      : Math.sin(breathT * (keys.w || keys.W || stick.y < -0.2 ? 9 : 2.2)) * 0.025;
    camera.position.set(p.x, EYE + bob, p.y);
    camera.rotation.y = look.yaw;
    camera.rotation.x = look.pitch;

    if (teacherMesh) {
      const walkBob = Math.sin(t.bob) * 0.04;
      teacherMesh.position.set(t.x, walkBob, t.y);
      teacherMesh.rotation.y = -t.facing + Math.PI / 2;
      const chase = t.mode === "chase";
      if (teacherMesh.userData.eyeLight) {
        teacherMesh.userData.eyeLight.intensity = chase ? 14 : 6;
        teacherMesh.userData.eyeLight.color.setHex(chase ? 0xff6644 : 0xffcc88);
      }
      mats.teacherEye.color.setHex(chase ? 0xff8866 : 0xe8e4dc);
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

  // —— Input ——
  window.addEventListener("keydown", (e) => {
    keys[e.key] = true;
    if (e.key === "e" || e.key === "E" || e.key === " ") {
      e.preventDefault();
      interact();
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.key] = false;
  });

  document.addEventListener("pointerlockchange", () => {
    pointerLocked = document.pointerLockElement === canvas;
    if (pointerHint) pointerHint.hidden = !running || pointerLocked || ("ontouchstart" in window);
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
    if (muted && ambienceNode) {
      ambienceNode.gain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
    } else if (!muted) {
      ensureAudio();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
      setAmbience(state.tension);
    }
  });

  document.getElementById("actBtn").addEventListener("click", (e) => {
    e.preventDefault();
    interact();
  });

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
})();
