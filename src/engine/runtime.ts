import type { Character, Scene } from './types';
import { PlayerSim } from './physics';
import { Animator, applyLook, samplePose } from './animation';
import { skin, Pose } from './skeleton';
import { InputController } from './input';
import { FixedStepper } from './loop';
import { Renderer2D, Line } from './renderer';
import { boxLines, meshLines, platformLines, skeletonLines } from './debug';
import { clamp } from './math';

export interface DebugFlags { collision: boolean; skeleton: boolean; mesh: boolean; velocity: boolean }
export interface RuntimeSnapshot {
  x: number; y: number; vx: number; vy: number; ax: number; ay: number; grounded: boolean; support: string | null;
  vertical: 'grounded' | 'rising' | 'falling'; anim: string; facing: number; thrusting: boolean; moveX: number; frameMs: number; paused: boolean;
}
export interface RuntimeOptions { canvas: HTMLCanvasElement; character: Character; image: TexImageSource; scene: Scene; onFrame?: (s: RuntimeSnapshot) => void }

/** The playable runtime: fixed-step simulation, animation, skinning and rendering. */
export class GameRuntime {
  readonly input = new InputController();
  readonly sim: PlayerSim;
  readonly renderer: Renderer2D;
  debug: DebugFlags = { collision: false, skeleton: false, mesh: false, velocity: false };
  paused = false;
  /** Forces one clip (looped) instead of the state machine; for previews. */
  previewClip: string | null = null;
  private animator = new Animator();
  private stepper = new FixedStepper();
  private pose: Pose = new Map();
  private positions?: Float32Array;
  private raf = 0;
  private last = 0;
  private time = 0;
  private frameMs = 0;
  private camX: number;
  private camY: number;
  private observer: ResizeObserver;

  constructor(private options: RuntimeOptions) {
    this.sim = new PlayerSim(options.scene);
    this.renderer = new Renderer2D(options.canvas);
    this.renderer.setPlatforms(options.scene.platforms);
    this.renderer.setCharacter(options.character, options.image);
    this.camX = options.scene.spawn.x; this.camY = options.scene.spawn.y + 1.5;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(options.canvas);
    this.resize();
  }

  get animState() { return this.animator.state; }

  private resize() {
    const c = this.options.canvas;
    this.renderer.resize(c.clientWidth, c.clientHeight);
    this.render(0, 1);
  }

  /** One fixed simulation step. */
  step(dt: number) {
    const input = this.input.consume();
    if (input.resetPressed) this.reset();
    this.sim.step(input, dt);
    const s = this.sim.state;
    this.time += dt;
    const character = this.options.character;
    this.pose = this.animator.update(character, { grounded: s.grounded, vx: s.vx, vy: s.vy, timeSinceJump: s.timeSinceJump, timeSinceLand: s.timeSinceLand }, dt);
    if (this.previewClip) this.pose = samplePose(character.animations.find(a => a.id === this.previewClip), this.time);
    this.pose = applyLook(this.pose, character, s.lookPitch);
  }

  reset() { this.sim.reset(); this.animator.reset(); }

  start() {
    if (this.raf) return;
    this.last = performance.now();
    const frame = (now: number) => {
      this.raf = requestAnimationFrame(frame);
      const elapsed = (now - this.last) / 1000;
      this.last = now;
      if (document.hidden) return;
      let alpha = 1;
      if (this.paused) {
        this.stepper.clear();
        const pending = this.input.consume();
        if (pending.resetPressed) this.reset();
      } else alpha = this.stepper.advance(elapsed, dt => this.step(dt));
      this.frameMs += (elapsed * 1000 - this.frameMs) * 0.05;
      this.render(Math.min(elapsed, 0.1), alpha);
      this.options.onFrame?.(this.snapshot());
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.stepper.clear(); }

  render(dt: number, alpha: number) {
    const s = this.sim.state, r = this.renderer, b = this.options.scene.bounds;
    const x = s.prevX + (s.x - s.prevX) * alpha, y = s.prevY + (s.y - s.prevY) * alpha;
    r.view.halfHeight = clamp(4.8 * Math.max(1, 1.6 / (r.width / r.height)), 4.8, 9);
    const hh = r.view.halfHeight, hw = hh * r.width / r.height;
    const k = dt ? 1 - Math.exp(-10 * dt) : 1;
    const fit = (v: number, lo: number, hi: number) => lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi);
    this.camX += (fit(x, b.minX + hw, b.maxX - hw) - this.camX) * k;
    this.camY += (fit(y + 1.5, b.minY + hh, b.maxY - hh) - this.camY) * k;
    r.view.x = this.camX; r.view.y = this.camY;

    const character = this.options.character;
    this.positions = skin(character, this.pose, this.positions);
    r.updateCharacter(this.positions, x, y, s.facing);

    const lines: Line[] = [];
    const c = this.sim.config;
    if (this.debug.collision) {
      lines.push(...platformLines(this.options.scene.platforms), ...boxLines(x, y + c.bodyHeight / 2, c.bodyWidth, c.bodyHeight, 0, 0xf87171));
      for (const t of s.contacts) lines.push({ x1: t.x, y1: t.y, x2: t.x + t.nx * 0.5, y2: t.y + t.ny * 0.5, color: 0xffffff });
    }
    if (this.debug.mesh) lines.push(...meshLines(character, this.positions, x, y, s.facing));
    if (this.debug.skeleton) lines.push(...skeletonLines(character, this.pose, x, y, s.facing));
    if (this.debug.velocity) {
      const cy = y + c.bodyHeight / 2;
      lines.push({ x1: x, y1: cy, x2: x + s.vx * 0.2, y2: cy + s.vy * 0.2, color: 0xe879f9 });
      lines.push({ x1: x, y1: cy, x2: x + s.ax * 0.03, y2: cy + s.ay * 0.03, color: 0xfb923c });
    }
    r.setLines(lines);
    r.render();
  }

  snapshot(): RuntimeSnapshot {
    const s = this.sim.state;
    return {
      x: s.x, y: s.y, vx: s.vx, vy: s.vy, ax: s.ax, ay: s.ay, grounded: s.grounded, support: s.supportId,
      vertical: s.grounded ? 'grounded' : s.vy > 0 ? 'rising' : 'falling', anim: this.animator.state,
      facing: s.facing, thrusting: s.thrusting, moveX: s.moveX, frameMs: this.frameMs, paused: this.paused,
    };
  }

  dispose() { this.stop(); this.observer.disconnect(); this.renderer.dispose(); }
}
