import * as THREE from "three";
import type { World } from "./world";

const EYE_HEIGHT = 1.62;
const RADIUS = 0.28;
const HEIGHT = 1.75;
const GRAVITY = 26;
const JUMP = 8.2;
const WALK = 4.35;
const SPRINT = 6.4;
const ACCEL = 18;
const FRICTION = 14;

export class Player {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = false;
  flying = false;
  health = 20;
  hunger = 20;
  readonly maxHealth = 20;
  readonly maxHunger = 20;
  private hungerAcc = 0;
  private fallStartY = 0;
  private wasGrounded = true;

  constructor(spawn: { x: number; y: number; z: number }) {
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.fallStartY = spawn.y;
  }

  heal(n: number): void {
    this.health = Math.min(this.maxHealth, this.health + n);
  }

  feed(n: number): void {
    this.hunger = Math.min(this.maxHunger, this.hunger + n);
  }

  hurt(n: number): void {
    if (this.flying) return;
    this.health = Math.max(0, this.health - n);
  }

  get eye(): THREE.Vector3 {
    return this.position.clone().add(new THREE.Vector3(0, EYE_HEIGHT, 0));
  }

  applyLook(dx: number, dy: number, sensitivity = 0.0009): void {
    // Soften large spikes (touch jitter / mouse leaps)
    const maxStep = 28;
    const cx = Math.max(-maxStep, Math.min(maxStep, dx));
    const cy = Math.max(-maxStep, Math.min(maxStep, dy));
    this.yaw -= cx * sensitivity;
    this.pitch -= cy * sensitivity;
    const limit = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  direction(): THREE.Vector3 {
    const c = Math.cos(this.pitch);
    return new THREE.Vector3(
      -Math.sin(this.yaw) * c,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * c,
    ).normalize();
  }

  update(
    dt: number,
    world: World,
    input: { forward: number; strafe: number; jump: boolean; sprint: boolean },
  ): void {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = forward.multiplyScalar(input.forward).add(right.multiplyScalar(input.strafe));
    if (wish.lengthSq() > 0) wish.normalize();

    const speed = input.sprint && this.hunger > 2 ? SPRINT : WALK;

    if (this.flying) {
      this.velocity.x = wish.x * speed * 1.5;
      this.velocity.z = wish.z * speed * 1.5;
      this.velocity.y = input.jump ? speed : input.sprint ? -speed : 0;
    } else {
      const targetX = wish.x * speed;
      const targetZ = wish.z * speed;
      // Exponential approach — feels smoother than linear accel
      const rate = wish.lengthSq() > 0 ? ACCEL : FRICTION;
      const t = 1 - Math.exp(-rate * dt);
      this.velocity.x += (targetX - this.velocity.x) * t;
      this.velocity.z += (targetZ - this.velocity.z) * t;
      this.velocity.y -= GRAVITY * dt;
      if (input.jump && this.onGround) {
        this.velocity.y = JUMP;
        this.onGround = false;
      }
    }

    this.moveWithStep(world, this.velocity.x * dt, 0);
    this.moveWithStep(world, 0, this.velocity.z * dt);
    this.moveY(world, this.velocity.y * dt);

    const moving = wish.lengthSq() > 0;
    this.hungerAcc += dt * (input.sprint && moving ? 0.28 : moving ? 0.06 : 0.015);
    if (this.hungerAcc >= 1) {
      this.hungerAcc = 0;
      if (this.hunger > 0) this.hunger = Math.max(0, this.hunger - 1);
      else this.hurt(1);
    }

    if (!this.onGround && this.wasGrounded) this.fallStartY = this.position.y;
    if (this.onGround && !this.wasGrounded) {
      const fallen = this.fallStartY - this.position.y;
      if (fallen > 3.5) this.hurt(Math.floor(fallen - 3));
    }
    this.wasGrounded = this.onGround;
  }

  /** Horizontal move with Minecraft-like 1-block auto step-up. */
  private moveWithStep(world: World, dx: number, dz: number): void {
    if (dx === 0 && dz === 0) return;
    this.position.x += dx;
    this.position.z += dz;
    if (!this.collides(world)) return;

    this.position.x -= dx;
    this.position.z -= dz;

    if (this.onGround || this.velocity.y <= 0.01) {
      this.position.y += 1.01;
      this.position.x += dx;
      this.position.z += dz;
      if (!this.collides(world)) {
        for (let i = 0; i < 12; i++) {
          this.position.y -= 0.08;
          if (this.collides(world)) {
            this.position.y += 0.08;
            break;
          }
        }
        this.velocity.y = 0;
        this.onGround = true;
        return;
      }
      this.position.x -= dx;
      this.position.z -= dz;
      this.position.y -= 1.01;
    }

    if (dx !== 0) this.velocity.x = 0;
    if (dz !== 0) this.velocity.z = 0;
  }

  private moveY(world: World, dy: number): void {
    this.position.y += dy;
    if (this.collides(world)) {
      this.position.y -= dy;
      if (dy < 0) {
        this.onGround = true;
        this.velocity.y = 0;
      } else {
        this.velocity.y = 0;
      }
    } else if (dy !== 0) {
      this.onGround = false;
    }
  }

  private collides(world: World): boolean {
    const minX = Math.floor(this.position.x - RADIUS);
    const maxX = Math.floor(this.position.x + RADIUS);
    const minY = Math.floor(this.position.y);
    const maxY = Math.floor(this.position.y + HEIGHT);
    const minZ = Math.floor(this.position.z - RADIUS);
    const maxZ = Math.floor(this.position.z + RADIUS);

    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }
}
