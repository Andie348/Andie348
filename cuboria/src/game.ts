import * as THREE from "three";
import { AnimalSystem } from "./animals";
import { AIR, BLOCKS, HOTBAR_SIZE, type BlockId } from "./blocks";
import { playBreak, playDigHit, playPlace, playPickup, unlockAudio } from "./audio";
import { Inventory } from "./inventory";
import { ItemDrops } from "./items";
import { ChunkRenderer } from "./mesher";
import { Player } from "./player";
import { raycast, type Hit } from "./raycast";
import { crackTile, getAtlasTexture, tileUVs } from "./textures";
import { GameUI } from "./ui";
import { VIEW_CHUNKS, World } from "./world";

export interface GameHooks {
  onReady: (ui: GameUI, game: Game) => void;
  onHint: (text: string) => void;
}

export class Game {
  readonly world: World;
  readonly player: Player;
  readonly inventory: Inventory;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly highlight: THREE.LineSegments;
  ui!: GameUI;

  private chunks: ChunkRenderer;
  private keys = new Set<string>();
  private placeCooldown = 0;
  private attackCooldown = 0;
  private lookDx = 0;
  private lookDy = 0;
  private touchForward = 0;
  private touchStrafe = 0;
  private miningHeld = false;
  private placeHeld = false;
  private touchJump = false;
  private pointerLocked = false;
  private running = false;
  private last = 0;
  private hooks: GameHooks;
  private sun: THREE.DirectionalLight;
  private drops: ItemDrops;
  private animals: AnimalSystem;

  private mineTarget: { x: number; y: number; z: number } | null = null;
  private mineProgress = 0;
  private digSoundAcc = 0;
  /** Blocks double-toggle from touchend + synthetic click. */
  private invGateUntil = 0;
  private crackMesh: THREE.Mesh;
  private crackStage = -1;
  private canvasHost: HTMLElement;

  constructor(canvasHost: HTMLElement, hooks: GameHooks) {
    this.hooks = hooks;
    this.canvasHost = canvasHost;
    this.world = new World();
    this.player = new Player(this.world.findSpawn());
    this.inventory = new Inventory();

    this.scene = new THREE.Scene();
    this.scene.background = this.makeSkyTexture();
    this.scene.fog = new THREE.FogExp2(0xa3cce8, 0.008);

    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 160);
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    canvasHost.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xd5e4f2, 0.62));
    this.sun = new THREE.DirectionalLight(0xfff1d6, 1.15);
    this.sun.position.set(55, 90, 30);
    this.scene.add(this.sun);
    this.scene.add(new THREE.HemisphereLight(0xa8d0ff, 0x4a6b3a, 0.42));

    this.chunks = new ChunkRenderer(this.world);
    this.scene.add(this.chunks.root);
    this.chunks.sync(this.player.position.x, this.player.position.z, VIEW_CHUNKS);
    this.drops = new ItemDrops(this.scene);
    this.animals = new AnimalSystem(this.scene, this.world);

    const edge = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
    this.highlight = new THREE.LineSegments(
      edge,
      new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.92 }),
    );
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    this.crackMesh = this.makeCrackMesh();
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);

    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  get hotbarSlot(): number {
    return this.inventory.selected;
  }

  attachUI(hud: HTMLElement): void {
    this.ui = new GameUI(hud, this.inventory, () => {
      this.ui.renderHotbar();
    });
    this.hooks.onReady(this.ui, this);
  }

  start(): void {
    this.running = true;
    this.last = performance.now();
    this.ui.renderAll();
    this.ui.updateVitals(this.player.health, this.player.hunger, this.player.maxHealth, this.player.maxHunger);
    this.hooks.onHint(
      `Karte: ${this.world.profile.name} · Seed ${this.world.seed}` +
        (this.isTouch()
          ? " · Inventar · Hand: Erde/Holz/Blätter"
          : " · E Inventar · Hand nur weiche Blöcke · Spitzhacke für Stein"),
    );
    requestAnimationFrame((t) => this.frame(t));
  }

  dispose(): void {
    this.running = false;
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  setTouchMove(forward: number, strafe: number): void {
    this.touchForward = forward;
    this.touchStrafe = strafe;
  }

  addLook(dx: number, dy: number): void {
    this.lookDx += dx;
    this.lookDy += dy;
  }

  setMining(active: boolean): void {
    unlockAudio();
    this.miningHeld = active;
    if (!active) this.resetMining();
  }

  setPlacing(active: boolean): void {
    unlockAudio();
    this.placeHeld = active;
  }

  setJump(active: boolean): void {
    this.touchJump = active;
  }

  selectSlot(index: number): void {
    this.inventory.select(index);
    this.ui.renderHotbar();
  }

  toggleInventory(): void {
    const now = performance.now();
    if (now < this.invGateUntil) return;
    this.invGateUntil = now + 500;

    if (this.ui.inventoryOpen) {
      this.ui.closeInventory();
      if (!this.isTouch()) this.renderer.domElement.requestPointerLock();
    } else {
      document.exitPointerLock();
      this.ui.openInventory("2");
    }
  }

  private resetMining(): void {
    this.mineTarget = null;
    this.mineProgress = 0;
    this.digSoundAcc = 0;
    this.crackMesh.visible = false;
    this.crackStage = -1;
  }

  private makeCrackMesh(): THREE.Mesh {
    const geo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
    const mat = new THREE.MeshBasicMaterial({
      map: getAtlasTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.95,
      alphaTest: 0.05,
    });
    this.applyCrackUVs(geo, 0);
    return new THREE.Mesh(geo, mat);
  }

  private applyCrackUVs(geo: THREE.BufferGeometry, stage: number): void {
    const uvs = tileUVs(crackTile(stage));
    const attr = geo.getAttribute("uv") as THREE.BufferAttribute;
    for (let face = 0; face < 6; face++) {
      for (let i = 0; i < 4; i++) {
        const vi = face * 4 + i;
        const uv = uvs[i]!;
        attr.setXY(vi, uv[0], uv[1]);
      }
    }
    attr.needsUpdate = true;
  }

  private isTouch(): boolean {
    return matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
  }

  private makeSkyTexture(): THREE.Texture {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#5ea0d8");
    g.addColorStop(0.45, "#8ec4ea");
    g.addColorStop(0.75, "#c5dff2");
    g.addColorStop(1, "#e7f0e4");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private bindInput(): void {
    const el = this.renderer.domElement;

    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      unlockAudio();
      if (e.code === "KeyE") {
        e.preventDefault();
        this.toggleInventory();
      }
      if (e.code === "KeyF" && !this.ui.inventoryOpen) this.player.flying = !this.player.flying;
      const num = Number(e.key);
      if (num >= 1 && num <= HOTBAR_SIZE) this.selectSlot(num - 1);
      if (e.code === "Space" || e.code === "Tab") e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));

    // Capture-phase: pointerup + click (iOS sometimes skips pointerup on buttons).
    // invGateUntil prevents open-then-immediate-close from duplicate events.
    const onInvToggleEvent = (e: Event) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const btn = t.closest("[data-inv-toggle]");
      if (!btn) return;
      if (e instanceof PointerEvent && e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      unlockAudio();
      this.toggleInventory();
    };
    document.addEventListener("pointerup", onInvToggleEvent, true);
    document.addEventListener("click", onInvToggleEvent, true);

    el.addEventListener("click", () => {
      if (this.ui.inventoryOpen) return;
      if (!this.isTouch() && !this.pointerLocked) {
        unlockAudio();
        el.requestPointerLock();
      }
    });

    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === el;
      if (!this.pointerLocked) {
        this.setMining(false);
        this.setPlacing(false);
      }
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.pointerLocked || this.ui.inventoryOpen) return;
      this.lookDx += e.movementX;
      this.lookDy += e.movementY;
    });

    el.addEventListener("mousedown", (e) => {
      if (this.ui.inventoryOpen || !this.pointerLocked) return;
      if (e.button === 0) this.setMining(true);
      if (e.button === 2) this.setPlacing(true);
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.setMining(false);
      if (e.button === 2) this.setPlacing(false);
    });
    el.addEventListener("contextmenu", (e) => e.preventDefault());

    el.addEventListener(
      "wheel",
      (e) => {
        if (this.ui.inventoryOpen) return;
        e.preventDefault();
        const dir = e.deltaY > 0 ? 1 : -1;
        this.selectSlot((this.inventory.selected + dir + HOTBAR_SIZE) % HOTBAR_SIZE);
      },
      { passive: false },
    );
  }

  private resize(): void {
    const parent = this.canvasHost;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private sameBlock(a: { x: number; y: number; z: number } | null, hit: Hit | null): boolean {
    if (!a || !hit) return false;
    return a.x === hit.x && a.y === hit.y && a.z === hit.z;
  }

  private holdingPickaxe(): boolean {
    const slot = this.inventory.selectedSlot;
    if (slot.count <= 0) return false;
    return (BLOCKS[slot.id]?.toolPower ?? 0) > 0;
  }

  private toolPower(): number {
    if (!this.holdingPickaxe()) return 1;
    return BLOCKS[this.inventory.selectedSlot.id]?.toolPower ?? 1;
  }

  private tryHitAnimal(): boolean {
    if (this.attackCooldown > 0) return false;
    const hit = this.animals.raycast(this.player.eye, this.player.direction(), 3.5);
    if (!hit) return false;
    this.attackCooldown = 0.35;
    playDigHit();
    const pos = hit.animal.mesh.position.clone();
    const dead = this.animals.hurt(hit.animal, 3);
    if (dead) this.drops.spawn(22, pos.x, pos.y, pos.z);
    return true;
  }

  private updateMining(dt: number, hit: Hit | null): void {
    const holding = this.miningHeld || this.keys.has("KeyX");
    if (!holding) {
      if (this.mineProgress > 0) this.resetMining();
      return;
    }

    // Prefer animals when punching
    if (this.tryHitAnimal()) {
      this.resetMining();
      return;
    }

    if (!hit) {
      this.resetMining();
      return;
    }

    const id = this.world.get(hit.x, hit.y, hit.z) as BlockId;
    const def = BLOCKS[id];
    if (!def?.breakable) {
      this.resetMining();
      return;
    }

    if (!this.sameBlock(this.mineTarget, hit)) {
      this.mineTarget = { x: hit.x, y: hit.y, z: hit.z };
      this.mineProgress = 0;
      this.digSoundAcc = 0;
      this.crackStage = -1;
    }

    // Bare hand: only soft blocks (dirt, wood, leaves, sand, …). Stone/ores need pickaxe.
    if (def.needsPickaxe && !this.holdingPickaxe()) {
      this.mineProgress = 0;
      this.crackMesh.visible = false;
      this.crackStage = -1;
      this.digSoundAcc += dt;
      if (this.digSoundAcc >= 0.35) {
        this.digSoundAcc = 0;
        playDigHit();
      }
      return;
    }

    const power = def.needsPickaxe ? this.toolPower() : 1;
    this.mineProgress += dt * power;
    this.digSoundAcc += dt;
    if (this.digSoundAcc >= 0.18) {
      this.digSoundAcc = 0;
      playDigHit();
    }

    const stage = Math.min(4, Math.floor((this.mineProgress / def.hardness) * 5));
    if (stage !== this.crackStage) {
      this.crackStage = stage;
      this.applyCrackUVs(this.crackMesh.geometry, stage);
    }
    this.crackMesh.visible = true;
    this.crackMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

    if (this.mineProgress >= def.hardness) {
      const still = this.world.get(hit.x, hit.y, hit.z);
      if (still === id) {
        const dropId = def.drops || id;
        this.world.set(hit.x, hit.y, hit.z, AIR);
        this.drops.spawn(dropId, hit.x, hit.y, hit.z);
        playBreak();
      }
      this.resetMining();
    }
  }

  private updateUse(hit: Hit | null): void {
    if (!(this.placeHeld || this.keys.has("KeyC"))) return;
    if (this.placeCooldown > 0) return;

    // Open crafting table
    if (hit && this.world.get(hit.x, hit.y, hit.z) === 10) {
      this.placeCooldown = 0.3;
      this.setPlacing(false);
      document.exitPointerLock();
      this.ui.openInventory("3");
      return;
    }

    // Eat food
    const held = this.inventory.selectedSlot;
    const food = held.count > 0 ? BLOCKS[held.id]?.food : 0;
    if (food && food > 0 && this.player.hunger < this.player.maxHunger) {
      this.inventory.consumeSelected();
      this.player.feed(food);
      this.player.heal(1);
      this.placeCooldown = 0.4;
      playPickup();
      this.ui.renderHotbar();
      return;
    }

    if (!hit) return;
    const def = BLOCKS[held.id];
    if (!def?.placeable || held.count <= 0) return;

    const tx = hit.px;
    const ty = hit.py;
    const tz = hit.pz;
    if (this.world.get(tx, ty, tz) !== AIR) return;
    if (this.blockOverlapsPlayer(tx, ty, tz)) return;

    const placed = this.inventory.consumeSelected();
    if (placed == null) return;
    this.world.set(tx, ty, tz, placed);
    this.placeCooldown = 0.22;
    playPlace();
    this.ui.renderHotbar();
  }

  private frame(now: number): void {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;

    if (this.ui.inventoryOpen) {
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame((t) => this.frame(t));
      return;
    }

    if (this.lookDx || this.lookDy) {
      this.player.applyLook(this.lookDx, this.lookDy, this.isTouch() ? 0.0038 : 0.0028);
      this.lookDx = 0;
      this.lookDy = 0;
    }

    let forward = 0;
    let strafe = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) forward += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) forward -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) strafe += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) strafe -= 1;
    forward += this.touchForward;
    strafe += this.touchStrafe;

    this.player.update(dt, this.world, {
      forward: Math.max(-1, Math.min(1, forward)),
      strafe: Math.max(-1, Math.min(1, strafe)),
      jump: this.keys.has("Space") || this.touchJump,
      sprint: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"),
    });

    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    this.animals.update(dt);

    const hit = raycast(this.world, this.player);
    if (hit) {
      this.highlight.visible = true;
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      this.highlight.visible = false;
    }

    this.updateMining(dt, hit);
    this.updateUse(hit);

    this.drops.update(dt, this.player.position, this.inventory, this.world, () => {
      this.ui.renderHotbar();
    });

    this.chunks.sync(this.player.position.x, this.player.position.z, VIEW_CHUNKS);

    this.ui.updateVitals(this.player.health, this.player.hunger, this.player.maxHealth, this.player.maxHunger);

    const eye = this.player.eye;
    this.camera.position.copy(eye);
    this.camera.lookAt(eye.clone().add(this.player.direction()));
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame((t) => this.frame(t));
  }

  private blockOverlapsPlayer(x: number, y: number, z: number): boolean {
    const px = this.player.position.x;
    const py = this.player.position.y;
    const pz = this.player.position.z;
    const r = 0.3;
    const h = 1.75;
    return (
      px + r > x &&
      px - r < x + 1 &&
      py + h > y &&
      py < y + 1 &&
      pz + r > z &&
      pz - r < z + 1
    );
  }
}
