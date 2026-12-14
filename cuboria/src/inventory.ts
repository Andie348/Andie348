import { AIR, HOTBAR_SIZE, INV_SIZE, type BlockId } from "./blocks";
import { matchRecipe } from "./crafting";

export const STACK_MAX = 64;

export interface Slot {
  id: BlockId;
  count: number;
}

function emptySlot(): Slot {
  return { id: AIR, count: 0 };
}

export class Inventory {
  /** 0–8 hotbar, 9+ bag storage */
  readonly slots: Slot[];
  /** 2×2 inventory crafting */
  readonly craft2: Slot[];
  /** 3×3 table crafting */
  readonly craft3: Slot[];
  selected = 0;

  constructor() {
    this.slots = Array.from({ length: INV_SIZE }, () => emptySlot());
    this.craft2 = Array.from({ length: 4 }, () => emptySlot());
    this.craft3 = Array.from({ length: 9 }, () => emptySlot());
  }

  get selectedSlot(): Slot {
    return this.slots[this.selected]!;
  }

  select(index: number): void {
    if (index < 0 || index >= HOTBAR_SIZE) return;
    this.selected = index;
  }

  add(id: BlockId, amount = 1): number {
    if (id === AIR || amount <= 0) return amount;
    let left = amount;

    const tryStack = (slot: Slot) => {
      if (slot.id === id && slot.count > 0 && slot.count < STACK_MAX) {
        const n = Math.min(STACK_MAX - slot.count, left);
        slot.count += n;
        left -= n;
      }
    };
    const tryEmpty = (slot: Slot) => {
      if (left <= 0) return;
      if (slot.count === 0 || slot.id === AIR) {
        const n = Math.min(STACK_MAX, left);
        slot.id = id;
        slot.count = n;
        left -= n;
      }
    };

    // Prefer hotbar first, then bag
    for (let i = 0; i < HOTBAR_SIZE && left > 0; i++) tryStack(this.slots[i]!);
    for (let i = HOTBAR_SIZE; i < INV_SIZE && left > 0; i++) tryStack(this.slots[i]!);
    for (let i = 0; i < HOTBAR_SIZE && left > 0; i++) tryEmpty(this.slots[i]!);
    for (let i = HOTBAR_SIZE; i < INV_SIZE && left > 0; i++) tryEmpty(this.slots[i]!);

    return left;
  }

  canPlaceSelected(): boolean {
    const s = this.selectedSlot;
    return s.count > 0 && s.id !== AIR;
  }

  consumeSelected(): BlockId | null {
    const s = this.selectedSlot;
    if (s.count <= 0 || s.id === AIR) return null;
    const id = s.id;
    s.count -= 1;
    if (s.count <= 0) {
      s.count = 0;
      s.id = AIR;
    }
    return id;
  }

  takeOne(slot: Slot): BlockId {
    if (slot.count <= 0 || slot.id === AIR) return AIR;
    const id = slot.id;
    slot.count -= 1;
    if (slot.count <= 0) {
      slot.count = 0;
      slot.id = AIR;
    }
    return id;
  }

  setSlot(slot: Slot, id: BlockId, count: number): void {
    if (count <= 0 || id === AIR) {
      slot.id = AIR;
      slot.count = 0;
    } else {
      slot.id = id;
      slot.count = Math.min(STACK_MAX, count);
    }
  }

  craftPreview(which: "2" | "3"): { result: BlockId; count: number } | null {
    const slots = which === "2" ? this.craft2 : this.craft3;
    const grid = slots.map((s) => (s.count > 0 ? s.id : AIR));
    return matchRecipe(grid, which);
  }

  /** Take crafted item into inventory; consume pattern once. */
  takeCraft(which: "2" | "3"): boolean {
    const preview = this.craftPreview(which);
    if (!preview) return false;
    const slots = which === "2" ? this.craft2 : this.craft3;
    for (const s of slots) {
      if (s.count > 0) {
        s.count -= 1;
        if (s.count <= 0) {
          s.count = 0;
          s.id = AIR;
        }
      }
    }
    const left = this.add(preview.result, preview.count);
    return left === 0;
  }

  hotbarSlots(): Slot[] {
    return this.slots.slice(0, HOTBAR_SIZE);
  }
}
