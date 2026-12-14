import "./style.css";
import { unlockAudio } from "./audio";
import { Game } from "./game";

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("#app missing");
const app: HTMLDivElement = root;

function showMenu(): void {
  app.innerHTML = `
    <section class="menu" aria-label="Cuboria Start">
      <div class="menu-card">
        <h1 class="brand">Cuboria</h1>
        <p class="tagline">Überleben, craften, Erze finden — Minecraft-Feeling im Browser.</p>
        <div class="actions">
          <button class="btn btn-primary" type="button" id="start">Welt betreten</button>
          <button class="btn btn-ghost" type="button" id="about">Steuerung</button>
        </div>
        <p class="controls-note" id="note">
          Du startest ohne Blöcke. Fälle Bäume, craft Bretter (2×2), baue eine Werkbank (3×3),
          jage Tiere und grabe nach Erzen. E = Inventar.
        </p>
      </div>
    </section>
  `;

  const note = app.querySelector("#note")!;
  app.querySelector("#start")!.addEventListener("click", () => {
    unlockAudio();
    startGame();
  });
  app.querySelector("#about")!.addEventListener("click", () => {
    note.textContent =
      "Holz → Bretter → Stöcke/Werkbank. Kohle + Fleisch = gebraten. Spitzhacke abbaut Erze schneller. Herzen/Hunger unten links.";
  });
}

function startGame(): void {
  app.innerHTML = `
    <div class="game-shell">
      <div id="viewport"></div>
      <div class="hud" id="hud">
        <div class="hint" id="hint">Lade Welt…</div>
        <div class="crosshair" aria-hidden="true">
          <span class="ch-h"></span>
          <span class="ch-v"></span>
          <span class="ch-dot"></span>
        </div>
        <button type="button" class="inv-toggle" id="btnInv">Inventar (E)</button>
        <div class="hotbar" id="hotbar" aria-label="Hotbar"></div>
      </div>
      <div class="touch-layer" id="touch">
        <div class="look-pad" id="lookPad"></div>
        <div class="joystick" id="joystick"><div class="joystick-knob" id="knob"></div></div>
        <div class="action-btns">
          <button type="button" class="act inv" id="btnInvAction" aria-label="Inventar">
            <span class="act-icon" aria-hidden="true">▣</span>
            <span class="act-label">Inventar</span>
          </button>
          <button type="button" class="act place" id="btnPlace" aria-label="Nutzen/Setzen">
            <span class="act-icon" aria-hidden="true">＋</span>
            <span class="act-label">Nutzen</span>
          </button>
          <button type="button" class="act break" id="btnBreak" aria-label="Abbauen">
            <span class="act-icon" aria-hidden="true">⛏</span>
            <span class="act-label">Abbauen</span>
          </button>
          <button type="button" class="act jump" id="btnJump" aria-label="Springen">
            <span class="act-icon" aria-hidden="true">⤒</span>
            <span class="act-label">Springen</span>
          </button>
        </div>
      </div>
      <button type="button" class="inv-fab" id="btnInvFab" aria-label="Inventar">
        <span class="act-icon" aria-hidden="true">▣</span>
        <span class="act-label">Inventar</span>
      </button>
    </div>
  `;

  const viewport = app.querySelector<HTMLElement>("#viewport")!;
  const hud = app.querySelector<HTMLElement>("#hud")!;

  const game = new Game(viewport, {
    onReady: () => {
      /* ui attached below */
    },
    onHint: (text) => {
      game.ui?.setHint(text);
    },
  });

  game.attachUI(hud);

  const touchUi =
    matchMedia("(pointer: coarse)").matches ||
    matchMedia("(hover: none)").matches ||
    "ontouchstart" in window ||
    (navigator.maxTouchPoints ?? 0) > 0;

  const fab = app.querySelector<HTMLElement>("#btnInvFab");
  if (fab) fab.classList.toggle("show", touchUi);
  if (touchUi) document.body.classList.add("touch-ui");

  let lastInvToggle = 0;
  const openInv = () => {
    const now = performance.now();
    if (now - lastInvToggle < 450) return;
    lastInvToggle = now;
    game.toggleInventory();
  };

  for (const id of ["#btnInv", "#btnInvFab", "#btnInvAction"]) {
    const btn = app.querySelector<HTMLElement>(id);
    if (!btn) continue;
    btn.addEventListener(
      "touchend",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        openInv();
      },
      { passive: false },
    );
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openInv();
    });
  }

  wireTouch(game);
  game.start();
}

function wireTouch(game: Game): void {
  const joystick = document.querySelector<HTMLElement>("#joystick");
  const knob = document.querySelector<HTMLElement>("#knob");
  const lookPad = document.querySelector<HTMLElement>("#lookPad");
  const btnBreak = document.querySelector<HTMLButtonElement>("#btnBreak");
  const btnPlace = document.querySelector<HTMLButtonElement>("#btnPlace");
  const btnJump = document.querySelector<HTMLButtonElement>("#btnJump");
  if (!joystick || !knob || !lookPad || !btnBreak || !btnPlace || !btnJump) return;

  let joyId: number | null = null;
  const origin = { x: 0, y: 0 };

  const setKnob = (dx: number, dy: number) => {
    const max = 56;
    const dead = 14;
    const len = Math.hypot(dx, dy);
    if (len < dead) {
      knob.style.transform = "translate(0,0)";
      game.setTouchMove(0, 0);
      return;
    }
    const clamped = Math.min(len, max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    knob.style.transform = `translate(${nx}px, ${ny}px)`;
    // Ease-in after deadzone (quadratic) for gentler walking
    const t = (clamped - dead) / (max - dead);
    const mag = t * t;
    game.setTouchMove(
      Math.max(-1, Math.min(1, (-ny / clamped) * mag)),
      Math.max(-1, Math.min(1, (nx / clamped) * mag)),
    );
  };

  joystick.addEventListener("pointerdown", (e) => {
    joyId = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
    const rect = joystick.getBoundingClientRect();
    origin.x = rect.left + rect.width / 2;
    origin.y = rect.top + rect.height / 2;
    setKnob(e.clientX - origin.x, e.clientY - origin.y);
  });
  joystick.addEventListener("pointermove", (e) => {
    if (e.pointerId !== joyId) return;
    setKnob(e.clientX - origin.x, e.clientY - origin.y);
  });
  const endJoy = (e: PointerEvent) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    knob.style.transform = "translate(0,0)";
    game.setTouchMove(0, 0);
  };
  joystick.addEventListener("pointerup", endJoy);
  joystick.addEventListener("pointercancel", endJoy);

  let lookId: number | null = null;
  let lastX = 0;
  let lastY = 0;
  lookPad.addEventListener("pointerdown", (e) => {
    lookId = e.pointerId;
    lookPad.setPointerCapture(e.pointerId);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  lookPad.addEventListener("pointermove", (e) => {
    if (e.pointerId !== lookId) return;
    if (game.ui?.inventoryOpen) return;
    game.addLook(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const endLook = (e: PointerEvent) => {
    if (e.pointerId === lookId) lookId = null;
  };
  lookPad.addEventListener("pointerup", endLook);
  lookPad.addEventListener("pointercancel", endLook);

  const hold = (btn: HTMLButtonElement, on: (v: boolean) => void) => {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      btn.classList.add("pressed");
      on(true);
    });
    const off = () => {
      btn.classList.remove("pressed");
      on(false);
    };
    btn.addEventListener("pointerup", off);
    btn.addEventListener("pointercancel", off);
    btn.addEventListener("lostpointercapture", off);
  };

  hold(btnBreak, (v) => game.setMining(v));
  hold(btnPlace, (v) => game.setPlacing(v));
  hold(btnJump, (v) => game.setJump(v));
}

showMenu();
