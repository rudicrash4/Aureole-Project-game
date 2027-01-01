import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  Animator, AssetError, FixedStepper, InputController, PlayerSim, Platform, Scene, Character, FIXED_DT,
  emptyInput, normalizeStick, readPackage, readZip, zipPackage, selectState, skin, validateCharacter, validateScene, samplePose,
} from '../src/engine';

const asset = (p: string) => new Uint8Array(readFileSync(new URL(`../public/assets/${p}`, import.meta.url)));
const json = (p: string) => JSON.parse(readFileSync(new URL(`../public/assets/${p}`, import.meta.url), 'utf8'));
const character: Character = json('characters/sample_player/character.json');
const scene: Scene = json('scenes/player_platform_test/scene.json');
const box = (id: string, x: number, y: number, w: number, h: number, kind: Platform['kind'] = 'solid', rotation = 0): Platform => ({ id, x, y, w, h, kind, rotation });
const world = (platforms: Platform[], spawn = { x: 0, y: 0.05 }): Scene => ({ ...scene, spawn, platforms, killY: -10 });
const ground = box('ground', 0, -1, 40, 2);
const run = (sim: PlayerSim, seconds: number, input: Partial<ReturnType<typeof emptyInput>> = {}) => {
  for (let i = 0; i < Math.round(seconds / FIXED_DT); i++) sim.step({ ...emptyInput(), ...input, jumpPressed: i === 0 && !!input.jumpPressed }, FIXED_DT);
};
const settled = (platforms = [ground], spawn?: { x: number; y: number }) => { const s = new PlayerSim(world(platforms, spawn)); run(s, 1); return s; };

describe('input', () => {
  it('normalizes with a radial dead zone and y up', () => {
    expect(normalizeStick(3, 0, 50).magnitude).toBe(0);
    expect(normalizeStick(500, 0, 50).x).toBeCloseTo(1);
    expect(normalizeStick(0, -50, 50).y).toBeCloseTo(1);
  });
  it('consumes one-shot events once and releases everything', () => {
    const c = new InputController();
    c.state.jumpPressed = true; c.state.thrustHeld = true;
    expect(c.consume().jumpPressed).toBe(true);
    expect(c.consume().jumpPressed).toBe(false);
    c.releaseAll();
    expect(c.consume().thrustHeld).toBe(false);
  });
});

describe('physics', () => {
  it('lands and stays grounded', () => {
    const s = settled();
    expect(s.state.grounded).toBe(true);
    expect(s.state.y).toBeCloseTo(0, 2);
    expect(s.state.supportId).toBe('ground');
  });
  it('accelerates to run speed and stops by friction', () => {
    const s = settled();
    run(s, 0.5, { moveX: 1 });
    expect(s.state.vx).toBeCloseTo(s.config.runSpeed);
    run(s, 0.5);
    expect(s.state.vx).toBe(0);
  });
  it('jumps repeatedly with the same height', () => {
    const s = settled();
    const apex = () => { let max = 0; s.step({ ...emptyInput(), jumpPressed: true }, FIXED_DT); for (let i = 0; i < 90; i++) { s.step(emptyInput(), FIXED_DT); max = Math.max(max, s.state.y); } return max; };
    const a = apex(), b = apex();
    expect(a).toBeGreaterThan(2);
    expect(b).toBeCloseTo(a, 5);
  });
  it('keeps upward momentum after thrust release', () => {
    const s = settled();
    run(s, 0.5, { thrustHeld: true });
    const { y, vy } = s.state;
    expect(vy).toBeGreaterThan(5);
    run(s, 0.1);
    expect(s.state.vy).toBeGreaterThan(0);
    expect(s.state.vy).toBeLessThan(vy);
    expect(s.state.y).toBeGreaterThan(y);
  });
  it('does not brake faster-than-run momentum in the air', () => {
    const s = settled([ground], { x: 0, y: 8 });
    const t = new PlayerSim(world([ground], { x: 0, y: 8 }));
    t.state.vx = 11;
    run(t, 0.2, { moveX: 1 });
    expect(t.state.vx).toBeCloseTo(11);
    expect(s.state.grounded).toBe(true);
  });
  it('collides with walls and undersides', () => {
    const s = settled([ground, box('wall', 4, 2, 1, 4)]);
    run(s, 2, { moveX: 1 });
    expect(s.state.x).toBeCloseTo(3.5 - s.config.bodyWidth / 2, 2);
    const c = settled([ground, box('ceil', 0, 2.5, 4, 0.5)]);
    let max = 0;
    for (let i = 0; i < 60; i++) { c.step({ ...emptyInput(), thrustHeld: true }, FIXED_DT); max = Math.max(max, c.state.y); }
    expect(max).toBeLessThanOrEqual(2.25 - c.config.bodyHeight + 0.01);
  });
  it('passes up through a one-way platform and lands on it', () => {
    const s = settled([ground, box('one', 0, 2, 4, 0.4, 'oneway')]);
    s.step({ ...emptyInput(), jumpPressed: true }, FIXED_DT);
    run(s, 1.5);
    expect(s.state.supportId).toBe('one');
    expect(s.state.y).toBeCloseTo(2.2, 2);
  });
  it('does not tunnel through thin platforms at terminal velocity', () => {
    const s = new PlayerSim(world([box('thin', 0, 0, 6, 0.2)], { x: 0, y: 12 }));
    s.state.vy = -20;
    run(s, 2);
    expect(s.state.y).toBeCloseTo(0.1, 2);
  });
  it('walks off an edge and falls', () => {
    const s = settled([box('ledge', 0, -0.5, 2, 1)]);
    run(s, 0.5, { moveX: 1 });
    expect(s.state.grounded).toBe(false);
    expect(s.state.vy).toBeLessThan(0);
  });
  it('stays on a slope going up and down without sliding', () => {
    const s = settled([ground, box('ramp', 5, 0, 6, 0.4, 'solid', 0.3)], { x: 5, y: 3 });
    const x = s.state.x;
    run(s, 0.5);
    expect(s.state.grounded).toBe(true);
    expect(s.state.x).toBeCloseTo(x, 3);
    for (const dir of [1, -1]) for (let i = 0; i < 15; i++) { s.step({ ...emptyInput(), moveX: dir }, FIXED_DT); expect(s.state.grounded).toBe(true); }
  });
  it('resets when falling out and on request', () => {
    const s = new PlayerSim(world([], { x: 2, y: 3 }));
    run(s, 0.85);
    expect(s.state.y).toBeGreaterThan(s.scene.killY);
    run(s, 0.3);
    expect(s.state.y).toBeGreaterThan(-4);
    s.reset();
    expect([s.state.x, s.state.y, s.state.vx, s.state.vy]).toEqual([2, 3, 0, 0]);
  });
  it('gives identical results at 30 and 120 render fps', () => {
    const simulate = (fps: number) => {
      const s = new PlayerSim(scene), stepper = new FixedStepper();
      for (let i = 0; i < fps * 2; i++) stepper.advance(1 / fps, dt => s.step({ ...emptyInput(), moveX: 1 }, dt));
      return s.state.x;
    };
    expect(simulate(30)).toBeCloseTo(simulate(120), 6);
  });
  it('keeps facing inside the dead zone and lets look win over move', () => {
    const s = settled();
    run(s, 0.1, { moveX: -1 });
    expect(s.state.facing).toBe(-1);
    run(s, 0.1, { moveX: 0.1 });
    expect(s.state.facing).toBe(-1);
    run(s, 0.1, { moveX: -1, lookX: 1, lookMagnitude: 1 });
    expect(s.state.facing).toBe(1);
  });
});

describe('animation and skinning', () => {
  const m = { grounded: true, vx: 0, vy: 0, timeSinceJump: 9, timeSinceLand: 9 };
  it('selects states from motion', () => {
    expect(selectState(m)).toBe('idle');
    expect(selectState({ ...m, vx: 5 })).toBe('run');
    expect(selectState({ ...m, timeSinceLand: 0 })).toBe('land');
    expect(selectState({ ...m, grounded: false, vy: 8 })).toBe('rise');
    expect(selectState({ ...m, grounded: false, vy: 0 })).toBe('apex');
    expect(selectState({ ...m, grounded: false, vy: -8 })).toBe('fall');
    expect(selectState({ ...m, grounded: false, timeSinceJump: 0 })).toBe('jump');
  });
  it('reproduces bind positions without a pose and deforms with one', () => {
    const bind = skin(character, undefined);
    character.mesh.vertices.forEach((v, i) => { expect(bind[i * 2]).toBeCloseTo(v.x, 4); expect(bind[i * 2 + 1]).toBeCloseTo(v.y, 4); });
    const posed = skin(character, new Animator().update(character, { ...m, vx: 7 }, 0.2));
    expect(posed.some((v, i) => Math.abs(v - bind[i]) > 0.1)).toBe(true);
  });
  it('interpolates keys', () => {
    const clip = { id: 'c', name: 'c', duration: 1, loop: false, tracks: [{ bone: 'a', channel: 'x' as const, keys: [{ t: 0, v: 0, interp: 'step' as const }, { t: 0.5, v: 2, interp: 'linear' as const }, { t: 1, v: 4, interp: 'linear' as const }] }] };
    expect(samplePose(clip, 0.25).get('a')!.x).toBe(0);
    expect(samplePose(clip, 0.75).get('a')!.x).toBe(3);
    expect(samplePose(clip, 5).get('a')!.x).toBe(4);
  });
});

describe('assets', () => {
  it('validates the sample assets and loads them', async () => {
    expect(validateCharacter(character)).toEqual([]);
    expect(validateScene(scene)).toEqual([]);
    const pack = await readPackage(async p => asset(p));
    expect(pack.characters[0].data.id).toBe('sample_player');
    const again = await readZip(zipPackage(pack));
    expect(again).toEqual(pack);
  });
  it('reports the asset and field of broken data', async () => {
    const bad: any = structuredClone(character);
    bad.mesh.triangles[0] = [0, 0, 999];
    bad.mesh.vertices[1].weights = [{ bone: 'nope', w: 0.5 }];
    bad.bones[0].parent = 'head';
    const messages = validateCharacter(bad).map(i => `${i.path}: ${i.message}`).join('\n');
    for (const needle of ['mesh.triangles[0]', 'missing bone "nope"', 'not normalized', 'cycle']) expect(messages).toContain(needle);
    expect(validateScene({ ...scene, platforms: [box('a', 0, 0, 0, 1)] })[0].path).toBe('platforms[0]');
    await expect(readPackage(async p => p === 'manifest.json' ? asset(p) : undefined)).rejects.toThrow(AssetError);
  });
});
