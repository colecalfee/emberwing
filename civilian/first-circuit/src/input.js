// Pilot input.
//
// Press-and-drag (trackpad or mouse): the displacement from where you pressed
// becomes a small pitch-and-bank control deflection, like moving a yoke from
// neutral. A deadzone and a soft curve keep small motions subtle. Releasing
// returns the controls to neutral; it does NOT level the airplane. The airplane
// keeps whatever attitude its own stability gives it.
//
// Keyboard: W/S throttle, F flaps up a notch, V flaps down a notch, [ / ] trim,
// A/D rudder (overrides auto-coordination while held), arrows as an alternative
// pitch/bank input. Two-finger scroll also moves the throttle.

export const DRAG_RADIUS_PX = 190;   // drag distance for full deflection
export const DRAG_DEADZONE_PX = 5;
const EXPO = 0.72;                   // 0 = linear, 1 = pure square

export function shape(u) {
  const a = Math.min(1, Math.abs(u));
  return Math.sign(u) * ((1 - EXPO) * a + EXPO * a * a);
}
// inverse of shape(), used by the review capture to turn a desired deflection into hand motion
export function unshape(c) {
  const a = Math.min(1, Math.abs(c));
  const x = EXPO > 0 ? (-(1 - EXPO) + Math.sqrt((1 - EXPO) ** 2 + 4 * EXPO * a)) / (2 * EXPO) : a;
  return Math.sign(c) * x;
}
export function dragToCommand(dx, dy) {
  const dead = (d) => (Math.abs(d) <= DRAG_DEADZONE_PX ? 0 : (d - Math.sign(d) * DRAG_DEADZONE_PX) / (DRAG_RADIUS_PX - DRAG_DEADZONE_PX));
  return { aileron: shape(dead(dx)), elevator: shape(dead(dy)) }; // drag toward you (down) = pull = nose up
}
export function commandToDrag(aileron, elevator) {
  const live = (c) => { const u = unshape(c); return u === 0 ? 0 : Math.sign(u) * (Math.abs(u) * (DRAG_RADIUS_PX - DRAG_DEADZONE_PX) + DRAG_DEADZONE_PX); };
  return { dx: live(aileron), dy: live(elevator) };
}

export function createInput(target, { onFlap, onKey, indicator } = {}) {
  const drag = { active: false, id: null, x0: 0, y0: 0, x: 0, y: 0 };
  const keys = new Set();
  const arrow = { e: 0, a: 0 }, rud = { v: 0 };
  let wheel = 0;

  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag.active) return;
    drag.active = true; drag.id = e.pointerId; drag.x0 = drag.x = e.clientX; drag.y0 = drag.y = e.clientY;
    try { target.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    e.preventDefault();
    showIndicator();
  });
  target.addEventListener('pointermove', (e) => { if (drag.active && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; showIndicator(); } });
  const release = (e) => { if (!drag.active || (e && e.pointerId !== undefined && e.pointerId !== drag.id)) return; drag.active = false; drag.id = null; showIndicator(); };
  target.addEventListener('pointerup', release);
  target.addEventListener('pointercancel', release);
  target.addEventListener('lostpointercapture', release);
  window.addEventListener('blur', () => { drag.active = false; keys.clear(); showIndicator(); });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener('wheel', (e) => { wheel += e.deltaY * (e.deltaMode === 1 ? 16 : 1); e.preventDefault(); }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
    if (e.repeat && keys.has(k)) return;
    keys.add(k);
    if (k === 'f') onFlap?.(-1);
    if (k === 'v') onFlap?.(+1);
    onKey?.(k, e);
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); });

  function showIndicator() {
    if (!indicator) return;
    indicator.hidden = !drag.active;
    if (!drag.active) return;
    const dx = Math.max(-DRAG_RADIUS_PX, Math.min(DRAG_RADIUS_PX, drag.x - drag.x0)), dy = Math.max(-DRAG_RADIUS_PX, Math.min(DRAG_RADIUS_PX, drag.y - drag.y0));
    indicator.style.left = `${drag.x0}px`; indicator.style.top = `${drag.y0}px`;
    indicator.style.setProperty('--dx', `${dx * 0.22}px`); indicator.style.setProperty('--dy', `${dy * 0.22}px`);
  }

  function command(dt) {
    let elevator = 0, aileron = 0;
    if (drag.active) ({ elevator, aileron } = dragToCommand(drag.x - drag.x0, drag.y - drag.y0));
    // arrows ramp in while held and drop to neutral on release
    const ramp = (cur, want, rate) => (want === 0 ? 0 : cur + Math.max(-rate * dt, Math.min(rate * dt, want - cur)));
    arrow.e = ramp(arrow.e, (keys.has('ArrowDown') ? 0.5 : 0) - (keys.has('ArrowUp') ? 0.5 : 0), 1.6);
    arrow.a = ramp(arrow.a, (keys.has('ArrowRight') ? 0.5 : 0) - (keys.has('ArrowLeft') ? 0.5 : 0), 1.6);
    elevator = Math.max(-1, Math.min(1, elevator + arrow.e));
    aileron = Math.max(-1, Math.min(1, aileron + arrow.a));
    const rudWant = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
    rud.v = rudWant === 0 ? rud.v * Math.exp(-dt / 0.12) : rud.v + Math.max(-3 * dt, Math.min(3 * dt, rudWant - rud.v));
    const throttleDelta = ((keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0)) * 0.7 * dt + wheel * 0.0012;
    wheel = 0;
    const trimDelta = ((keys.has(']') ? 1 : 0) - (keys.has('[') ? 1 : 0)) * 0.12 * dt;
    return { elevator, aileron, rudder: rud.v, rudderManual: Math.abs(rud.v) > 0.03 || rudWant !== 0, throttleDelta, trimDelta };
  }
  function reset() { drag.active = false; arrow.e = arrow.a = 0; rud.v = 0; wheel = 0; showIndicator(); }
  return { command, reset, drag, keys };
}
