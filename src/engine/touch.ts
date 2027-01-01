import { InputController, normalizeStick } from './input';

export interface TouchOptions { deadZone: number; sensitivity: number; size: number; opacity: number; edge: number; keyboard: boolean; onPause?: () => void }
const DEFAULTS: TouchOptions = { deadZone: 0.15, sensitivity: 1, size: 1, opacity: 0.75, edge: 14, keyboard: true };

const CSS = `
.au-touch{position:absolute;inset:0;pointer-events:none;user-select:none;-webkit-user-select:none;z-index:5;--s:1;--e:14px;--u:min(calc(1vmin*var(--s)),calc(4.6px*var(--s)))}
.au-touch>*{position:absolute;pointer-events:auto;touch-action:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.au-stick{width:calc(var(--u)*34);height:calc(var(--u)*34);border-radius:50%;border:2px solid #ffffff88;background:#0b122066;bottom:calc(var(--e) + env(safe-area-inset-bottom))}
.au-stick i{position:absolute;left:50%;top:50%;width:44%;height:44%;margin:-22% 0 0 -22%;border-radius:50%;background:#ffffffcc}
.au-left{left:calc(var(--e) + env(safe-area-inset-left))}
.au-right{right:calc(var(--e) + env(safe-area-inset-right))}
.au-btn{display:grid;place-items:center;border-radius:50%;border:2px solid #ffffff99;background:#0b122099;color:#fff;font:600 13px system-ui,sans-serif;padding:0}
.au-btn.on{background:#38bdf8cc}
.au-jump,.au-thrust{width:calc(var(--u)*18);height:calc(var(--u)*18)}
.au-jump{right:calc(var(--e) + env(safe-area-inset-right) + var(--u)*36);bottom:calc(var(--e) + env(safe-area-inset-bottom))}
.au-thrust{right:calc(var(--e) + env(safe-area-inset-right) + var(--u)*8);bottom:calc(var(--e) + env(safe-area-inset-bottom) + var(--u)*37)}
.au-reset,.au-pause{width:48px;height:48px;top:calc(8px + env(safe-area-inset-top));font-size:11px}
.au-reset{right:calc(10px + env(safe-area-inset-right))}
.au-pause{right:calc(66px + env(safe-area-inset-right))}
`;

/** DOM overlay writing into an InputController. Each control owns exactly one pointer id. */
export class TouchControls {
  readonly root: HTMLDivElement;
  private releasers: (() => void)[] = [];
  private cleanup: (() => void)[] = [];

  constructor(host: HTMLElement, private input: InputController, options: Partial<TouchOptions> = {}) {
    const o = { ...DEFAULTS, ...options };
    if (!document.getElementById('au-touch-css')) {
      const style = document.createElement('style');
      style.id = 'au-touch-css'; style.textContent = CSS; document.head.append(style);
    }
    this.root = document.createElement('div');
    this.root.className = 'au-touch';
    this.root.style.setProperty('--s', String(o.size));
    this.root.style.setProperty('--e', `${o.edge}px`);
    this.root.style.opacity = String(o.opacity);
    host.append(this.root);
    const s = input.state;
    this.stick('au-left', o, (x) => { s.moveX = x; });
    this.stick('au-right', o, (x, y, m) => { s.lookX = x; s.lookY = y; s.lookMagnitude = m; });
    this.button('au-jump', 'JUMP', () => { s.jumpPressed = true; s.jumpHeld = true; }, () => { s.jumpHeld = false; });
    this.button('au-thrust', 'THRUST', () => { s.thrustHeld = true; }, () => { s.thrustHeld = false; });
    this.button('au-reset', 'RESET', () => { s.resetPressed = true; });
    if (o.onPause) this.button('au-pause', 'PAUSE', o.onPause);

    const release = () => this.releaseAll();
    this.listen(window, 'blur', release);
    this.listen(window, 'resize', release);
    this.listen(window, 'orientationchange', release);
    this.listen(document, 'visibilitychange', release);
    this.listen(this.root, 'contextmenu', e => e.preventDefault());
    if (o.keyboard) this.keyboard();
  }

  private listen(target: EventTarget, type: string, fn: (e: any) => void) {
    target.addEventListener(type, fn);
    this.cleanup.push(() => target.removeEventListener(type, fn));
  }

  private pointer(el: HTMLElement, down: (e: PointerEvent) => void, move: (e: PointerEvent) => void, up: () => void) {
    let id: number | null = null;
    const end = (e?: PointerEvent) => {
      if (id === null || (e && e.pointerId !== id)) return;
      id = null; el.classList.remove('on'); up();
    };
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (id !== null) return;
      id = e.pointerId;
      try { el.setPointerCapture(id); } catch { /* synthetic pointer */ }
      el.classList.add('on'); down(e);
    });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    this.releasers.push(() => end());
  }

  private stick(cls: string, o: TouchOptions, set: (x: number, y: number, m: number) => void) {
    const base = document.createElement('div');
    base.className = `au-stick ${cls}`;
    const thumb = document.createElement('i');
    base.append(thumb); this.root.append(base);
    const move = (e: PointerEvent) => {
      const r = base.getBoundingClientRect(), radius = r.width / 2;
      const dx = e.clientX - (r.left + radius), dy = e.clientY - (r.top + radius);
      const v = normalizeStick(dx, dy, radius, o.deadZone, o.sensitivity);
      const k = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
      thumb.style.transform = `translate(${dx * k}px,${dy * k}px)`;
      set(v.x, v.y, v.magnitude);
    };
    this.pointer(base, move, move, () => { thumb.style.transform = ''; set(0, 0, 0); });
  }

  private button(cls: string, label: string, down: () => void, up: () => void = () => {}) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `au-btn ${cls}`; b.textContent = label;
    this.root.append(b);
    this.pointer(b, down, () => {}, up);
  }

  private keyboard() {
    const keys = new Set<string>(), s = this.input.state;
    const sync = () => {
      s.moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      s.thrustHeld = keys.has('ShiftLeft') || keys.has('KeyK');
      s.jumpHeld = keys.has('Space');
    };
    const known = /^(Key[ADKR]|Arrow(Left|Right)|Space|ShiftLeft)$/;
    this.listen(window, 'keydown', (e: KeyboardEvent) => {
      if (!known.test(e.code) || (e.target as HTMLElement)?.closest?.('input,select,textarea')) return;
      e.preventDefault(); keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) s.jumpPressed = true;
      if (e.code === 'KeyR') s.resetPressed = true;
      sync();
    });
    this.listen(window, 'keyup', (e: KeyboardEvent) => { if (keys.delete(e.code)) sync(); });
    this.releasers.push(() => keys.clear());
  }

  releaseAll() { this.releasers.forEach(r => r()); this.input.releaseAll(); }
  dispose() { this.releaseAll(); this.cleanup.forEach(c => c()); this.root.remove(); }
}
