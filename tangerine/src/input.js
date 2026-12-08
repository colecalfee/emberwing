// Keyboard-first input. Held keys are cleared whenever focus is lost, and a
// key that is still physically down when focus returns is ignored until it is
// pressed again (auto-repeat events never re-arm it).

const BIND = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'],
  interact: ['KeyE'],
  confirm: ['Enter', 'NumpadEnter'],
  recover: ['KeyR'],
  camera: ['KeyC'],
  inspect: ['KeyI'],
  mute: ['KeyM'],
  motion: ['KeyN'],
  units: ['KeyU'],
  help: ['KeyH'],
  pause: ['Escape', 'KeyP'],
  run: ['ShiftLeft', 'ShiftRight'],
  boost: ['ShiftLeft', 'ShiftRight', 'KeyX'],
  config: ['KeyT'],
  zoomIn: ['Equal', 'NumpadAdd', 'KeyQ'],
  zoomOut: ['Minus', 'NumpadSubtract', 'KeyZ'],
  view1: ['Digit1'],
  view2: ['Digit2'],
  view3: ['Digit3'],
};
const CODE_TO_ACTIONS = {};
for (const [a, codes] of Object.entries(BIND)) for (const c of codes) (CODE_TO_ACTIONS[c] ||= []).push(a);
const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

export class Input {
  constructor(target = window) {
    this.held = new Set();
    this.edges = new Set();
    this.steer = 0;
    this._dir = 0;
    this._holdT = 0;
    this.mouse = { dx: 0, dy: 0, wheel: 0, dragging: false };
    this.onFocusLost = null;
    this.onFirstGesture = null;
    this.anyKeyEdge = false;

    target.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // leave browser shortcuts alone
      if (PREVENT.has(e.code)) e.preventDefault();
      if (this.onFirstGesture) { const f = this.onFirstGesture; this.onFirstGesture = null; f(); }
      const acts = CODE_TO_ACTIONS[e.code];
      if (e.repeat) return; // auto-repeat never arms or re-arms a key
      this.held.add(e.code);
      this.anyKeyEdge = true;
      if (acts) for (const a of acts) this.edges.add(a);
    });
    target.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      if (e.key === 'Meta') this.held.clear(); // macOS swallows keyups while Cmd is down
    });
    const lost = () => {
      this.clear();
      if (this.onFocusLost) this.onFocusLost();
    };
    window.addEventListener('blur', lost);
    document.addEventListener('visibilitychange', () => { if (document.hidden) lost(); });

    const el = document.getElementById('view') || window;
    el.addEventListener('pointerdown', (e) => {
      if (this.onFirstGesture) { const f = this.onFirstGesture; this.onFirstGesture = null; f(); }
      this.mouse.dragging = true;
      this.edges.add('click');
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointerup', () => { this.mouse.dragging = false; });
    el.addEventListener('pointercancel', () => { this.mouse.dragging = false; });
    el.addEventListener('pointermove', (e) => {
      if (!this.mouse.dragging) return;
      this.mouse.dx += e.movementX || 0;
      this.mouse.dy += e.movementY || 0;
    });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.mouse.wheel += e.deltaY; }, { passive: false });
  }

  down(action) {
    const codes = BIND[action];
    for (let i = 0; i < codes.length; i++) if (this.held.has(codes[i])) return true;
    return false;
  }
  pressed(action) { return this.edges.has(action); }

  clear() {
    this.held.clear();
    this.edges.clear();
    this.steer = 0;
    this._dir = 0;
    this._holdT = 0;
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
    this.mouse.dragging = false;
  }

  /** Call once per frame before reading; shapes steering so a tap trims and a hold commits. */
  update(dt) {
    const dir = (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0);
    if (dir !== 0) {
      if (dir !== this._dir) this._holdT = 0;
      this._holdT += dt;
      const target = dir * Math.min(1, 0.07 + Math.pow(this._holdT / 0.5, 1.5));
      // follow up quickly; reverse direction passes through zero quickly
      const rate = Math.sign(target) !== Math.sign(this.steer) && this.steer !== 0 ? 9 : 7;
      const d = target - this.steer;
      this.steer += Math.sign(d) * Math.min(Math.abs(d), rate * dt + Math.abs(d) * (1 - Math.exp(-dt * 22)));
    } else {
      this._holdT = 0;
      const d = -this.steer;
      this.steer += Math.sign(d) * Math.min(Math.abs(d), 5.5 * dt);
    }
    this._dir = dir;
  }

  endFrame() {
    this.edges.clear();
    this.anyKeyEdge = false;
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
  }
}

export const BINDINGS = BIND;
