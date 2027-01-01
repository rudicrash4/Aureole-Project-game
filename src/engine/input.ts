export interface InputState {
  moveX: number; moveY: number; lookX: number; lookY: number; lookMagnitude: number;
  jumpPressed: boolean; jumpHeld: boolean; thrustHeld: boolean; resetPressed: boolean;
}
export const emptyInput = (): InputState => ({
  moveX: 0, moveY: 0, lookX: 0, lookY: 0, lookMagnitude: 0,
  jumpPressed: false, jumpHeld: false, thrustHeld: false, resetPressed: false,
});

/** Converts a pixel offset (y down) into a normalized stick vector (y up) with radial dead zone. */
export function normalizeStick(dx: number, dy: number, radius: number, deadZone = 0.15, sensitivity = 1) {
  const len = Math.hypot(dx, dy);
  const raw = Math.min(1, len / radius);
  if (raw <= deadZone || len === 0) return { x: 0, y: 0, magnitude: 0 };
  const magnitude = Math.min(1, ((raw - deadZone) / (1 - deadZone)) * sensitivity);
  return { x: (dx / len) * magnitude, y: (-dy / len) * magnitude, magnitude };
}

/** Holds continuous values and queued one-shot events until the simulation consumes them. */
export class InputController {
  readonly state = emptyInput();
  consume(): InputState {
    const snapshot = { ...this.state };
    this.state.jumpPressed = this.state.resetPressed = false;
    return snapshot;
  }
  releaseAll() { Object.assign(this.state, emptyInput()); }
}
