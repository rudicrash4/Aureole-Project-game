import type { AnimState, Character, Clip, Keyframe } from './types';
import { Pose, identityPose } from './skeleton';
import { clamp } from './math';

export function sampleKeys(keys: Keyframe[], t: number, fallback: number): number {
  if (!keys.length) return fallback;
  if (t <= keys[0].t) return keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (t < b.t) {
      const a = keys[i - 1];
      if (a.interp === 'step') return a.v;
      let k = (t - a.t) / (b.t - a.t);
      if (a.interp === 'smooth') k = k * k * (3 - 2 * k);
      return a.v + (b.v - a.v) * k;
    }
  }
  return keys[keys.length - 1].v;
}

export function clipTime(clip: Clip, time: number): number {
  if (clip.duration <= 0) return 0;
  return clip.loop ? ((time % clip.duration) + clip.duration) % clip.duration : clamp(time, 0, clip.duration);
}

/** Evaluates a clip at `time`. Values are offsets from bind pose (scale channels are multipliers). */
export function samplePose(clip: Clip | undefined, time: number): Pose {
  const pose: Pose = new Map();
  if (!clip) return pose;
  const t = clipTime(clip, time);
  for (const track of clip.tracks) {
    let p = pose.get(track.bone);
    if (!p) pose.set(track.bone, p = identityPose());
    p[track.channel] = sampleKeys(track.keys, t, p[track.channel]);
  }
  return pose;
}

export function blendPoses(a: Pose, b: Pose, k: number): Pose {
  const out: Pose = new Map();
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const p = a.get(id) ?? identityPose(), q = b.get(id) ?? identityPose();
    out.set(id, {
      rotation: p.rotation + (q.rotation - p.rotation) * k,
      x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k,
      scaleX: p.scaleX + (q.scaleX - p.scaleX) * k, scaleY: p.scaleY + (q.scaleY - p.scaleY) * k,
    });
  }
  return out;
}

export interface MotionInfo { grounded: boolean; vx: number; vy: number; timeSinceJump: number; timeSinceLand: number }
export function selectState(m: MotionInfo): AnimState {
  if (!m.grounded) {
    if (m.timeSinceJump < 0.12) return 'jump';
    if (m.vy > 1.5) return 'rise';
    return m.vy > -1.5 ? 'apex' : 'fall';
  }
  if (Math.abs(m.vx) > 0.4) return 'run';
  return m.timeSinceLand < 0.15 ? 'land' : 'idle';
}

const BLEND = 0.08;
export class Animator {
  state: AnimState = 'idle';
  private time = 0;
  private from: Pose = new Map();
  private current: Pose = new Map();
  private blend = BLEND;

  update(character: Character, motion: MotionInfo, dt: number): Pose {
    const next = selectState(motion);
    if (next !== this.state) { this.state = next; this.from = this.current; this.time = 0; this.blend = 0; }
    const speed = this.state === 'run' ? clamp(Math.abs(motion.vx) / 6, 0.4, 1.6) : 1;
    this.time += dt * speed;
    this.blend += dt;
    const clip = character.animations.find(c => c.id === character.stateClips[this.state]);
    const target = samplePose(clip, this.time);
    this.current = this.blend < BLEND ? blendPoses(this.from, target, this.blend / BLEND) : target;
    return this.current;
  }

  reset() { this.state = 'idle'; this.time = 0; this.blend = BLEND; this.current = new Map(); }
}

/** Adds the vertical look pose on top of an animation pose. */
export function applyLook(pose: Pose, character: Character, pitch: number): Pose {
  if (!pitch) return pose;
  const out = new Map(pose);
  for (const { bone, weight } of character.lookBones) {
    const p = { ...(out.get(bone) ?? identityPose()) };
    p.rotation += pitch * weight;
    out.set(bone, p);
  }
  return out;
}
