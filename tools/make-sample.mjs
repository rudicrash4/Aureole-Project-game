// Generates the sample character (atlas + rig + clips) and the test scene.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const W = 128, H = 128, px = new Uint8Array(W * H * 4);
const rect = (x, y, w, h, [r, g, b]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px.set([r, g, b, 255], (j * W + i) * 4); };
const part = (x, y, w, h, fill) => { rect(x, y, w, h, [15, 23, 42]); rect(x + 2, y + 2, w - 4, h - 4, fill); };
const regions = [
  { name: 'head', x: 0, y: 0, w: 40, h: 40 }, { name: 'torso', x: 40, y: 0, w: 32, h: 48 },
  { name: 'arm_back', x: 72, y: 0, w: 16, h: 48 }, { name: 'arm_front', x: 88, y: 0, w: 16, h: 48 },
  { name: 'leg_back', x: 0, y: 48, w: 20, h: 56 }, { name: 'leg_front', x: 20, y: 48, w: 20, h: 56 },
];
const colors = { head: [251, 191, 139], torso: [56, 189, 248], arm_back: [2, 132, 199], arm_front: [125, 211, 252], leg_back: [71, 85, 105], leg_front: [148, 163, 184] };
for (const r of regions) part(r.x, r.y, r.w, r.h, colors[r.name]);
rect(2, 2, 36, 11, [234, 88, 12]); rect(2, 13, 9, 14, [234, 88, 12]); // hair
rect(27, 18, 5, 7, [15, 23, 42]); rect(28, 31, 9, 2, [190, 18, 60]); // eye (faces +x) and mouth
rect(42, 38, 28, 5, [250, 204, 21]); // belt
for (const x of [0, 20]) rect(x + 2, 94, 16, 8, [30, 41, 59]); // boots

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  let c = 0xffffffff; for (const b of body) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, out.length - 4);
  return out;
};
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 6, 0, 0, 0], 8);
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), y * (W * 4 + 1) + 1);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);

const UP = Math.PI / 2, DOWN = -Math.PI / 2, n = v => Math.round(v * 1e5) / 1e5;
// local transforms are expressed in the parent's rotated frame
const bone = (id, parent, x, y, rotation, length) => ({ id, name: id, parent, x: n(x), y: n(y), rotation: n(rotation), scaleX: 1, scaleY: 1, length });
const bones = [
  bone('root', null, 0, 0.75, 0, 0.15),
  bone('spine', 'root', 0, 0, UP, 0.55),
  bone('head', 'spine', 0.58, 0, 0, 0.4),
  bone('arm_back', 'spine', 0.47, 0, Math.PI, 0.3), bone('forearm_back', 'arm_back', 0.3, 0, 0, 0.28),
  bone('arm_front', 'spine', 0.47, 0, Math.PI, 0.3), bone('forearm_front', 'arm_front', 0.3, 0, 0, 0.28),
  bone('thigh_back', 'root', 0, 0, DOWN, 0.38), bone('shin_back', 'thigh_back', 0.38, 0, 0, 0.37),
  bone('thigh_front', 'root', 0, 0, DOWN, 0.38), bone('shin_front', 'thigh_front', 0.38, 0, 0, 0.37),
];

const vertices = [], triangles = [];
// A vertical strip of quads; `rows` = [[y, {bone: weight}]] from top to bottom.
const strip = (regionName, cx, width, top, bottom, rows) => {
  const r = regions.find(q => q.name === regionName), start = vertices.length;
  for (const [y, weights] of rows) {
    const v = r.y + (top - y) / (top - bottom) * r.h;
    for (const [dx, u] of [[-width / 2, r.x], [width / 2, r.x + r.w]])
      vertices.push({ x: n(cx + dx), y: n(y), u: n(u / W), v: n(v / H), weights: Object.entries(weights).map(([bone, w]) => ({ bone, w })) });
  }
  for (let i = 0; i < rows.length - 1; i++) { const a = start + i * 2; triangles.push([a, a + 2, a + 1], [a + 1, a + 2, a + 3]); }
};
const limb = (name, upper, lower, width, top, joint, bottom, parent) => strip(name, 0, width, top, bottom, [
  [top, parent ? { [upper]: 0.8, [parent]: 0.2 } : { [upper]: 1 }], [joint + 0.08, { [upper]: 0.85, [lower]: 0.15 }],
  [joint, { [upper]: 0.5, [lower]: 0.5 }], [joint - 0.08, { [upper]: 0.15, [lower]: 0.85 }], [bottom, { [lower]: 1 }],
]);
limb('arm_back', 'arm_back', 'forearm_back', 0.17, 1.28, 0.92, 0.64, 'spine');
limb('leg_back', 'thigh_back', 'shin_back', 0.24, 0.8, 0.37, 0, 'root');
strip('torso', 0, 0.44, 1.34, 0.68, [[1.34, { spine: 1 }], [1.0, { spine: 1 }], [0.78, { spine: 0.5, root: 0.5 }], [0.68, { root: 1 }]]);
strip('head', 0.02, 0.5, 1.8, 1.3, [[1.8, { head: 1 }], [1.3, { head: 1 }]]);
limb('leg_front', 'thigh_front', 'shin_front', 0.24, 0.8, 0.37, 0, 'root');
limb('arm_front', 'arm_front', 'forearm_front', 0.17, 1.28, 0.92, 0.64, 'spine');

// clips: {bone: [values at evenly spaced times]} -> rotation tracks; 'root.y' selects another channel
const clip = (id, duration, loop, tracks) => ({
  id, name: id, duration, loop,
  tracks: Object.entries(tracks).map(([key, values]) => {
    const [boneId, channel = 'rotation'] = key.split('.');
    return { bone: boneId, channel, keys: values.map((v, i) => ({ t: n(values.length > 1 ? duration * i / (values.length - 1) : 0), v, interp: 'smooth' })) };
  }),
});
const pose = (id, values, duration = 0.5) => clip(id, duration, false, Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [v]])));
const animations = [
  clip('idle', 1.6, true, { 'root.y': [0, -0.025, 0], spine: [0, -0.03, 0], head: [0, 0.03, 0], arm_front: [0.05, 0.12, 0.05], arm_back: [-0.05, -0.12, -0.05], forearm_front: [0.15, 0.2, 0.15], forearm_back: [0.15, 0.2, 0.15] }),
  clip('run', 0.56, true, {
    'root.y': [0, 0.06, 0, 0.06, 0], spine: [-0.18, -0.18, -0.18],
    thigh_front: [0.75, 0, -0.65, 0, 0.75], shin_front: [-0.15, -0.35, -0.6, -1.3, -0.15],
    thigh_back: [-0.65, 0, 0.75, 0, -0.65], shin_back: [-0.6, -1.3, -0.15, -0.35, -0.6],
    arm_front: [-0.7, 0, 0.8, 0, -0.7], arm_back: [0.8, 0, -0.7, 0, 0.8], forearm_front: [0.8, 0.9, 1.2, 0.9, 0.8], forearm_back: [1.2, 0.9, 0.8, 0.9, 1.2],
  }),
  pose('jump', { 'root.y': -0.08, thigh_front: 0.5, shin_front: -0.9, thigh_back: 0.2, shin_back: -0.7, arm_front: -0.5, arm_back: -0.5 }, 0.15),
  pose('rise', { spine: -0.05, thigh_front: 0.7, shin_front: -1.1, thigh_back: -0.1, shin_back: -0.35, arm_front: 2.3, arm_back: -0.4, forearm_front: 0.4 }),
  pose('apex', { thigh_front: 0.9, shin_front: -1.4, thigh_back: 0.4, shin_back: -1.1, arm_front: 1.4, arm_back: -1.2 }),
  pose('fall', { spine: 0.06, thigh_front: 0.35, shin_front: -0.4, thigh_back: -0.25, shin_back: -0.25, arm_front: 2.0, arm_back: -2.0, forearm_front: 0.5, forearm_back: -0.5 }),
  clip('land', 0.15, false, { 'root.y': [-0.18, 0], thigh_front: [0.7, 0], shin_front: [-1.25, 0], thigh_back: [0.45, 0], shin_back: [-1.1, 0], spine: [-0.25, 0] }),
];
const character = {
  schemaVersion: 1, type: 'character', id: 'sample_player', name: 'Sample Player',
  texture: { path: 'textures/atlas.png', width: W, height: H },
  regions: regions.map(r => ({ id: r.name, ...r, pivotX: 0.5, pivotY: 0.5 })),
  bones, mesh: { vertices, triangles },
  lookBones: [{ bone: 'head', weight: 0.4 }, { bone: 'spine', weight: 0.12 }],
  stateClips: Object.fromEntries(animations.map(a => [a.id, a.id])), animations,
};
const platform = (id, x, y, w, h, kind = 'solid', rotation = 0) => ({ id, x, y, w, h, rotation, kind });
const scene = {
  schemaVersion: 1, type: 'scene', id: 'player_platform_test', name: 'Platform Test',
  spawn: { x: -6, y: 0.1 }, bounds: { minX: -16, maxX: 16, minY: -3, maxY: 16 }, killY: -10,
  platforms: [
    platform('ground', 0, -1, 30, 2), platform('wall_left', -15.5, 5, 1, 10), platform('wall_right', 15.5, 5, 1, 10),
    platform('step', -1.5, 1.6, 4, 0.5, 'oneway'), platform('mid', 4, 3.4, 4, 0.5), platform('high', -3, 5.6, 4, 0.4, 'oneway'),
    platform('ramp', 10, 0.5, 5, 0.4, 'solid', 0.3),
  ],
};
const manifest = {
  schemaVersion: 1, engineVersion: '0.1.0',
  assets: [
    { id: character.id, type: 'character', path: 'characters/sample_player/character.json', dependencies: ['characters/sample_player/textures/atlas.png'] },
    { id: scene.id, type: 'scene', path: 'scenes/player_platform_test/scene.json', dependencies: [] },
  ],
};
const out = new URL('../public/assets/', import.meta.url);
const write = (path, data) => { const url = new URL(path, out); mkdirSync(new URL('.', url), { recursive: true }); writeFileSync(url, data); };
write('manifest.json', JSON.stringify(manifest, null, 1));
write('characters/sample_player/character.json', JSON.stringify(character, null, 1));
write('characters/sample_player/textures/atlas.png', png);
write('scenes/player_platform_test/scene.json', JSON.stringify(scene, null, 1));
