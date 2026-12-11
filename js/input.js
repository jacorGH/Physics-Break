// Touch (floating joystick, look drag, buttons, two-finger ring swipe) + keyboard/mouse.
const st = {
  mx: 0, mz: 0, lookDX: 0, lookDY: 0,
  fire: false, firePressed: false, jumpHeld: false, jumpPressed: false,
  reload: false, swap: false, scope: false, cast: null, ring: null,
};
const keys = new Set();
const touches = new Map();
let joy = null, gesture = null, layer = null, joyEl = null, knobEl = null;
let enabled = false;
export let usingTouch = false;
export const inputHooks = { onRing: null, onTapLook: null, onMenu: null };
// Screen regions (fractions of width): move stick on the left, look on the right, dead strip between.
export const zones = { move: 0.38, gap: 0.1 };
export function setZones(move) { zones.move = move; layoutZones(); }
let safe = { l: 0, r: 0, t: 0, b: 0 };
export function readSafeArea() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(d);
  const cs = getComputedStyle(d);
  safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  d.remove();
  return safe;
}
export function layoutZones() {
  const W = window.innerWidth, m = document.getElementById('zMove'), d = document.getElementById('zDead'), l = document.getElementById('zLook');
  if (!m) return;
  const a = W * zones.move, b = W * (zones.move + zones.gap);
  m.style.width = a + 'px'; d.style.left = a + 'px'; d.style.width = (b - a) + 'px'; l.style.width = (W - b) + 'px';
}

export function setInputEnabled(v) {
  enabled = v;
  if (!v) { releaseAll(); if (document.pointerLockElement) document.exitPointerLock(); }
}
function releaseAll() {
  touches.clear(); joy = null; gesture = null;
  st.mx = st.mz = 0; st.fire = false; st.jumpHeld = false;
  if (joyEl) joyEl.style.display = 'none';
  document.querySelectorAll('[data-btn].on').forEach(b => b.classList.remove('on'));
}

export function consumeInput() {
  let mx = st.mx, mz = st.mz;
  if (!usingTouch) {
    mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    mz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    st.jumpHeld = keys.has('Space');
  }
  const out = { ...st, mx, mz };
  st.lookDX = st.lookDY = 0;
  st.firePressed = st.jumpPressed = st.reload = st.swap = st.scope = false;
  st.cast = null; st.ring = null;
  return out;
}

function btnPress(name, down) {
  switch (name) {
    case 'fire': st.fire = down; if (down) st.firePressed = true; break;
    case 'jump': st.jumpHeld = down; if (down) st.jumpPressed = true; break;
    case 'reload': if (down) st.reload = true; break;
    case 'swap': if (down) st.swap = true; break;
    case 'scope': if (down) st.scope = true; break;
    case 'sk1': case 'sk2': case 'sk3': if (down) st.cast = name; break;
    case 'ring': if (down && inputHooks.onRing) inputHooks.onRing('button'); break;
    case 'menu': if (down && inputHooks.onMenu) inputHooks.onMenu(); break;
  }
}

const JOY_R = 58;
// when the touch actually happened (not when a busy frame got round to handling it), so gestures still
// work on a slow phone; falls back to performance.now() if the browser's event clock looks different
function evNow(e) { const t = e.timeStamp, p = performance.now(); return t > 0 && Math.abs(p - t) < 2000 ? t : p; }
function onStart(e) {
  if (!enabled) return;
  usingTouch = true;
  const now = evNow(e);
  for (const t of e.changedTouches) {
    const btnEl = t.target.closest && t.target.closest('[data-btn]');
    const rec = { id: t.identifier, sx: t.clientX, sy: t.clientY, x: t.clientX, y: t.clientY, t0: now, role: null, btn: null, cand: false };
    if (btnEl) {
      rec.btn = btnEl.dataset.btn; rec.role = rec.btn === 'fire' ? 'fire' : 'btn';
      btnEl.classList.add('on'); rec.el = btnEl;
      btnPress(rec.btn, true);
    } else {
      // two-finger ring gesture: both fingers land together, first one still near its start
      const other = [...touches.values()].find(o => !o.btn && o.role !== 'ring' && now - o.t0 < 150 && Math.hypot(o.x - o.sx, o.y - o.sy) < 18);
      if (other && !gesture) { gesture = { a: other.id, b: rec.id, t0: now }; other.cand = rec.cand = true; }
      const W = window.innerWidth, H = window.innerHeight;
      if (t.clientX < W * zones.move) {
        if (!joy) {
          rec.role = 'joy';
          // keep the stick base fully on screen and inside the move zone so the full throw is always available
          const ox = Math.max(safe.l + JOY_R + 6, Math.min(W * zones.move - JOY_R * 0.5, t.clientX));
          const oy = Math.max(JOY_R + 50, Math.min(H - safe.b - JOY_R - 6, t.clientY));
          joy = { id: rec.id, ox, oy };
          if (joyEl) { joyEl.style.display = 'block'; joyEl.style.left = ox + 'px'; joyEl.style.top = oy + 'px'; }
          const vx = t.clientX - ox, vy = t.clientY - oy;
          if (knobEl) knobEl.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${vy}px))`;
          const L = Math.hypot(vx, vy);
          if (L > 8) { st.mx = vx / Math.max(L, JOY_R); st.mz = -vy / Math.max(L, JOY_R); }
        } else rec.role = 'none';
      } else if (t.clientX > W * (zones.move + zones.gap)) rec.role = 'look';
      else rec.role = 'none'; // dead strip
    }
    touches.set(rec.id, rec);
  }
  e.preventDefault();
}
function onMove(e) {
  if (!enabled) return;
  const now = evNow(e);
  for (const t of e.changedTouches) {
    const rec = touches.get(t.identifier);
    if (!rec) continue;
    const dx = t.clientX - rec.x, dy = t.clientY - rec.y;
    rec.x = t.clientX; rec.y = t.clientY;
    if (rec.role === 'ring') continue;
    if (rec.role === 'joy') {
      let vx = rec.x - joy.ox, vy = rec.y - joy.oy;
      const L = Math.hypot(vx, vy);
      if (L > JOY_R) { // drag the base along so the stick never "sticks"
        joy.ox += vx * (1 - JOY_R / L); joy.oy += vy * (1 - JOY_R / L);
        joy.ox = Math.max(safe.l + JOY_R + 6, Math.min(window.innerWidth * zones.move - JOY_R * 0.5, joy.ox));
        joy.oy = Math.max(JOY_R + 50, Math.min(window.innerHeight - safe.b - JOY_R - 6, joy.oy));
        vx = rec.x - joy.ox; vy = rec.y - joy.oy;
        if (joyEl) { joyEl.style.left = joy.ox + 'px'; joyEl.style.top = joy.oy + 'px'; }
      }
      if (!rec.cand) {
        const L2 = Math.hypot(vx, vy), dz = 8; // tiny stick dead zone so a resting thumb doesn't drift
        if (L2 < dz) { st.mx = st.mz = 0; } else { const k = (L2 - dz) / (JOY_R - dz) / L2; st.mx = vx * k; st.mz = -vy * k; }
      }
      if (knobEl) knobEl.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${vy}px))`;
    } else if (rec.role === 'look' || rec.role === 'fire') {
      if (!rec.cand) { st.lookDX += dx; st.lookDY += dy; }
    }
  }
  // gesture check
  if (gesture) {
    const a = touches.get(gesture.a), b = touches.get(gesture.b);
    if (!a || !b || now - gesture.t0 > 500) endGesture();
    else {
      const ax = a.x - a.sx, ay = a.y - a.sy, bx = b.x - b.sx, by = b.y - b.sy;
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la > 15 && lb > 15 && (ax * bx + ay * by) / (la * lb) < 0.3) endGesture();
      else if (la >= 40 && lb >= 40 && (ax * bx + ay * by) / (la * lb) > 0.75) {
        const mx = ax + bx, my = ay + by;
        const dir = Math.abs(mx) > Math.abs(my) ? (mx > 0 ? 'right' : 'left') : (my > 0 ? 'down' : 'up');
        a.role = b.role = 'ring';
        if (joy && (joy.id === a.id || joy.id === b.id)) { joy = null; st.mx = st.mz = 0; if (joyEl) joyEl.style.display = 'none'; }
        gesture = null;
        if (inputHooks.onRing) inputHooks.onRing(dir);
      }
    }
  }
  e.preventDefault();
}
function endGesture() {
  if (!gesture) return;
  for (const id of [gesture.a, gesture.b]) { const r = touches.get(id); if (r) r.cand = false; }
  gesture = null;
}
function onEnd(e) {
  for (const t of e.changedTouches) {
    const rec = touches.get(t.identifier);
    if (!rec) continue;
    touches.delete(t.identifier);
    if (gesture && (gesture.a === rec.id || gesture.b === rec.id)) endGesture();
    if (rec.role === 'joy' && joy && joy.id === rec.id) { joy = null; st.mx = st.mz = 0; if (joyEl) joyEl.style.display = 'none'; }
    if (rec.btn) { rec.el.classList.remove('on'); btnPress(rec.btn, false); }
    if (rec.role === 'look' && evNow(e) - rec.t0 < 220 && Math.hypot(rec.x - rec.sx, rec.y - rec.sy) < 10 && inputHooks.onTapLook) inputHooks.onTapLook();
  }
  if (e.cancelable) e.preventDefault();
}

export function initInput(layerEl) {
  layer = layerEl;
  joyEl = document.getElementById('joy'); knobEl = document.getElementById('joyKnob');
  layer.addEventListener('touchstart', onStart, { passive: false });
  layer.addEventListener('touchmove', onMove, { passive: false });
  layer.addEventListener('touchend', onEnd, { passive: false });
  layer.addEventListener('touchcancel', onEnd, { passive: false });
  // desktop
  window.addEventListener('keydown', e => {
    if (!enabled || e.target.tagName === 'INPUT') return;
    usingTouch = false;
    if (!keys.has(e.code)) {
      if (e.code === 'Space') st.jumpPressed = true;
      if (e.code === 'KeyR') st.reload = true;
      if (e.code === 'KeyQ') st.swap = true;
      if (e.code === 'Digit1' || e.code === 'KeyE') st.cast = 'sk1';
      if (e.code === 'Digit2' || e.code === 'KeyF') st.cast = 'sk2';
      if (e.code === 'Digit3') st.cast = 'sk3';
      if (e.code === 'Tab' || e.code === 'KeyC') { if (inputHooks.onRing) inputHooks.onRing('button'); }
      if (e.code === 'Escape' && inputHooks.onMenu) inputHooks.onMenu();
    }
    keys.add(e.code);
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); releaseAll(); });
  layer.addEventListener('mousedown', e => {
    if (!enabled || usingTouch) return;
    if (e.target.closest('[data-btn]')) return;
    if (!document.pointerLockElement) { layer.requestPointerLock && layer.requestPointerLock(); return; }
    if (e.button === 0) { st.fire = true; st.firePressed = true; }
    if (e.button === 2) st.scope = true;
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) st.fire = false; });
  window.addEventListener('mousemove', e => {
    if (!enabled || !document.pointerLockElement) return;
    st.lookDX += e.movementX * 0.5; st.lookDY += e.movementY * 0.5;
  });
  layer.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
}
