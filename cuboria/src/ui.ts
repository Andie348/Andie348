import { AIR, BLOCKS, HOTBAR_SIZE, type BlockId } from "./blocks";
import type { Inventory, Slot } from "./inventory";
import { tileIndexFor, tilePreviewDataUrl } from "./textures";

export type CraftMode = "none" | "2" | "3";

function iconFor(id: BlockId): string {
  if (!id) return "";
  const face = id === 1 || id === 5 || id === 8 || id === 10 ? "side" : "top";
  return tilePreviewDataUrl(tileIndexFor(id, face), 2);
}

function fillSlotEl(el: HTMLElement, slot: Slot, selected = false, baseClass = "inv-slot"): void {
  const extras = (selected ? " active" : "") + (slot.count <= 0 ? " empty" : "");
  el.className = `${baseClass}${extras}`;
  el.title = slot.count > 0 ? `${BLOCKS[slot.id]?.name ?? "?"} ×${slot.count}` : "";
  el.innerHTML = "";
  if (slot.count > 0 && slot.id) {
    const img = document.createElement("img");
    img.className = "swatch";
    img.draggable = false;
    img.alt = "";
    img.width = 32;
    img.height = 32;
    img.src = iconFor(slot.id);
    el.appendChild(img);
    const c = document.createElement("span");
    c.className = "count";
    c.textContent = String(slot.count);
    el.appendChild(c);
  }
}

export type InventoryHooks = {
  onOpen: () => void;
  onClose: () => void;
};

export class GameUI {
  private vitals: HTMLElement;
  private hotbar: HTMLElement;
  private invPanel: HTMLElement;
  private bagBtn: HTMLButtonElement;
  private craftLabel: HTMLElement;
  private craftGrid: HTMLElement;
  private craftResult: HTMLElement;
  private bagGrid: HTMLElement;
  private bagHotbar: HTMLElement;
  private cursorGhost: HTMLElement;
  private hint: HTMLElement;

  craftMode: CraftMode = "none";
  cursor: Slot = { id: AIR, count: 0 };
  private inv: Inventory;
  private onChange: () => void;
  private hooks: InventoryHooks;

  constructor(hud: HTMLElement, inv: Inventory, onChange: () => void, hooks: InventoryHooks) {
    this.inv = inv;
    this.onChange = onChange;
    this.hooks = hooks;

    this.hint = hud.querySelector("#hint")!;
    this.vitals = document.createElement("div");
    this.vitals.className = "vitals";
    this.vitals.innerHTML = `
      <div class="bar-row hearts" id="hearts"></div>
      <div class="bar-row foods" id="foods"></div>
    `;
    hud.appendChild(this.vitals);

    this.hotbar = hud.querySelector("#hotbar")!;

    this.invPanel = document.createElement("div");
    this.invPanel.className = "inv-panel hidden";
    this.invPanel.innerHTML = `
      <div class="inv-card">
        <div class="inv-head">
          <strong>Inventar</strong>
          <button type="button" class="inv-close" id="invClose">Schließen</button>
        </div>
        <section class="inv-section">
          <h3 class="inv-section-title" id="craftLabel">2×2 Crafting</h3>
          <div class="craft-wrap">
            <div class="craft-grid" id="craftGrid"></div>
            <div class="craft-arrow" aria-hidden="true">→</div>
            <button type="button" class="inv-slot result" id="craftResult" title="Ergebnis"></button>
          </div>
        </section>
        <section class="inv-section">
          <h3 class="inv-section-title">Lager (30)</h3>
          <div class="bag-grid" id="bagGrid"></div>
        </section>
        <section class="inv-section">
          <h3 class="inv-section-title">Schnellzugriff</h3>
          <div class="bag-hotbar" id="bagHotbar"></div>
        </section>
        <p class="inv-help">
          Tippen: ganzen Stack · Halten / Rechtsklick: Hälfte nehmen oder 1 ablegen
        </p>
      </div>
    `;
    // Mount on game-shell (not hud) so the panel sits above touch controls
    const shell = hud.closest(".game-shell") || hud;
    shell.appendChild(this.invPanel);

    // Brand-new inventar access: one button, owned by UI, above everything
    this.bagBtn = document.createElement("button");
    this.bagBtn.type = "button";
    this.bagBtn.id = "bagBtn";
    this.bagBtn.className = "bag-btn";
    this.bagBtn.setAttribute("aria-label", "Inventar öffnen");
    this.bagBtn.innerHTML = `<span class="bag-btn-label">Tasche</span>`;
    shell.appendChild(this.bagBtn);
    this.bindTap(this.bagBtn, () => this.toggle());

    this.craftLabel = this.invPanel.querySelector("#craftLabel")!;
    this.craftGrid = this.invPanel.querySelector("#craftGrid")!;
    this.craftResult = this.invPanel.querySelector("#craftResult")!;
    this.bagGrid = this.invPanel.querySelector("#bagGrid")!;
    this.bagHotbar = this.invPanel.querySelector("#bagHotbar")!;

    this.cursorGhost = document.createElement("div");
    this.cursorGhost.className = "cursor-ghost hidden";
    document.body.appendChild(this.cursorGhost);

    const closeBtn = this.invPanel.querySelector<HTMLButtonElement>("#invClose")!;
    this.bindTap(closeBtn, () => this.closeInventory());

    // Tap dark backdrop to close
    this.invPanel.addEventListener("click", (e) => {
      if (e.target === this.invPanel) this.closeInventory();
    });

    const moveGhost = (x: number, y: number) => {
      if (this.cursor.count <= 0) return;
      this.cursorGhost.style.left = `${x + 12}px`;
      this.cursorGhost.style.top = `${y + 12}px`;
    };
    document.addEventListener("pointermove", (e) => moveGhost(e.clientX, e.clientY));

    this.renderAll();
  }

  /** Reliable tap: touchend (mobile) + click (desktop), without double-fire. */
  private bindTap(el: HTMLElement, action: () => void): void {
    let ignoreClickUntil = 0;
    el.addEventListener(
      "touchend",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        ignoreClickUntil = performance.now() + 400;
        action();
      },
      { passive: false },
    );
    el.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (performance.now() < ignoreClickUntil) return;
      action();
    });
  }

  toggle(): void {
    if (this.inventoryOpen) this.closeInventory();
    else this.openInventory("2");
  }

  setHint(text: string): void {
    this.hint.textContent = text;
  }

  updateVitals(health: number, hunger: number, maxH: number, maxF: number): void {
    const hearts = this.vitals.querySelector("#hearts")!;
    const foods = this.vitals.querySelector("#foods")!;
    hearts.innerHTML = "";
    foods.innerHTML = "";
    for (let i = 0; i < maxH / 2; i++) {
      const v = health - i * 2;
      const span = document.createElement("span");
      span.className = "pip heart" + (v >= 2 ? " full" : v === 1 ? " half" : " empty");
      span.textContent = v >= 2 ? "♥" : v === 1 ? "♡" : "♥";
      hearts.appendChild(span);
    }
    for (let i = 0; i < maxF / 2; i++) {
      const v = hunger - i * 2;
      const span = document.createElement("span");
      span.className = "pip food" + (v >= 2 ? " full" : v === 1 ? " half" : " empty");
      span.textContent = "🍗";
      foods.appendChild(span);
    }
  }

  renderHotbar(): void {
    this.hotbar.innerHTML = "";
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slot = this.inv.slots[i]!;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.index = String(i);
      fillSlotEl(btn, slot, i === this.inv.selected, "slot");
      btn.addEventListener("click", () => {
        if (this.craftMode !== "none") {
          this.clickSlot(slot, false);
          return;
        }
        this.inv.select(i);
        this.onChange();
        this.renderAll();
      });
      this.hotbar.appendChild(btn);
    }
  }

  get inventoryOpen(): boolean {
    return this.craftMode !== "none";
  }

  openInventory(mode: "2" | "3" = "2"): void {
    this.craftMode = mode;
    this.craftLabel.textContent = mode === "3" ? "3×3 Werkbank" : "2×2 Crafting";
    this.invPanel.classList.remove("hidden");
    document.body.classList.add("inv-open");
    this.bagBtn.classList.add("is-open");
    this.bagBtn.setAttribute("aria-label", "Inventar schließen");
    this.bagBtn.querySelector(".bag-btn-label")!.textContent = "Zu";
    this.hooks.onOpen();
    this.renderAll();
  }

  closeInventory(): void {
    if (!this.inventoryOpen) return;
    for (const s of [...this.inv.craft2, ...this.inv.craft3]) {
      if (s.count > 0) {
        this.inv.add(s.id, s.count);
        s.id = AIR;
        s.count = 0;
      }
    }
    if (this.cursor.count > 0) {
      this.inv.add(this.cursor.id, this.cursor.count);
      this.cursor = { id: AIR, count: 0 };
    }
    this.craftMode = "none";
    this.invPanel.classList.add("hidden");
    this.cursorGhost.className = "cursor-ghost hidden";
    document.body.classList.remove("inv-open");
    this.bagBtn.classList.remove("is-open");
    this.bagBtn.setAttribute("aria-label", "Inventar öffnen");
    this.bagBtn.querySelector(".bag-btn-label")!.textContent = "Tasche";
    this.hooks.onClose();
    this.renderAll();
    this.onChange();
  }

  /**
   * @param split - right-click / long-press: take half or place one
   */
  private clickSlot(slot: Slot, split: boolean): void {
    if (this.cursor.count === 0) {
      if (slot.count <= 0) return;
      if (split) {
        const half = Math.ceil(slot.count / 2);
        this.cursor = { id: slot.id, count: half };
        slot.count -= half;
        if (slot.count <= 0) {
          slot.count = 0;
          slot.id = AIR;
        }
      } else {
        this.cursor = { id: slot.id, count: slot.count };
        slot.id = AIR;
        slot.count = 0;
      }
    } else if (slot.count === 0 || slot.id === AIR) {
      if (split) {
        slot.id = this.cursor.id;
        slot.count = 1;
        this.cursor.count -= 1;
        if (this.cursor.count <= 0) this.cursor = { id: AIR, count: 0 };
      } else {
        slot.id = this.cursor.id;
        slot.count = this.cursor.count;
        this.cursor = { id: AIR, count: 0 };
      }
    } else if (slot.id === this.cursor.id) {
      if (split) {
        if (slot.count < 64) {
          slot.count += 1;
          this.cursor.count -= 1;
          if (this.cursor.count <= 0) this.cursor = { id: AIR, count: 0 };
        }
      } else {
        const space = 64 - slot.count;
        const n = Math.min(space, this.cursor.count);
        slot.count += n;
        this.cursor.count -= n;
        if (this.cursor.count <= 0) this.cursor = { id: AIR, count: 0 };
      }
    } else if (!split) {
      const tmp = { id: slot.id, count: slot.count };
      slot.id = this.cursor.id;
      slot.count = this.cursor.count;
      this.cursor = tmp;
    }
    this.renderAll();
    this.onChange();
  }

  private bindSlotPointer(el: HTMLElement, slot: Slot): void {
    let timer: number | null = null;
    let longFired = false;
    let startX = 0;
    let startY = 0;

    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      this.clickSlot(slot, true);
    });

    el.addEventListener("pointerdown", (e) => {
      if (e.button === 2) return;
      longFired = false;
      startX = e.clientX;
      startY = e.clientY;
      timer = window.setTimeout(() => {
        timer = null;
        longFired = true;
        this.clickSlot(slot, true);
      }, 380);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    });

    el.addEventListener("pointermove", (e) => {
      if (timer == null) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 12) {
        window.clearTimeout(timer);
        timer = null;
      }
    });

    const end = (e: PointerEvent) => {
      if (timer != null) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (e.type === "pointercancel") return;
      if (longFired) return;
      if (e.button === 2) return;
      this.clickSlot(slot, false);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  renderAll(): void {
    this.renderHotbar();
    this.renderCursorGhost();
    if (this.craftMode === "none") return;

    const craftSlots = this.craftMode === "3" ? this.inv.craft3 : this.inv.craft2;
    const size = this.craftMode === "3" ? 3 : 2;
    this.craftGrid.style.gridTemplateColumns = `repeat(${size}, 52px)`;
    this.craftGrid.innerHTML = "";
    craftSlots.forEach((slot) => {
      const el = document.createElement("button");
      el.type = "button";
      fillSlotEl(el, slot);
      this.bindSlotPointer(el, slot);
      this.craftGrid.appendChild(el);
    });

    const mode = this.craftMode === "3" ? "3" : "2";
    const preview = this.inv.craftPreview(mode);
    fillSlotEl(this.craftResult, preview ? { id: preview.result, count: preview.count } : { id: AIR, count: 0 });
    this.craftResult.onpointerup = (e) => {
      e.preventDefault();
      if (!preview) return;
      const slots = mode === "3" ? this.inv.craft3 : this.inv.craft2;
      for (const s of slots) {
        if (s.count > 0) {
          s.count -= 1;
          if (s.count <= 0) {
            s.count = 0;
            s.id = AIR;
          }
        }
      }
      if (this.cursor.count === 0) {
        this.cursor = { id: preview.result, count: preview.count };
      } else if (this.cursor.id === preview.result) {
        const space = 64 - this.cursor.count;
        const n = Math.min(space, preview.count);
        this.cursor.count += n;
        if (n < preview.count) this.inv.add(preview.result, preview.count - n);
      } else {
        this.inv.add(preview.result, preview.count);
      }
      this.renderAll();
      this.onChange();
    };

    this.bagGrid.innerHTML = "";
    for (let i = HOTBAR_SIZE; i < this.inv.slots.length; i++) {
      const slot = this.inv.slots[i]!;
      const el = document.createElement("button");
      el.type = "button";
      fillSlotEl(el, slot);
      this.bindSlotPointer(el, slot);
      this.bagGrid.appendChild(el);
    }

    this.bagHotbar.innerHTML = "";
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slot = this.inv.slots[i]!;
      const el = document.createElement("button");
      el.type = "button";
      fillSlotEl(el, slot, i === this.inv.selected);
      this.bindSlotPointer(el, slot);
      this.bagHotbar.appendChild(el);
    }
  }

  private renderCursorGhost(): void {
    if (this.cursor.count <= 0) {
      this.cursorGhost.className = "cursor-ghost hidden";
      this.cursorGhost.innerHTML = "";
      return;
    }
    fillSlotEl(this.cursorGhost, this.cursor, false, "cursor-ghost");
  }
}
