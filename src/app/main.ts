import './style.css';
import { AssetPackage, GameRuntime, TouchControls, TouchOptions, loadImage, readUrl, readZip } from '../engine';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const message = $('message'), readout = $<HTMLPreElement>('readout'), stage = $('stage');
let runtime: GameRuntime | undefined, controls: TouchControls | undefined, debugOn = false;

// Optional tuning: ?deadzone=0.2&sensitivity=1.2&size=1.1&opacity=0.6&edge=24
function touchOptions(): Partial<TouchOptions> {
  const q = new URLSearchParams(location.search), out: Partial<TouchOptions> = {};
  const read = (name: string, key: 'deadZone' | 'sensitivity' | 'size' | 'opacity' | 'edge', lo: number, hi: number) => {
    const v = Number(q.get(name));
    if (q.has(name) && Number.isFinite(v)) out[key] = Math.min(hi, Math.max(lo, v));
  };
  read('deadzone', 'deadZone', 0, 0.6); read('sensitivity', 'sensitivity', 0.5, 2);
  read('size', 'size', 0.6, 1.5); read('opacity', 'opacity', 0.2, 1); read('edge', 'edge', 0, 80);
  return out;
}

const applyDebug = () => {
  readout.hidden = !debugOn;
  if (runtime) runtime.debug = { collision: debugOn, skeleton: debugOn, mesh: false, velocity: debugOn };
};

async function boot(pack: AssetPackage) {
  const character = pack.characters[0], scene = pack.scenes[0];
  if (!character || !scene) throw new Error('A package needs at least one character and one scene.');
  const image = await loadImage(character.texture);
  controls?.dispose(); runtime?.dispose();
  // A fresh canvas guarantees a fresh WebGL context after disposal.
  const canvas = document.createElement('canvas');
  canvas.id = 'view';
  stage.replaceChildren(canvas);
  const rt = runtime = new GameRuntime({
    canvas, image, scene, character: character.data,
    onFrame: s => {
      if (debugOn) readout.textContent = `pos ${s.x.toFixed(2)}, ${s.y.toFixed(2)}\nvel ${s.vx.toFixed(2)}, ${s.vy.toFixed(2)}\n${s.vertical} ${s.support ?? ''}\nanim ${s.anim}  facing ${s.facing > 0 ? 'right' : 'left'}\nframe ${s.frameMs.toFixed(1)} ms`;
      message.textContent = s.paused ? 'Paused' : '';
    },
  });
  controls = new TouchControls(stage, rt.input, { ...touchOptions(), onPause: () => { rt.paused = !rt.paused; } });
  applyDebug();
  rt.start();
  message.textContent = '';
  (window as any).__aureole = rt;
}

const showError = (e: unknown) => { message.textContent = `Could not load assets\n${(e as Error).message.slice(0, 600)}`; };
$('debug').addEventListener('click', () => { debugOn = !debugOn; applyDebug(); });
$<HTMLInputElement>('load').addEventListener('change', async e => {
  const input = e.target as HTMLInputElement, file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try { await boot(await readZip(new Uint8Array(await file.arrayBuffer()))); } catch (err) { showError(err); }
});
readUrl(`${import.meta.env.BASE_URL}assets/`).then(boot).catch(showError);
