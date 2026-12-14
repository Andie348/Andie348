import * as THREE from "three";
import { AIR, BLOCKS, HOTBAR, type BlockId } from "./blocks";
import { buildWorldMesh, disposeWorldMesh } from "./mesher";
import { Player } from "./player";
import { raycast } from "./raycast";
import { World } from "./world";

export interface GameHooks {
  onHotbarChange: (index: number) => void;
  onHint: (text: string) => void;
}

export class Game {
  readonly world: World;
  readonly player: Player;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly highlight: THREE.LineSegments;

  private terrain: THREE.Group;
  private dirty = false;
  private keys = new Set<string>();
  private hotbarIndex = 0;
  private breakCooldown = 0;
  private placeCooldown = 0;
  private lookDx = 0;
  private lookDy = 0;
  private touchForward = 0;
  private touchStrafe = 0;
  private wantBreak = false;
  private wantPlace = false;
  private touchJump = false;
  private pointerLocked = false;
  private running = false;
  private last = 0;
  private hooks: GameHooks;
  private sun: THREE.DirectionalLight;

  constructor(canvasHost: HTMLElement, hooks: GameHooks) {
    this.hooks = hooks;
    this.world = new World();
    this.player = new Player(this.world.findSpawn());

    this.scene = new THREE.Scene();
    this.scene.background = this.makeSkyTexture();
    this.scene.fog = new THREE.FogExp2(0xa3cce8, 0.011);

    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 220);
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    canvasHost.appendChild(this.renderer.domElement);

    const ambient = new THREE.AmbientLight(0xd5e4f2, 0.62);
    this.scene.add(ambient);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 1.15);
    this.sun.position.set(55, 90, 30);
    this.scene.add(this.sun);

    const hemi = new THREE.HemisphereLight(0xa8d0ff, 0x4a6b3a, 0.42);
    this.scene.add(hemi);

    this.terrain = buildWorldMesh(this.world);
    this.scene.add(this.terrain);

    const edge = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
    this.highlight = new THREE.LineSegments(
      edge,
      new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.92 }),
    );
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  get selectedBlock(): BlockId {
    return HOTBAR[this.hotbarIndex]!;
  }

  get hotbarSlot(): number {
    return this.hotbarIndex;
  }

  start(): void {
    this.running = true;
    this.last = performance.now();
    this.hooks.onHotbarChange(this.hotbarIndex);
    this.hooks.onHint(this.isTouch() ? "Joystick · Ziehen zum Umschauen" : "Klick zum Start · WASD bewegen");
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

  requestBreak(): void {
    this.wantBreak = true;
  }

  requestPlace(): void {
    this.wantPlace = true;
  }

  setJump(active: boolean): void {
    this.touchJump = active;
  }

  selectSlot(index: number): void {
    if (index < 0 || index >= HOTBAR.length) return;
    this.hotbarIndex = index;
    this.hooks.onHotbarChange(index);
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
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private bindInput(): void {
    const el = this.renderer.domElement;

    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (e.code === "KeyF") this.player.flying = !this.player.flying;
      const num = Number(e.key);
      if (num >= 1 && num <= HOTBAR.length) this.selectSlot(num - 1);
      if (["Space", "Tab"].includes(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));

    el.addEventListener("click", () => {
      if (!this.isTouch() && !this.pointerLocked) {
        el.requestPointerLock();
      }
    });

    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === el;
      this.hooks.onHint(
        this.pointerLocked
          ? "Linksklick abbauen · Rechtsklick setzen · 1–8 Blöcke · F fliegen"
          : "Klick zum Sperren der Maus",
      );
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.pointerLocked) return;
      this.lookDx += e.movementX;
      this.lookDy += e.movementY;
    });

    el.addEventListener("mousedown", (e) => {
      if (!this.pointerLocked) return;
      if (e.button === 0) this.wantBreak = true;
      if (e.button === 2) this.wantPlace = true;
    });
    el.addEventListener("contextmenu", (e) => e.preventDefault());

    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const dir = e.deltaY > 0 ? 1 : -1;
        this.selectSlot((this.hotbarIndex + dir + HOTBAR.length) % HOTBAR.length);
      },
      { passive: false },
    );
  }

  private resize(): void {
    const parent = this.renderer.domElement.parentElement!;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private rebuildTerrain(): void {
    this.scene.remove(this.terrain);
    disposeWorldMesh(this.terrain);
    this.terrain = buildWorldMesh(this.world);
    this.scene.add(this.terrain);
    this.dirty = false;
  }

  private frame(now: number): void {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;

    if (this.lookDx || this.lookDy) {
      this.player.applyLook(this.lookDx, this.lookDy, this.isTouch() ? 0.0035 : 0.0022);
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

    this.breakCooldown = Math.max(0, this.breakCooldown - dt);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);

    const hit = raycast(this.world, this.player);
    if (hit) {
      this.highlight.visible = true;
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      this.highlight.visible = false;
    }

    if (this.wantBreak && hit && this.breakCooldown <= 0) {
      const id = this.world.get(hit.x, hit.y, hit.z);
      if (id !== AIR && BLOCKS[id]?.breakable) {
        this.world.set(hit.x, hit.y, hit.z, AIR);
        this.dirty = true;
        this.breakCooldown = 0.18;
      }
    }
    if (this.wantPlace && hit && this.placeCooldown <= 0) {
      const tx = hit.px;
      const ty = hit.py;
      const tz = hit.pz;
      if (this.world.get(tx, ty, tz) === AIR && !this.blockOverlapsPlayer(tx, ty, tz)) {
        this.world.set(tx, ty, tz, this.selectedBlock);
        this.dirty = true;
        this.placeCooldown = 0.18;
      }
    }
    this.wantBreak = false;
    this.wantPlace = false;

    if (this.dirty) this.rebuildTerrain();

    const eye = this.player.eye;
    this.camera.position.copy(eye);
    const target = eye.clone().add(this.player.direction());
    this.camera.lookAt(target);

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
