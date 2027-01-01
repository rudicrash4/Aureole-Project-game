import type { PhysicsConfig, Platform, Scene } from './types';
import type { InputState } from './input';
import { approach, clamp } from './math';

export const DEFAULT_PHYSICS: PhysicsConfig = {
  bodyWidth: 0.7, bodyHeight: 1.7, runSpeed: 7, groundAccel: 60, groundFriction: 55, airAccel: 22,
  gravity: 30, jumpSpeed: 12, thrustAccel: 48, thrustMaxRise: 9,
  maxSpeedX: 14, maxRiseSpeed: 18, maxFallSpeed: 20, coyoteTime: 0.1, jumpBuffer: 0.12,
};
const LOOK_DEADZONE = 0.25;
const WALKABLE = 0.65; // min normal.y counted as ground (about 49 degrees)
const SKIN = 1e-4;

export interface Contact { x: number; y: number; nx: number; ny: number; platform: string }
export interface PlayerState {
  x: number; y: number; prevX: number; prevY: number; vx: number; vy: number; ax: number; ay: number;
  grounded: boolean; supportId: string | null; moveX: number; thrusting: boolean; facing: 1 | -1;
  lookPitch: number; timeSinceJump: number; timeSinceLand: number; spawnX: number; spawnY: number;
  contacts: Contact[];
}

interface Hit { nx: number; ny: number; depth: number }
/** Separating-axis test: player AABB (centre, half extents) against a rotated platform box. */
export function overlapBox(cx: number, cy: number, hw: number, hh: number, p: Platform): Hit | null {
  const c = Math.cos(p.rotation), s = Math.sin(p.rotation);
  const dx = cx - p.x, dy = cy - p.y;
  const axes: [number, number][] = [[0, 1], [1, 0], [-s, c], [c, s]];
  let best: Hit | null = null;
  for (const [ax, ay] of axes) {
    const ra = hw * Math.abs(ax) + hh * Math.abs(ay);
    const rb = (p.w / 2) * Math.abs(ax * c + ay * s) + (p.h / 2) * Math.abs(-ax * s + ay * c);
    const d = dx * ax + dy * ay;
    const depth = ra + rb - Math.abs(d);
    if (depth <= 0) return null;
    if (!best || depth < best.depth) best = { nx: d < 0 ? -ax : ax, ny: d < 0 ? -ay : ay, depth };
  }
  return best;
}

/** Height of a platform's top face at world x (clamped to the face). */
export function surfaceY(p: Platform, x: number): number {
  const c = Math.cos(p.rotation), s = Math.sin(p.rotation);
  const tx = p.x - s * p.h / 2, ty = p.y + c * p.h / 2;
  const half = Math.abs(c) * p.w / 2;
  return ty + (clamp(x, tx - half, tx + half) - tx) * (Math.abs(c) < 1e-6 ? 0 : s / c);
}

export class PlayerSim {
  config: PhysicsConfig;
  state!: PlayerState;
  private coyote = 0;
  private buffer = 0;

  constructor(public scene: Scene, overrides: Partial<PhysicsConfig> = {}) {
    this.config = { ...DEFAULT_PHYSICS, ...scene.physics, ...overrides };
    this.reset();
  }

  reset() {
    const { x, y } = this.scene.spawn;
    this.coyote = this.buffer = 0;
    this.state = {
      x, y, prevX: x, prevY: y, vx: 0, vy: 0, ax: 0, ay: 0, grounded: false, supportId: null, moveX: 0,
      thrusting: false, facing: 1, lookPitch: 0, timeSinceJump: 9, timeSinceLand: 9, spawnX: x, spawnY: y, contacts: [],
    };
  }

  step(input: InputState, dt: number) {
    const s = this.state, c = this.config;
    s.prevX = s.x; s.prevY = s.y;
    const vx0 = s.vx, vy0 = s.vy;
    s.moveX = clamp(input.moveX, -1, 1);
    s.timeSinceJump += dt; s.timeSinceLand += dt;

    // Facing: the look stick wins over movement; inside the dead zone the last facing is kept.
    const dir = Math.abs(input.lookX) > LOOK_DEADZONE ? input.lookX : Math.abs(s.moveX) > LOOK_DEADZONE ? s.moveX : 0;
    if (dir) s.facing = dir > 0 ? 1 : -1;
    s.lookPitch = input.lookMagnitude > LOOK_DEADZONE ? Math.atan2(input.lookY, Math.abs(input.lookX)) : 0;

    // Horizontal
    const target = s.moveX * c.runSpeed;
    if (s.grounded) {
      s.vx = approach(s.vx, target, (s.moveX ? c.groundAccel : c.groundFriction) * dt);
    } else if (s.moveX) {
      // Air control never brakes momentum that is already faster than the target in the same direction.
      if (!(Math.sign(s.vx) === Math.sign(target) && Math.abs(s.vx) > Math.abs(target))) s.vx = approach(s.vx, target, c.airAccel * dt);
    }

    // Jump (buffer + coyote)
    this.coyote = s.grounded ? c.coyoteTime : this.coyote - dt;
    this.buffer = input.jumpPressed ? c.jumpBuffer : this.buffer - dt;
    let jumped = false;
    if (this.buffer > 0 && this.coyote > 0) {
      s.vy = c.jumpSpeed; s.grounded = false; s.supportId = null;
      this.buffer = this.coyote = 0; s.timeSinceJump = 0; jumped = true;
    }

    // Gravity and thrust
    s.vy -= c.gravity * dt;
    s.thrusting = input.thrustHeld;
    if (s.thrusting && s.vy < c.thrustMaxRise) s.vy = Math.min(c.thrustMaxRise, s.vy + c.thrustAccel * dt);
    s.vx = clamp(s.vx, -c.maxSpeedX, c.maxSpeedX);
    s.vy = clamp(s.vy, -c.maxFallSpeed, c.maxRiseSpeed);

    this.move(dt, jumped);

    s.ax = (s.vx - vx0) / dt; s.ay = (s.vy - vy0) / dt;
    if (s.y < this.scene.killY) this.reset();
  }

  private move(dt: number, jumped: boolean) {
    const s = this.state;
    const wasGrounded = s.grounded;
    const fallSpeed = -s.vy;
    s.grounded = false; s.supportId = null; s.contacts.length = 0;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy)) * dt / 0.08));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const beforeX = s.x, beforeY = s.y;
      s.x += s.vx * h; s.y += s.vy * h;
      this.resolve(beforeX, beforeY);
    }
    // Stick to ground when walking off small steps or down slopes.
    if (wasGrounded && !s.grounded && !jumped && !s.thrusting && s.vy <= 0) {
      const { x, y, vy } = s;
      const drop = Math.abs(s.vx) * dt * 1.4 + 0.02;
      for (let d = 0.04; d <= drop + 0.04 && !s.grounded; d += 0.04) {
        s.y = y - Math.min(d, drop); s.vy = -0.01;
        this.resolve(x, y);
      }
      if (!s.grounded) { s.x = x; s.y = y; s.vy = vy; }
    }
    if (s.grounded && !wasGrounded && fallSpeed > 2) s.timeSinceLand = 0;
  }

  private resolve(beforeX: number, beforeY: number) {
    const s = this.state, hw = this.config.bodyWidth / 2, hh = this.config.bodyHeight / 2;
    for (const p of this.scene.platforms) {
      const hit = overlapBox(s.x, s.y + hh, hw, hh, p);
      if (!hit) continue;
      let { nx, ny, depth } = hit;
      if (p.kind === 'oneway') {
        // Solid only when arriving from above.
        const top = surfaceY(p, beforeX);
        const slack = Math.abs(Math.tan(p.rotation)) * hw + 0.02;
        if (s.vy > 0 || beforeY < top - slack) continue;
        if (ny < WALKABLE) { nx = 0; ny = 1; depth = surfaceY(p, s.x) - s.y; if (depth <= 0) continue; }
      }
      if (ny >= WALKABLE) {
        s.y += depth / ny + SKIN;
        if (s.vy <= 0) { s.vy = 0; s.grounded = true; s.supportId = p.id; }
      } else {
        s.x += nx * (depth + SKIN); s.y += ny * (depth + SKIN);
        const into = s.vx * nx + s.vy * ny;
        if (into < 0) { s.vx -= into * nx; s.vy -= into * ny; }
      }
      s.contacts.push({ x: s.x - nx * hw, y: s.y + hh - ny * hh, nx, ny, platform: p.id });
    }
  }
}
