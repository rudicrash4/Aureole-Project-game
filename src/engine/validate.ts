import { ANIM_STATES, Issue } from './types';
import { SCHEMA_VERSION } from './version';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isObj = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): any[] => Array.isArray(v) ? v : [];
export const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function checker(asset: string) {
  const issues: Issue[] = [];
  const add = (path: string, message: string) => { issues.push({ asset, path, message }); };
  const nums = (o: any, path: string, keys: string[]) => keys.forEach(k => { if (!isNum(o?.[k])) add(`${path}.${k}`, 'must be a finite number'); });
  const ids = (items: any[], path: string) => {
    const seen = new Set<string>();
    items.forEach((it, i) => {
      if (!isStr(it?.id)) add(`${path}[${i}].id`, 'missing id');
      else if (seen.has(it.id)) add(`${path}[${i}].id`, `duplicate id "${it.id}"`);
      else seen.add(it.id);
    });
    return seen;
  };
  const header = (d: any, type: string) => {
    if (d.schemaVersion !== SCHEMA_VERSION) add('schemaVersion', `unsupported schema version ${d.schemaVersion} (engine supports ${SCHEMA_VERSION})`);
    if (d.type !== type) add('type', `expected "${type}"`);
    if (!isStr(d.id) || !ID_PATTERN.test(d.id)) add('id', 'must contain only letters, digits, _ or -');
  };
  return { issues, add, nums, ids, header };
}

export function validateCharacter(d: any): Issue[] {
  const c = checker(isStr(d?.id) ? d.id : 'character');
  const { add, nums, ids } = c;
  if (!isObj(d)) { add('', 'not a JSON object'); return c.issues; }
  c.header(d, 'character');
  if (!isStr(d.texture?.path)) add('texture.path', 'missing texture reference');
  nums(d.texture, 'texture', ['width', 'height']);
  for (const key of ['regions', 'bones', 'animations', 'lookBones']) if (!Array.isArray(d[key])) add(key, 'must be an array');
  if (!Array.isArray(d.mesh?.vertices) || !Array.isArray(d.mesh?.triangles)) add('mesh', 'needs vertices and triangles arrays');

  const regions = list(d.regions);
  ids(regions, 'regions');
  regions.forEach((r, i) => {
    nums(r, `regions[${i}]`, ['x', 'y', 'w', 'h', 'pivotX', 'pivotY']);
    if (r.w <= 0 || r.h <= 0 || r.x < 0 || r.y < 0 || r.x + r.w > d.texture?.width || r.y + r.h > d.texture?.height)
      add(`regions[${i}]`, `region "${r.name}" lies outside the texture`);
  });

  const bones = list(d.bones);
  const boneIds = ids(bones, 'bones');
  if (!bones.length) add('bones', 'character needs at least one bone');
  const parents = new Map(bones.map(b => [b?.id, b?.parent]));
  bones.forEach((b, i) => {
    nums(b, `bones[${i}]`, ['x', 'y', 'rotation', 'scaleX', 'scaleY', 'length']);
    if (b.scaleX === 0 || b.scaleY === 0) add(`bones[${i}]`, 'scale must not be zero');
    if (b.parent !== null && !boneIds.has(b.parent)) add(`bones[${i}].parent`, `missing parent bone "${b.parent}"`);
    const seen = new Set();
    for (let cur = b.id; cur; cur = parents.get(cur)) {
      if (seen.has(cur)) { add(`bones[${i}].parent`, 'bone hierarchy contains a cycle'); break; }
      seen.add(cur);
    }
  });

  const verts = list(d.mesh?.vertices);
  verts.forEach((v, i) => {
    const path = `mesh.vertices[${i}]`;
    nums(v, path, ['x', 'y', 'u', 'v']);
    if (v?.u < 0 || v?.u > 1 || v?.v < 0 || v?.v > 1) add(path, 'UV must be within 0..1');
    const w = list(v?.weights);
    if (!w.length) add(`${path}.weights`, 'vertex has no bone weights');
    else {
      if (w.length > 4) add(`${path}.weights`, 'more than 4 influences');
      w.forEach(x => {
        if (!boneIds.has(x.bone)) add(`${path}.weights`, `missing bone "${x.bone}"`);
        if (!isNum(x.w) || x.w < 0 || x.w > 1) add(`${path}.weights`, 'weight must be within 0..1');
      });
      if (Math.abs(w.reduce((s, x) => s + x.w, 0) - 1) > 0.01) add(`${path}.weights`, 'weights are not normalized (sum must be 1)');
    }
  });
  list(d.mesh?.triangles).forEach((t, i) => {
    const path = `mesh.triangles[${i}]`;
    if (!Array.isArray(t) || t.length !== 3 || t.some(n => !Number.isInteger(n) || n < 0 || n >= verts.length)) return add(path, 'invalid vertex index');
    const [a, b, e] = t.map(n => verts[n]);
    if (Math.abs((b.x - a.x) * (e.y - a.y) - (e.x - a.x) * (b.y - a.y)) < 1e-8) add(path, 'degenerate triangle');
  });

  const clips = list(d.animations);
  const clipIds = ids(clips, 'animations');
  clips.forEach((clip, i) => {
    if (!isNum(clip.duration) || clip.duration <= 0) add(`animations[${i}].duration`, 'must be greater than 0');
    list(clip.tracks).forEach((t, j) => {
      const path = `animations[${i}].tracks[${j}]`;
      if (!boneIds.has(t.bone)) add(`${path}.bone`, `missing bone "${t.bone}"`);
      if (!['rotation', 'x', 'y', 'scaleX', 'scaleY'].includes(t.channel)) add(`${path}.channel`, `unknown channel "${t.channel}"`);
      let last = -1;
      list(t.keys).forEach((k, n) => {
        if (!isNum(k.t) || !isNum(k.v) || k.t < 0 || k.t > clip.duration + 1e-6) add(`${path}.keys[${n}]`, 'invalid time or value');
        if (k.t <= last) add(`${path}.keys[${n}]`, 'keys must be in strictly increasing time order');
        if (!['linear', 'step', 'smooth'].includes(k.interp)) add(`${path}.keys[${n}].interp`, 'unknown interpolation');
        last = k.t;
      });
    });
  });
  ANIM_STATES.forEach(s => { if (!clipIds.has(d.stateClips?.[s])) add(`stateClips.${s}`, `missing animation clip "${d.stateClips?.[s]}"`); });
  list(d.lookBones).forEach((l, i) => { if (!boneIds.has(l.bone)) add(`lookBones[${i}].bone`, `missing bone "${l.bone}"`); });
  return c.issues;
}

export function validateScene(d: any): Issue[] {
  const c = checker(isStr(d?.id) ? d.id : 'scene');
  const { add, nums, ids } = c;
  if (!isObj(d)) { add('', 'not a JSON object'); return c.issues; }
  c.header(d, 'scene');
  nums(d.spawn, 'spawn', ['x', 'y']);
  nums(d.bounds, 'bounds', ['minX', 'maxX', 'minY', 'maxY']);
  if (d.bounds?.maxX <= d.bounds?.minX || d.bounds?.maxY <= d.bounds?.minY) add('bounds', 'max must be greater than min');
  if (!isNum(d.killY)) add('killY', 'must be a finite number');
  else if (d.spawn?.y <= d.killY) add('spawn.y', 'spawn is below killY');
  if (!Array.isArray(d.platforms)) add('platforms', 'must be an array');
  const platforms = list(d.platforms);
  ids(platforms, 'platforms');
  platforms.forEach((p, i) => {
    nums(p, `platforms[${i}]`, ['x', 'y', 'w', 'h', 'rotation']);
    if (p.w < 0.2 || p.h < 0.2) add(`platforms[${i}]`, 'width and height must be at least 0.2');
    if (p.kind !== 'solid' && p.kind !== 'oneway') add(`platforms[${i}].kind`, 'must be "solid" or "oneway"');
  });
  Object.entries(d.physics ?? {}).forEach(([k, v]) => { if (!isNum(v) || v < 0) add(`physics.${k}`, 'must be a non-negative number'); });
  return c.issues;
}
