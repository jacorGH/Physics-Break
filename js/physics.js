// Collision against the arena's axis-aligned boxes, plus raycasts.
import { BOXES, BOUNDS } from './map.js';
import { MOVE } from './data.js';

const EPS = 0.001;

function overlapBox(b, x, y, z, r, h) {
  return x + r > b[0] && x - r < b[3] && z + r > b[2] && z - r < b[5] && y + h > b[1] + EPS && y < b[4] - EPS;
}

export function overlapsAny(x, y, z, r, h) {
  if (x - r < BOUNDS.x0 || x + r > BOUNDS.x1 || z - r < BOUNDS.z0 || z + r > BOUNDS.z1) return true;
  for (const b of BOXES) if (overlapBox(b, x, y, z, r, h)) return true;
  return false;
}

// Highest box top under (x,z) that is at or below y+maxUp
export function groundAt(x, z, r, y, maxUp = 0.05) {
  let g = 0;
  for (const b of BOXES) {
    if (x + r > b[0] && x - r < b[3] && z + r > b[2] && z - r < b[5] && b[4] <= y + maxUp && b[4] > g) g = b[4];
  }
  return g;
}

// Clip passes through thin walls and objects, never thick rock, doors or hardened walls
const CLIP_MATS = new Set(['crate', 'container', 'boulder', 'crystalrock', 'pillar', 'rail', 'thinrock', 'glitchwall', 'console', 'labcrate', 'rune', 'base', 'tube', 'stall']);
export function clippable(b) { return CLIP_MATS.has(b[6]) || Math.min(b[3] - b[0], b[5] - b[2]) <= 0.9; }

function moveAxis(body, axis, delta, phased) {
  const p = body.pos;
  const prev = p[axis];
  p[axis] += delta;
  if (delta === 0) return;
  const ai = axis === 'x' ? 0 : 2;
  for (const b of BOXES) {
    if (phased && clippable(b)) continue;
    if (!overlapBox(b, p.x, p.y, p.z, body.r, body.h)) continue;
    // already inside this box before moving (spawn / knockback edge case): never push deeper
    if (axis === 'x' ? overlapBox(b, prev, p.y, p.z, body.r, body.h) : overlapBox(b, p.x, p.y, prev, body.r, body.h)) { body.stuck = true; continue; }
    const rise = b[4] - p.y;
    if (rise > 0 && rise <= MOVE.step && (body.onGround || body.vel.y <= 0) && !overlapsAny(p.x, b[4] + EPS, p.z, body.r, body.h)) {
      p.y = b[4] + EPS; // step up
      continue;
    }
    if (delta > 0) p[axis] = b[ai] - body.r - EPS; else p[axis] = b[ai + 3] + body.r + EPS;
    body.vel[axis] = 0;
    body.blocked = true;
  }
}

export function moveBody(body, dt, phased = false) {
  const p = body.pos, v = body.vel;
  body.blocked = false;
  const prevY = p.y;
  // split big moves to avoid tunneling
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(v.x), Math.abs(v.z), Math.abs(v.y)) * dt / 0.3));
  const sdt = dt / steps;
  body.onGround = false;
  for (let s = 0; s < steps; s++) {
    moveAxis(body, 'x', v.x * sdt, phased);
    moveAxis(body, 'z', v.z * sdt, phased);
    const py = p.y;
    p.y += v.y * sdt;
    if (p.y <= 0) { p.y = 0; if (v.y < 0) v.y = 0; body.onGround = true; }
    for (const b of BOXES) {
      if (!(p.x + body.r > b[0] && p.x - body.r < b[3] && p.z + body.r > b[2] && p.z - body.r < b[5])) continue;
      if (v.y <= 0 && py >= b[4] - 0.06 && p.y < b[4]) { p.y = b[4]; v.y = 0; body.onGround = true; }
      else if (!phased && v.y > 0 && py + body.h <= b[1] + 0.06 && p.y + body.h > b[1]) { p.y = b[1] - body.h; v.y = 0; }
    }
  }
  // standing check (so walking off a ledge isn't counted as grounded)
  if (!body.onGround && v.y <= 0) {
    const g = groundAt(p.x, p.z, body.r, p.y, 0.04);
    if (p.y - g < 0.04) { p.y = g; body.onGround = true; }
  }
  // stay inside the arena even while phased
  p.x = Math.min(BOUNDS.x1 - body.r, Math.max(BOUNDS.x0 + body.r, p.x));
  p.z = Math.min(BOUNDS.z1 - body.r, Math.max(BOUNDS.z0 + body.r, p.z));
  if (p.y + body.h > BOUNDS.ceil) { p.y = Math.max(0, BOUNDS.ceil - body.h); if (v.y > 0) v.y = 0; }
  body.fell = prevY - p.y;
  if (body.stuck && !phased) { body.stuck = false; resolveStuck(body); }
}

// After Phase/Blink: find the nearest spot that isn't inside geometry
export function resolveStuck(body, prefer) {
  const p = body.pos;
  if (!overlapsAny(p.x, p.y, p.z, body.r, body.h)) return true;
  // try standing on top of whatever we're in
  for (const b of BOXES) {
    if (overlapBox(b, p.x, p.y, p.z, body.r, body.h) && b[4] - p.y < 1.2 && !overlapsAny(p.x, b[4] + EPS, p.z, body.r, body.h)) { p.y = b[4] + EPS; return true; }
  }
  const dirs = 16;
  let best = null, bestD = 1e9;
  for (let rad = 0.3; rad <= 8; rad += 0.3) {
    for (let i = 0; i < dirs; i++) {
      const a = (i / dirs) * Math.PI * 2;
      const x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad;
      for (const y of [p.y, groundAt(x, z, body.r, p.y + 0.6, 0)]) {
        if (!overlapsAny(x, y, z, body.r, body.h)) {
          let d = rad + Math.abs(y - p.y) * 0.5;
          if (prefer) d -= ((x - p.x) * prefer.x + (z - p.z) * prefer.z) * 0.15; // bias forward
          if (d < bestD) { bestD = d; best = { x, y, z }; }
        }
      }
    }
    if (best) break;
  }
  if (best) { p.x = best.x; p.y = best.y; p.z = best.z; return true; }
  return false;
}

// Ray vs AABB (slab). Returns distance or -1
export function rayAABB(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1, maxT) {
  let tmin = 0, tmax = maxT;
  const o = [ox, oy, oz], d = [dx, dy, dz], mn = [x0, y0, z0], mx = [x1, y1, z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mx[i]) return -1; continue; }
    const inv = 1 / d[i];
    let t1 = (mn[i] - o[i]) * inv, t2 = (mx[i] - o[i]) * inv;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  return tmin;
}

export function rayWorld(ox, oy, oz, dx, dy, dz, maxT = 200) {
  let best = maxT;
  // floor
  if (dy < 0) { const t = -oy / dy; if (t >= 0 && t < best) best = t; }
  for (const b of BOXES) {
    const t = rayAABB(ox, oy, oz, dx, dy, dz, b[0], b[1], b[2], b[3], b[4], b[5], best);
    if (t >= 0 && t < best) best = t;
  }
  return best;
}

export function hasLOS(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 0.01) return true;
  return rayWorld(a.x, a.y, a.z, dx / d, dy / d, dz / d, d) >= d - 0.05;
}
