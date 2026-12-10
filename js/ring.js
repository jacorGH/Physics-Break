// Evermore-style ring menu (same handling as Quill and Bone):
// swipe sideways to spin, swipe up/down to change ring, tap an item to use it.
import { icon } from './icons.js';
import { sfx } from './audio.js';

let el, wheel, tabs, cTitle, cDesc, rings = [], ri = 0, cur = 0, anim = 0, open = false, onClose = null;
let ptr = null;

export function isRingOpen() { return open; }

export function initRing(root) {
  el = root;
  el.innerHTML = `<div class="ringTabs"></div><div class="ringWheel"><div class="ringCenter"><div class="rcTitle"></div><div class="rcDesc"></div></div></div>
    <div class="ringHint">Swipe ◀ ▶ to spin · ▲ ▼ to change ring · tap to use</div>
    <button class="ringClose" aria-label="Close">${icon('close')}</button>`;
  wheel = el.querySelector('.ringWheel'); tabs = el.querySelector('.ringTabs');
  cTitle = el.querySelector('.rcTitle'); cDesc = el.querySelector('.rcDesc');
  el.querySelector('.ringClose').addEventListener('pointerup', e => { e.stopPropagation(); closeRing(); });
  el.addEventListener('pointerdown', e => {
    if (ptr || e.target.closest('.ringClose')) return;
    ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), item: e.target.closest('.ringItem'), tab: e.target.closest('.ringTab') };
  });
  el.addEventListener('pointerup', e => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y, p = ptr; ptr = null;
    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) { spin(dx < 0 ? 1 : -1); return; }
    if (Math.abs(dy) > 28) { switchRing(dy < 0 ? -1 : 1); return; }
    if (p.tab) { ri = +p.tab.dataset.i; cur = 0; anim = 0; build(); sfx('ring'); return; }
    if (p.item) { const i = +p.item.dataset.i; if (i !== cur) { cur = i; anim = i; layout(); } choose(); return; }
    // tap far outside the wheel closes
    const r = wheel.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (Math.hypot(e.clientX - cx, e.clientY - cy) > r.width * 0.75) closeRing();
  });
  el.addEventListener('pointercancel', () => { ptr = null; });
  window.addEventListener('keydown', e => {
    if (!open) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') spin(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') spin(1);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') switchRing(-1);
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') switchRing(1);
    else if (e.code === 'Enter' || e.code === 'Space') choose();
    else if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyC') closeRing();
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  requestAnimationFrame(tick);
}

export function openRing(list, startId, closeCb) {
  rings = list; onClose = closeCb;
  ri = Math.max(0, rings.findIndex(r => r.id === startId));
  cur = 0; anim = 0; open = true;
  el.classList.remove('hidden');
  build();
  sfx('ring');
}
export function closeRing() {
  if (!open) return;
  open = false; el.classList.add('hidden');
  if (onClose) onClose();
}
export function refreshRing(list) { if (!open) return; rings = list; build(); }

function spin(d) { const n = rings[ri].items.length; cur = (cur + d + n) % n; sfx('tick'); updateCenter(); }
function switchRing(d) { ri = (ri + d + rings.length) % rings.length; cur = 0; anim = 0; build(); sfx('ring'); }
function choose() {
  const it = rings[ri].items[cur];
  if (!it) return;
  if (it.disabled) { sfx('denied'); flash(it.disabledWhy || 'Not available'); return; }
  sfx('click');
  const keep = it.act && it.act() === 'keep';
  if (!keep) closeRing(); else build();
}
function flash(msg) { cDesc.textContent = msg; cDesc.classList.add('warn'); setTimeout(() => cDesc.classList.remove('warn'), 900); }

function build() {
  const R = rings[ri];
  tabs.innerHTML = rings.map((r, i) => `<div class="ringTab ${i === ri ? 'on' : ''}" data-i="${i}">${r.title}</div>`).join('');
  wheel.querySelectorAll('.ringItem').forEach(n => n.remove());
  R.items.forEach((it, i) => {
    const d = document.createElement('div');
    d.className = 'ringItem' + (it.disabled ? ' dis' : '') + (it.active ? ' act' : '');
    d.dataset.i = i;
    d.innerHTML = `<div class="riIcon">${it.iconHtml || icon(it.icon)}</div><div class="riLabel">${it.label}</div>`;
    wheel.appendChild(d);
  });
  layout(); updateCenter();
}
function updateCenter() {
  const it = rings[ri].items[cur];
  cTitle.textContent = it ? it.label : '';
  cDesc.textContent = it ? (it.sub || '') : '';
  wheel.querySelectorAll('.ringItem').forEach(n => n.classList.toggle('top', +n.dataset.i === cur));
}
function layout() {
  const items = wheel.querySelectorAll('.ringItem');
  const n = items.length;
  const W = wheel.clientWidth || 300;
  const Rr = W * 0.42;
  items.forEach(node => {
    const i = +node.dataset.i;
    let k = i - anim;
    while (k > n / 2) k -= n; while (k < -n / 2) k += n;
    const a = (k / n) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * Rr, y = Math.sin(a) * Rr;
    const s = Math.abs(k) < 0.5 ? 1.18 : 0.88;
    node.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${s})`;
  });
}
function tick() {
  if (open && rings[ri]) {
    const n = rings[ri].items.length;
    let d = cur - anim;
    while (d > n / 2) d -= n; while (d < -n / 2) d += n;
    if (Math.abs(d) > 0.001) { anim = Math.abs(d) < 0.004 ? cur : anim + d * 0.3; layout(); }
  }
  requestAnimationFrame(tick);
}
