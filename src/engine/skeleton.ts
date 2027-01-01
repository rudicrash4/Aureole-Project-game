import type { Bone, Character } from './types';
import { Mat, trs, mul, invert } from './math';

export interface BonePose { rotation: number; x: number; y: number; scaleX: number; scaleY: number }
export type Pose = Map<string, BonePose>;
export const identityPose = (): BonePose => ({ rotation: 0, x: 0, y: 0, scaleX: 1, scaleY: 1 });

/** Parents before children. Bones in a cycle or with a missing parent are treated as roots. */
export function sortBones(bones: Bone[]): Bone[] {
  const byId = new Map(bones.map(b => [b.id, b]));
  const out: Bone[] = [], seen = new Set<string>();
  const visit = (b: Bone) => {
    if (seen.has(b.id)) return;
    seen.add(b.id);
    const p = b.parent ? byId.get(b.parent) : undefined;
    if (p) visit(p);
    out.push(b);
  };
  bones.forEach(visit);
  return out;
}

/** World matrix per bone: parentWorld * T(bind + pose) * R * S. */
export function worldMatrices(bones: Bone[], pose?: Pose): Map<string, Mat> {
  const out = new Map<string, Mat>();
  for (const b of sortBones(bones)) {
    const p = pose?.get(b.id) ?? identityPose();
    const local = trs(b.x + p.x, b.y + p.y, b.rotation + p.rotation, b.scaleX * p.scaleX, b.scaleY * p.scaleY);
    const parent = b.parent ? out.get(b.parent) : undefined;
    out.set(b.id, parent ? mul(parent, local) : local);
  }
  return out;
}

/** Linear blend skinning. Writes x,y pairs into `out`. Unweighted vertices stay in bind position. */
export function skin(character: Character, pose: Pose | undefined, out?: Float32Array): Float32Array {
  const verts = character.mesh.vertices;
  const result = out && out.length === verts.length * 2 ? out : new Float32Array(verts.length * 2);
  const bind = worldMatrices(character.bones);
  const posed = worldMatrices(character.bones, pose);
  const skinMats = new Map<string, Mat>();
  for (const [id, m] of posed) skinMats.set(id, mul(m, invert(bind.get(id)!)));
  verts.forEach((v, i) => {
    let x = 0, y = 0, total = 0;
    for (const { bone, w } of v.weights) {
      const m = skinMats.get(bone);
      if (!m) continue;
      x += w * (m[0] * v.x + m[2] * v.y + m[4]);
      y += w * (m[1] * v.x + m[3] * v.y + m[5]);
      total += w;
    }
    result[i * 2] = total > 0 ? x / total : v.x;
    result[i * 2 + 1] = total > 0 ? y / total : v.y;
  });
  return result;
}
