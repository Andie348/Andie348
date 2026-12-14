import * as THREE from "three";
import type { World } from "./world";

const EYE_HEIGHT = 1.62;
const RADIUS = 0.3;
const HEIGHT = 1.75;
const GRAVITY = 22;
const JUMP = 8.2;
const SPEED = 5.4;
const SPRINT = 8.2;

export class Player {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = false;
  flying = false;

  constructor(spawn: { x: number; y: number; z: number }) {
    this.position.set(spawn.x, spawn.y, spawn.z);
  }

  get eye(): THREE.Vector3 {
    return this.position.clone().add(new THREE.Vector3(0, EYE_HEIGHT, 0));
  }

  applyLook(dx: number, dy: number, sensitivity = 0.0022): void {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const limit = Math.PI / 2 - 0.01;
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

    const speed = input.sprint ? SPRINT : SPEED;

    if (this.flying) {
      this.velocity.x = wish.x * speed * 1.4;
      this.velocity.z = wish.z * speed * 1.4;
      this.velocity.y = input.jump ? speed : input.sprint ? -speed : 0;
    } else {
      this.velocity.x = wish.x * speed;
      this.velocity.z = wish.z * speed;
      this.velocity.y -= GRAVITY * dt;
      if (input.jump && this.onGround) {
        this.velocity.y = JUMP;
        this.onGround = false;
      }
    }

    this.moveAxis(world, this.velocity.x * dt, 0);
    this.moveAxis(world, 0, this.velocity.z * dt);
    this.moveY(world, this.velocity.y * dt);
  }

  private moveAxis(world: World, dx: number, dz: number): void {
    this.position.x += dx;
    this.position.z += dz;
    if (this.collides(world)) {
      this.position.x -= dx;
      this.position.z -= dz;
      if (dx !== 0) this.velocity.x = 0;
      if (dz !== 0) this.velocity.z = 0;
    }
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
