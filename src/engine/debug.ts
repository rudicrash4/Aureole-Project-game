import type { Character, Platform } from './types';
import type { Line } from './renderer';
import { Pose, worldMatrices } from './skeleton';
import { apply } from './math';

export function boxLines(x: number, y: number, w: number, h: number, rot: number, color: number): Line[] {
  const c = Math.cos(rot), s = Math.sin(rot);
  const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
  return pts.map((p, i) => ({ x1: p[0], y1: p[1], x2: pts[(i + 1) % 4][0], y2: pts[(i + 1) % 4][1], color }));
}
export const platformLines = (platforms: Platform[], color = 0x22c55e) => platforms.flatMap(p => boxLines(p.x, p.y, p.w, p.h, p.rotation, color));

export function skeletonLines(character: Character, pose: Pose | undefined, x = 0, y = 0, facing = 1, color = 0xfacc15): Line[] {
  const out: Line[] = [];
  const mats = worldMatrices(character.bones, pose);
  for (const b of character.bones) {
    const m = mats.get(b.id)!;
    const [x1, y1] = apply(m, 0, 0), [x2, y2] = apply(m, b.length, 0);
    out.push({ x1: x + x1 * facing, y1: y + y1, x2: x + x2 * facing, y2: y + y2, color });
    out.push(...boxLines(x + x1 * facing, y + y1, 0.07, 0.07, 0, color));
  }
  return out;
}

export function meshLines(character: Character, positions: Float32Array, x = 0, y = 0, facing = 1, color = 0x38bdf8): Line[] {
  const out: Line[] = [];
  for (const t of character.mesh.triangles) for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3];
    out.push({ x1: x + positions[a * 2] * facing, y1: y + positions[a * 2 + 1], x2: x + positions[b * 2] * facing, y2: y + positions[b * 2 + 1], color });
  }
  return out;
}
