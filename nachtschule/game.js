(() => {
  "use strict";

  const TILE = 40;
  const W = 24;
  const H = 16;

  // 0 wall, 1 floor, 2 locker, 3 exit, 4 classroom
  const MAP = [
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,4,4,4,4,0,1,1,1,1,1,1,1,1,1,1,1,1,0,4,4,4,4,0],
    [0,4,4,4,4,0,1,0,0,0,2,0,0,2,0,0,0,1,0,4,4,4,4,0],
    [0,4,4,4,4,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,4,4,4,0],
    [0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,1,0,2,0,0,0,1,0,4,4,4,4,4,4,0,1,0,0,0,2,0,1,0],
    [0,1,0,1,1,1,1,1,0,4,4,4,4,4,4,0,1,1,1,1,1,0,1,0],
    [0,1,0,1,0,0,0,1,0,4,4,4,4,4,4,0,1,0,0,0,1,0,1,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,1,0,0,0,2,0,1,0,0,0,1,1,0,0,0,1,0,2,0,0,0,1,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0],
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
  const SPAWN = { x: 2.5, y: 5.5 };

  const PATROL = [
    { x: 6.5, y: 5.5 },
    { x: 17.5, y: 5.5 },
    { x: 17.5, y: 11.5 },
    { x: 6.5, y: 11.5 },
    { x: 11.5, y: 9.5 },
    { x: 11.5, y: 3.5 },
  ];

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const startScreen = document.getElementById("startScreen");
  const playScreen = document.getElementById("playScreen");
  const winScreen = document.getElementById("winScreen");
  const loseScreen = document.getElementById("loseScreen");
  const hintEl = document.getElementById("hint");
  const tensionEl = document.getElementById("tension");
  const muteBtn = document.getElementById("muteBtn");
  const flickerEl = document.getElementById("flicker");
  const root = document.documentElement;

  const keys = Object.create(null);
  const stick = { x: 0, y: 0, active: false };
  let muted = false;
  let audioCtx = null;
  let ambienceNode = null;
  let running = false;
  let lastTs = 0;
  let camX = 0;
  let camY = 0;
  let flickerT = 0;
  let breathT = 0;
  let nearbyLockerRattle = 0;

  const state = {
    player: {
      x: SPAWN.x,
      y: SPAWN.y,
      r: 0.28,
      speed: 2.55,
      hidden: false,
      locker: null,
      hideStill: 0,
      facing: 0,
    },
    teacher: {
      x: 17.5,
      y: 9.5,
      r: 0.34,
      speed: 1.85,
      chaseSpeed: 2.85,
      mode: "patrol", // patrol | chase | search
      patrolIdx: 0,
      searchT: 0,
      lastSeen: null,
      facing: Math.PI,
      foot: 0,
    },
    prompt: "",
    tension: 0,
    caughtGrace: 0,
  };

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

  function tryMove(ent, dx, dy, dt) {
    if (dx === 0 && dy === 0) return;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const step = ent.speed * dt;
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
    ent.facing = Math.atan2(dy, dx);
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
      // Leaving locker while teacher is very close = caught
      const d = Math.hypot(p.x - t.x, p.y - t.y);
      p.hidden = false;
      p.locker = null;
      p.hideStill = 0;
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
      hintEl.textContent = "Versteckt. Still bleiben. E zum Verlassen.";
      beep(110, 0.12, 0.035);
      nearbyLockerRattle = 0.6;
    }
  }

  function catchPlayer() {
    if (!running) return;
    running = false;
    beep(70, 0.45, 0.08);
    playScreen.hidden = true;
    loseScreen.hidden = false;
    loseScreen.querySelector(".btn").focus();
    setAmbience(0);
  }

  function winGame() {
    if (!running) return;
    running = false;
    beep(320, 0.15, 0.05);
    setTimeout(() => beep(420, 0.2, 0.05), 120);
    playScreen.hidden = true;
    winScreen.hidden = false;
    winScreen.querySelector(".btn").focus();
    setAmbience(0);
  }

  function resetGame() {
    state.player.x = SPAWN.x;
    state.player.y = SPAWN.y;
    state.player.hidden = false;
    state.player.locker = null;
    state.player.hideStill = 0;
    state.teacher.x = 17.5;
    state.teacher.y = 9.5;
    state.teacher.mode = "patrol";
    state.teacher.patrolIdx = 0;
    state.teacher.searchT = 0;
    state.teacher.lastSeen = null;
    state.teacher.facing = Math.PI;
    state.tension = 0;
    state.caughtGrace = 0.4;
    state.prompt = "";
    hintEl.textContent = "Finde den Ausgang. Spinde: E / Interagieren";
    tensionEl.textContent = "";
    winScreen.hidden = true;
    loseScreen.hidden = true;
    startScreen.hidden = true;
    playScreen.hidden = false;
    running = true;
    lastTs = 0;
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    requestAnimationFrame(frame);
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
      const old = t.speed;
      t.speed = spd;
      tryMove(t, dx, dy, dt);
      t.speed = old;
      // simple unstick if blocked: nudge toward next patrol
      if (Math.abs(dx) + Math.abs(dy) > 0.05 && Math.hypot(t.x - target.x, t.y - target.y) > 0.5) {
        // attempt axis-separated already done in tryMove
      }
    }

    t.foot += dt * (t.mode === "chase" ? 10 : 6);

    // Catch if close and not hidden
    const dist = Math.hypot(p.x - t.x, p.y - t.y);
    if (!p.hidden && dist < 0.55 && state.caughtGrace <= 0) {
      catchPlayer();
      return;
    }

    // If hidden: teacher walks past if player stayed still long enough
    if (p.hidden && dist < 1.4) {
      nearbyLockerRattle = Math.max(nearbyLockerRattle, 0.9);
      if (p.hideStill < 0.55 && dist < 0.85 && state.caughtGrace <= 0) {
        // peeked / entered too late while teacher adjacent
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

    let mx = 0;
    let my = 0;
    if (keys.ArrowLeft || keys.a || keys.A) mx -= 1;
    if (keys.ArrowRight || keys.d || keys.D) mx += 1;
    if (keys.ArrowUp || keys.w || keys.W) my -= 1;
    if (keys.ArrowDown || keys.s || keys.S) my += 1;
    mx += stick.x;
    my += stick.y;
    if (mx || my) tryMove(p, mx, my, dt);

    // Prompt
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
    // Fluorescent flicker
    let f = 0;
    const pulse = Math.sin(flickerT * 1.7) * 0.5 + 0.5;
    if (Math.random() < 0.035 + state.tension * 0.05) f = 0.55 + Math.random() * 0.45;
    else f = 0.08 + pulse * 0.12 + state.tension * 0.15;
    root.style.setProperty("--flicker-opacity", String(f * 0.55));

    // Breathing dark
    const b = 1 + Math.sin(breathT * 0.7) * 0.018 + state.tension * 0.02;
    root.style.setProperty("--breath-scale", String(b));

    if (nearbyLockerRattle > 0) nearbyLockerRattle -= dt;
  }

  function draw() {
    const p = state.player;
    const t = state.teacher;
    const vw = canvas.clientWidth;
    const vh = canvas.clientHeight;
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }

    const scale = Math.min(vw / (W * TILE), vh / (H * TILE)) * 1.35;
    const viewW = vw / scale;
    const viewH = vh / scale;
    camX += (p.x * TILE - viewW / 2 - camX) * 0.12;
    camY += (p.y * TILE - viewH / 2 - camY) * 0.12;
    camX = Math.max(0, Math.min(W * TILE - viewW, camX));
    camY = Math.max(0, Math.min(H * TILE - viewH, camY));

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.fillStyle = "#050708";
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(-camX, -camY);

    // Floor & walls
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const tile = MAP[y][x];
        const px = x * TILE;
        const py = y * TILE;
        if (tile === 0) {
          ctx.fillStyle = "#141c1a";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = "rgba(36,48,44,0.5)";
          ctx.fillRect(px, py, TILE, 3);
          continue;
        }
        if (tile === 4) ctx.fillStyle = "#0e1412";
        else ctx.fillStyle = "#0c1012";
        ctx.fillRect(px, py, TILE, TILE);

        // floor grain
        ctx.fillStyle = "rgba(196,163,90,0.03)";
        if ((x + y) % 2 === 0) ctx.fillRect(px, py, TILE, TILE);

        if (tile === 2) {
          const rattle = nearbyLockerRattle > 0 && p.locker && p.locker.x === x && p.locker.y === y
            ? Math.sin(performance.now() / 40) * 1.5
            : (nearbyLockerRattle > 0 && Math.hypot(t.x - (x + 0.5), t.y - (y + 0.5)) < 1.6
              ? Math.sin(performance.now() / 35) * 1.2
              : 0);
          ctx.fillStyle = "#1c262c";
          ctx.fillRect(px + 4 + rattle, py + 2, TILE - 8, TILE - 4);
          ctx.fillStyle = "#2a3540";
          ctx.fillRect(px + 7 + rattle, py + 6, TILE - 14, TILE - 12);
          ctx.fillStyle = "#c4a35a";
          ctx.fillRect(px + TILE - 14 + rattle, py + TILE / 2 - 2, 3, 5);
          if (p.hidden && p.locker && p.locker.x === x && p.locker.y === y) {
            ctx.fillStyle = "rgba(196,163,90,0.15)";
            ctx.fillRect(px + 4, py + 2, TILE - 8, TILE - 4);
          }
        }

        if (tile === 3) {
          ctx.fillStyle = "#1a3020";
          ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
          ctx.strokeStyle = "rgba(196,163,90,0.65)";
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 6, py + 6, TILE - 12, TILE - 12);
          ctx.fillStyle = "rgba(196,163,90,0.35)";
          ctx.font = "bold 10px Barlow Condensed, sans-serif";
          ctx.fillText("EXIT", px + 8, py + 24);
        }
      }
    }

    // Teacher vision cone
    ctx.save();
    ctx.translate(t.x * TILE, t.y * TILE);
    ctx.rotate(t.facing);
    const cone = ctx.createRadialGradient(0, 0, 4, 0, 0, 7.2 * TILE);
    cone.addColorStop(0, t.mode === "chase" ? "rgba(154,42,42,0.22)" : "rgba(196,163,90,0.12)");
    cone.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const fov = t.mode === "chase" ? 1.2 : 0.78;
    ctx.arc(0, 0, 7.2 * TILE, -fov, fov);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Teacher
    ctx.save();
    ctx.translate(t.x * TILE, t.y * TILE);
    ctx.rotate(t.facing);
    ctx.fillStyle = "#2a1616";
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4a2020";
    ctx.beginPath();
    ctx.arc(6, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // chalky eyes
    ctx.fillStyle = "#e8e4dc";
    ctx.fillRect(7, -2.5, 2, 2);
    ctx.fillRect(7, 1, 2, 2);
    ctx.restore();

    // Player (if not hidden)
    if (!p.hidden) {
      ctx.save();
      ctx.translate(p.x * TILE, p.y * TILE);
      ctx.rotate(p.facing);
      ctx.fillStyle = "#c4a35a";
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8e4dc";
      ctx.beginPath();
      ctx.arc(5, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // faint pulse on locker
      const L = p.locker;
      if (L) {
        ctx.strokeStyle = `rgba(196,163,90,${0.25 + Math.sin(breathT * 3) * 0.15})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(L.x * TILE + 2, L.y * TILE + 2, TILE - 4, TILE - 4);
      }
    }

    // Darkness overlay with player light
    ctx.restore();
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const lx = p.x * TILE - camX;
    const ly = p.y * TILE - camY;
    const darkness = ctx.createRadialGradient(lx, ly, 28, lx, ly, 210 + (1 - state.tension) * 50);
    darkness.addColorStop(0, "rgba(0,0,0,0)");
    darkness.addColorStop(0.4, "rgba(0,0,0,0.22)");
    darkness.addColorStop(1, "rgba(0,0,0,0.86)");
    ctx.fillStyle = darkness;
    ctx.fillRect(0, 0, viewW, viewH);

    // Red chase vignette
    if (state.tension > 0.55) {
      const vig = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.2, viewW / 2, viewH / 2, viewH * 0.75);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, `rgba(80,10,10,${(state.tension - 0.55) * 0.7})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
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
    draw();
    requestAnimationFrame(frame);
  }

  // Input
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

  // Virtual stick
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

  // Hero atmosphere on start screen
  let heroAnim = true;
  function heroLoop(ts) {
    if (!heroAnim || !startScreen || startScreen.hidden) return;
    const t = ts / 1000;
    const f = 0.1 + (Math.sin(t * 2.1) * 0.5 + 0.5) * 0.12 + (Math.random() < 0.02 ? 0.4 : 0);
    root.style.setProperty("--flicker-opacity", String(f));
    root.style.setProperty("--breath-scale", String(1 + Math.sin(t * 0.65) * 0.02));
    requestAnimationFrame(heroLoop);
  }
  requestAnimationFrame(heroLoop);

  // Focus start
  document.getElementById("startBtn").focus();
})();
