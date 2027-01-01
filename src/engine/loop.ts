import { FIXED_DT } from './version';
/** Fixed-timestep accumulator. Large gaps (tab suspension) are clamped. */
export class FixedStepper {
  private acc = 0;
  constructor(public dt = FIXED_DT, public maxFrame = 0.25) {}
  advance(elapsed: number, step: (dt: number) => void): number {
    this.acc += Math.min(Math.max(elapsed, 0), this.maxFrame);
    while (this.acc >= this.dt - 1e-9) { step(this.dt); this.acc -= this.dt; }
    return Math.max(0, this.acc / this.dt); // render interpolation factor
  }
  clear() { this.acc = 0; }
}
