import { AIR, HOTBAR, type BlockId } from "./blocks";

export const SLOT_COUNT = 8;
export const STACK_MAX = 64;

export interface Slot {
  id: BlockId;
  count: number;
}

export class Inventory {
  readonly slots: Slot[];
  selected = 0;

  constructor() {
    // Starter packs so placing works immediately; mined blocks stack here too.
    this.slots = HOTBAR.map((id) => ({ id, count: id === 1 || id === 2 ? 32 : 16 }));
  }

  get selectedSlot(): Slot {
    return this.slots[this.selected]!;
  }

  select(index: number): void {
    if (index < 0 || index >= SLOT_COUNT) return;
    this.selected = index;
  }

  /** Add broken/picked block into hotbar. Returns leftover count. */
  add(id: BlockId, amount = 1): number {
    if (id === AIR || amount <= 0) return amount;
    let left = amount;

    for (const slot of this.slots) {
      if (slot.id === id && slot.count > 0 && slot.count < STACK_MAX) {
        const space = STACK_MAX - slot.count;
        const n = Math.min(space, left);
        slot.count += n;
        left -= n;
        if (left <= 0) return 0;
      }
    }

    for (const slot of this.slots) {
      if (slot.count === 0 || slot.id === AIR) {
        const n = Math.min(STACK_MAX, left);
        slot.id = id;
        slot.count = n;
        left -= n;
        if (left <= 0) return 0;
      }
    }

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
      // keep block type icon for empty stack of that type
    }
    return id;
  }
}
