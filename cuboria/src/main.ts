import "./style.css";
import { BLOCKS, HOTBAR } from "./blocks";
import { Game } from "./game";
import { tileIndexFor, tilePreviewDataUrl } from "./textures";

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("#app missing");
const app: HTMLDivElement = root;

function showMenu(): void {
  app.innerHTML = `
    <section class="menu" aria-label="Cuboria Start">
      <div class="menu-card">
        <h1 class="brand">Cuboria</h1>
        <p class="tagline">Baue, grabe und erkunde eine Voxel-Welt direkt im Browser — ohne App Store.</p>
        <div class="actions">
          <button class="btn btn-primary" type="button" id="start">Welt betreten</button>
          <button class="btn btn-ghost" type="button" id="about">Steuerung</button>
        </div>
        <p class="controls-note" id="note">
          Desktop: WASD, Maus, Linksklick abbauen, Rechtsklick setzen, 1–8 Blöcke, Leertaste springen, F fliegen.
          Tablet: Joystick + Blickfeld ziehen + Aktionsknöpfe.
        </p>
      </div>
    </section>
  `;

  const note = app.querySelector("#note")!;
  app.querySelector("#start")!.addEventListener("click", () => startGame());
  app.querySelector("#about")!.addEventListener("click", () => {
    note.textContent =
      "Tipp: Auf dem iPad im Querformat spielen. Ziehen rechts = umschauen, Joystick links = laufen, Abbauen/Setzen rechts unten.";
  });
}

function startGame(): void {
  app.innerHTML = `
    <div class="game-shell">
      <div id="viewport"></div>
      <div class="hud">
        <div class="hint" id="hint">Lade Welt…</div>
        <div class="crosshair" aria-hidden="true"></div>
        <div class="hotbar" id="hotbar"></div>
      </div>
      <div class="touch-layer" id="touch">
        <div class="look-pad" id="lookPad"></div>
        <div class="joystick" id="joystick"><div class="joystick-knob" id="knob"></div></div>
        <div class="action-btns">
          <button type="button" id="btnPlace" aria-label="Block setzen">＋</button>
          <button type="button" id="btnBreak" aria-label="Block abbauen">⛏</button>
          <button type="button" id="btnJump" aria-label="Springen">⤒</button>
        </div>
      </div>
    </div>
  `;

  const viewport = app.querySelector<HTMLElement>("#viewport")!;
  const hint = app.querySelector<HTMLElement>("#hint")!;
  const hotbar = app.querySelector<HTMLElement>("#hotbar")!;

  HOTBAR.forEach((id, index) => {
    const def = BLOCKS[id]!;
    const tile = tileIndexFor(id, id === 5 || id === 1 || id === 8 ? "side" : "top");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot";
    btn.title = def.name;
    btn.dataset.index = String(index);
    const img = document.createElement("img");
    img.className = "swatch";
    img.alt = def.name;
    img.width = 32;
    img.height = 32;
    img.draggable = false;
    img.src = tilePreviewDataUrl(tile, 4);
    btn.appendChild(img);
    hotbar.appendChild(btn);
  });

  const game = new Game(viewport, {
    onHotbarChange: (index) => {
      hotbar.querySelectorAll(".slot").forEach((el, i) => {
        el.classList.toggle("active", i === index);
      });
    },
    onHint: (text) => {
      hint.textContent = text;
    },
  });

  hotbar.addEventListener("click", (e) => {
    const target = (e.target as HTMLElement).closest(".slot") as HTMLElement | null;
    if (!target) return;
    game.selectSlot(Number(target.dataset.index));
  });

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
    const max = 36;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    knob.style.transform = `translate(${nx}px, ${ny}px)`;
    game.setTouchMove(Math.max(-1, Math.min(1, -ny / max)), Math.max(-1, Math.min(1, nx / max)));
  };

  joystick.addEventListener(
    "pointerdown",
    (e) => {
      joyId = e.pointerId;
      joystick.setPointerCapture(e.pointerId);
      const rect = joystick.getBoundingClientRect();
      origin.x = rect.left + rect.width / 2;
      origin.y = rect.top + rect.height / 2;
      setKnob(e.clientX - origin.x, e.clientY - origin.y);
    },
    { passive: true },
  );

  joystick.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== joyId) return;
      setKnob(e.clientX - origin.x, e.clientY - origin.y);
    },
    { passive: true },
  );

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
  lookPad.addEventListener(
    "pointerdown",
    (e) => {
      lookId = e.pointerId;
      lookPad.setPointerCapture(e.pointerId);
      lastX = e.clientX;
      lastY = e.clientY;
    },
    { passive: true },
  );
  lookPad.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== lookId) return;
      game.addLook(e.clientX - lastX, e.clientY - lastY);
      lastX = e.clientX;
      lastY = e.clientY;
    },
    { passive: true },
  );
  const endLook = (e: PointerEvent) => {
    if (e.pointerId === lookId) lookId = null;
  };
  lookPad.addEventListener("pointerup", endLook);
  lookPad.addEventListener("pointercancel", endLook);

  btnBreak.addEventListener("click", () => game.requestBreak());
  btnPlace.addEventListener("click", () => game.requestPlace());

  btnJump.addEventListener("pointerdown", () => game.setJump(true));
  btnJump.addEventListener("pointerup", () => game.setJump(false));
  btnJump.addEventListener("pointercancel", () => game.setJump(false));
}

showMenu();
