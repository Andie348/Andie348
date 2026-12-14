import "./style.css";
import { BLOCKS } from "./blocks";
import { Game } from "./game";
import type { Inventory } from "./inventory";
import { tileIndexFor, tilePreviewDataUrl } from "./textures";
import { unlockAudio } from "./audio";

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
          Desktop: WASD, Maus halten zum Abbauen, Rechtsklick setzen, 1–8 Hotbar.
          Tablet: große Knöpfe — Abbauen halten, Items in der Hotbar aufsammeln.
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
      "Abbauen: Knopf halten (Risse + Sound). Blöcke fallen als Items und wandern in die Hotbar, wenn du nah genug bist.";
  });
}

function renderHotbar(hotbar: HTMLElement, inv: Inventory, selected: number): void {
  hotbar.innerHTML = "";
  inv.slots.forEach((slot, index) => {
    const def = BLOCKS[slot.id] ?? BLOCKS[1]!;
    const tile = tileIndexFor(slot.id || 1, slot.id === 5 || slot.id === 1 || slot.id === 8 ? "side" : "top");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot" + (index === selected ? " active" : "");
    btn.title = def.name;
    btn.dataset.index = String(index);

    const img = document.createElement("img");
    img.className = "swatch";
    img.alt = def.name;
    img.draggable = false;
    img.src = tilePreviewDataUrl(tile, 3);
    if (slot.count <= 0) img.classList.add("empty");
    btn.appendChild(img);

    const count = document.createElement("span");
    count.className = "count";
    count.textContent = slot.count > 0 ? String(slot.count) : "";
    btn.appendChild(count);

    hotbar.appendChild(btn);
  });
}

function startGame(): void {
  app.innerHTML = `
    <div class="game-shell">
      <div id="viewport"></div>
      <div class="hud">
        <div class="hint" id="hint">Lade Welt…</div>
        <div class="crosshair" aria-hidden="true">
          <span class="ch-h"></span>
          <span class="ch-v"></span>
          <span class="ch-dot"></span>
        </div>
        <div class="hotbar" id="hotbar" aria-label="Hotbar"></div>
      </div>
      <div class="touch-layer" id="touch">
        <div class="look-pad" id="lookPad"></div>
        <div class="joystick" id="joystick"><div class="joystick-knob" id="knob"></div></div>
        <div class="action-btns">
          <button type="button" class="act place" id="btnPlace" aria-label="Block setzen">
            <span class="act-icon" aria-hidden="true">▣</span>
            <span class="act-label">Setzen</span>
          </button>
          <button type="button" class="act break" id="btnBreak" aria-label="Block abbauen">
            <span class="act-icon" aria-hidden="true">⛏</span>
            <span class="act-label">Abbauen</span>
          </button>
          <button type="button" class="act jump" id="btnJump" aria-label="Springen">
            <span class="act-icon" aria-hidden="true">⤒</span>
            <span class="act-label">Springen</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const viewport = app.querySelector<HTMLElement>("#viewport")!;
  const hint = app.querySelector<HTMLElement>("#hint")!;
  const hotbar = app.querySelector<HTMLElement>("#hotbar")!;

  const game = new Game(viewport, {
    onHotbarChange: (index, inv) => {
      renderHotbar(hotbar, inv, index);
    },
    onHint: (text) => {
      hint.textContent = text;
    },
  });

  renderHotbar(hotbar, game.inventory, game.hotbarSlot);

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
    const max = 48;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    knob.style.transform = `translate(${nx}px, ${ny}px)`;
    game.setTouchMove(Math.max(-1, Math.min(1, -ny / max)), Math.max(-1, Math.min(1, nx / max)));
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
    game.addLook(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const endLook = (e: PointerEvent) => {
    if (e.pointerId === lookId) lookId = null;
  };
  lookPad.addEventListener("pointerup", endLook);
  lookPad.addEventListener("pointercancel", endLook);

  // Hold-to-mine / hold-to-place — prevents instant tunnel-through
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
