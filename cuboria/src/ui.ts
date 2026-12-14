import { AIR, BLOCKS, HOTBAR_SIZE, type BlockId } from "./blocks";
import type { Inventory, Slot } from "./inventory";
import { tileIndexFor, tilePreviewDataUrl } from "./textures";

export type CraftMode = "none" | "2" | "3";

function iconFor(id: BlockId): string {
  if (!id) return "";
  const face = id === 1 || id === 5 || id === 8 || id === 10 ? "side" : "top";
  return tilePreviewDataUrl(tileIndexFor(id, face), 2);
}

function fillSlotEl(el: HTMLElement, slot: Slot, selected = false): void {
  el.className = "inv-slot" + (selected ? " active" : "") + (slot.count <= 0 ? " empty" : "");
  el.title = slot.count > 0 ? `${BLOCKS[slot.id]?.name ?? "?"} ×${slot.count}` : "";
  el.innerHTML = "";
  if (slot.count > 0 && slot.id) {
    const img = document.createElement("img");
    img.className = "swatch";
    img.draggable = false;
    img.src = iconFor(slot.id);
    el.appendChild(img);
    const c = document.createElement("span");
    c.className = "count";
    c.textContent = String(slot.count);
    el.appendChild(c);
  }
}

export class GameUI {
  private vitals: HTMLElement;
  private hotbar: HTMLElement;
  private invPanel: HTMLElement;
  private craftLabel: HTMLElement;
  private craftGrid: HTMLElement;
  private craftResult: HTMLElement;
  private bagGrid: HTMLElement;
  private cursorGhost: HTMLElement;
  private hint: HTMLElement;

  craftMode: CraftMode = "none";
  cursor: Slot = { id: AIR, count: 0 };
  private inv: Inventory;
  private onChange: () => void;

  constructor(hud: HTMLElement, inv: Inventory, onChange: () => void) {
    this.inv = inv;
    this.onChange = onChange;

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
          <span class="inv-sub" id="craftLabel">2×2 Werkeln</span>
          <button type="button" class="inv-close" id="invClose">Schließen (E)</button>
        </div>
        <div class="craft-wrap">
          <div class="craft-grid" id="craftGrid"></div>
          <div class="craft-arrow">→</div>
          <button type="button" class="inv-slot result" id="craftResult"></button>
        </div>
        <div class="bag-grid" id="bagGrid"></div>
        <p class="inv-help">Klicken: Item aufnehmen/ablegen · Ergebnis klicken zum Craften · Werkbank: 3×3</p>
      </div>
    `;
    hud.appendChild(this.invPanel);

    this.craftLabel = this.invPanel.querySelector("#craftLabel")!;
    this.craftGrid = this.invPanel.querySelector("#craftGrid")!;
    this.craftResult = this.invPanel.querySelector("#craftResult")!;
    this.bagGrid = this.invPanel.querySelector("#bagGrid")!;

    this.cursorGhost = document.createElement("div");
    this.cursorGhost.className = "cursor-ghost hidden";
    document.body.appendChild(this.cursorGhost);

    this.invPanel.querySelector("#invClose")!.addEventListener("click", () => this.closeInventory());

    document.addEventListener("mousemove", (e) => {
      if (this.cursor.count <= 0) return;
      this.cursorGhost.style.left = `${e.clientX + 12}px`;
      this.cursorGhost.style.top = `${e.clientY + 12}px`;
    });

    this.renderAll();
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
      btn.className = "slot" + (i === this.inv.selected ? " active" : "");
      btn.dataset.index = String(i);
      fillSlotEl(btn, slot, i === this.inv.selected);
      btn.className = "slot" + (i === this.inv.selected ? " active" : "");
      if (slot.count > 0) {
        const img = document.createElement("img");
        img.className = "swatch";
        img.draggable = false;
        img.src = iconFor(slot.id);
        btn.appendChild(img);
        const c = document.createElement("span");
        c.className = "count";
        c.textContent = String(slot.count);
        btn.appendChild(c);
      }
      btn.addEventListener("click", () => {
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
    this.craftLabel.textContent = mode === "3" ? "3×3 Werkbank" : "2×2 Werkeln";
    this.invPanel.classList.remove("hidden");
    this.renderAll();
  }

  closeInventory(): void {
    // Return leftover craft items to inventory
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
    this.cursorGhost.classList.add("hidden");
    this.renderAll();
    this.onChange();
  }

  private clickSlot(slot: Slot): void {
    if (this.cursor.count === 0) {
      if (slot.count <= 0) return;
      this.cursor = { id: slot.id, count: slot.count };
      slot.id = AIR;
      slot.count = 0;
    } else if (slot.count === 0 || slot.id === AIR) {
      slot.id = this.cursor.id;
      slot.count = this.cursor.count;
      this.cursor = { id: AIR, count: 0 };
    } else if (slot.id === this.cursor.id) {
      const space = 64 - slot.count;
      const n = Math.min(space, this.cursor.count);
      slot.count += n;
      this.cursor.count -= n;
      if (this.cursor.count <= 0) this.cursor = { id: AIR, count: 0 };
    } else {
      const tmp = { id: slot.id, count: slot.count };
      slot.id = this.cursor.id;
      slot.count = this.cursor.count;
      this.cursor = tmp;
    }
    this.renderAll();
    this.onChange();
  }

  renderAll(): void {
    this.renderHotbar();
    this.renderCursorGhost();
    if (this.craftMode === "none") return;

    const craftSlots = this.craftMode === "3" ? this.inv.craft3 : this.inv.craft2;
    const size = this.craftMode === "3" ? 3 : 2;
    this.craftGrid.style.gridTemplateColumns = `repeat(${size}, 52px)`;
    this.craftGrid.innerHTML = "";
    craftSlots.forEach((slot, i) => {
      const el = document.createElement("button");
      el.type = "button";
      fillSlotEl(el, slot);
      el.addEventListener("click", () => this.clickSlot(slot));
      this.craftGrid.appendChild(el);
      void i;
    });

    const mode = this.craftMode === "3" ? "3" : "2";
    const preview = this.inv.craftPreview(mode);
    fillSlotEl(this.craftResult, preview ? { id: preview.result, count: preview.count } : { id: AIR, count: 0 });
    this.craftResult.onclick = () => {
      if (!preview) return;
      this.inv.takeCraft(mode);
      this.renderAll();
      this.onChange();
    };

    this.bagGrid.innerHTML = "";
    for (let i = HOTBAR_SIZE; i < this.inv.slots.length; i++) {
      const slot = this.inv.slots[i]!;
      const el = document.createElement("button");
      el.type = "button";
      fillSlotEl(el, slot);
      el.addEventListener("click", () => this.clickSlot(slot));
      this.bagGrid.appendChild(el);
    }
    // also show hotbar row inside panel
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const slot = this.inv.slots[i]!;
      const el = document.createElement("button");
      el.type = "button";
      fillSlotEl(el, slot, i === this.inv.selected);
      el.addEventListener("click", () => this.clickSlot(slot));
      this.bagGrid.appendChild(el);
    }
  }

  private renderCursorGhost(): void {
    if (this.cursor.count <= 0) {
      this.cursorGhost.classList.add("hidden");
      this.cursorGhost.innerHTML = "";
      return;
    }
    this.cursorGhost.classList.remove("hidden");
    fillSlotEl(this.cursorGhost, this.cursor);
  }
}
