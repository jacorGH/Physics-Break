// Bot AI: grid A* on the ground level + simple objective/combat logic. Runs on the host only.
import { BOXES, BOUNDS, PADS, SPAWNS, PREP_LINE, MAP } from './map.js';
import { SKILLS, WEAPONS } from './data.js';
import { hasLOS } from './physics.js';

const CELL = 1;
let NX, NZ, grid, navVersion = -1;

export function initNav(force = false) {
  if (grid && navVersion === MAP.version && !force) return;
  navVersion = MAP.version;
  NX = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL); NZ = Math.round((BOUNDS.z1 - BOUNDS.z0) / CELL);
  grid = new Uint8Array(NX * NZ);
  const pad = 0.5;
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
    const x0 = BOUNDS.x0 + ix * CELL, z0 = BOUNDS.z0 + iz * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
    let blocked = ix === 0 || iz === 0 || ix === NX - 1 || iz === NZ - 1;
    for (const b of BOXES) {
      if (b[1] > 1.7 || b[4] <= 1.05) continue;
      if (x1 > b[0] - pad && x0 < b[3] + pad && z1 > b[2] - pad && z0 < b[5] + pad) { blocked = true; break; }
    }
    grid[iz * NX + ix] = blocked ? 1 : 0;
  }
}
function cellOf(x, z) { return [Math.max(0, Math.min(NX - 1, Math.floor((x - BOUNDS.x0) / CELL))), Math.max(0, Math.min(NZ - 1, Math.floor((z - BOUNDS.z0) / CELL)))]; }
function centerOf(ix, iz) { return { x: BOUNDS.x0 + (ix + 0.5) * CELL, z: BOUNDS.z0 + (iz + 0.5) * CELL }; }
function free(ix, iz) { return ix >= 0 && iz >= 0 && ix < NX && iz < NZ && grid[iz * NX + ix] === 0; }
function nearestFree(ix, iz) {
  if (free(ix, iz)) return [ix, iz];
  for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (free(ix + dx, iz + dz)) return [ix + dx, iz + dz];
  return [ix, iz];
}
function lineFree(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
  for (let i = 1; i <= n; i++) { const [cx, cz] = cellOf(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (!free(cx, cz)) return false; }
  return true;
}

// binary-heap A* (exported for tests)
export function findPath(sx, sz, gx, gz) {
  let [ax, az] = nearestFree(...cellOf(sx, sz));
  let [bx, bz] = nearestFree(...cellOf(gx, gz));
  const start = az * NX + ax, goal = bz * NX + bx;
  if (start === goal) return [{ x: gx, z: gz }];
  const g = new Float32Array(NX * NZ).fill(1e9), from = new Int32Array(NX * NZ).fill(-1), closed = new Uint8Array(NX * NZ);
  const heap = [];
  const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const h = (i) => { const x = i % NX, z = (i / NX) | 0; const dx = Math.abs(x - bx), dz = Math.abs(z - bz); return dx + dz - 0.6 * Math.min(dx, dz); };
  g[start] = 0; push(start, h(start));
  let iter = 0;
  while (heap.length && iter++ < 4000) {
    const [, cur] = pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % NX, cz = (cur / NX) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (!free(nx, nz)) continue;
      if (dx && dz && (!free(cx + dx, cz) || !free(cx, cz + dz))) continue;
      const ni = nz * NX + nx, cost = g[cur] + (dx && dz ? 1.414 : 1);
      if (cost < g[ni]) { g[ni] = cost; from[ni] = cur; push(ni, cost + h(ni)); }
    }
  }
  if (from[goal] < 0) return null;
  const cells = [];
  for (let i = goal; i !== start && i >= 0; i = from[i]) cells.push(i);
  cells.reverse();
  const pts = cells.map(i => centerOf(i % NX, (i / NX) | 0));
  pts[pts.length - 1] = { x: gx, z: gz };
  // smooth
  const out = [];
  let ox = sx, oz = sz, i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !lineFree(ox, oz, pts[j].x, pts[j].z)) j--;
    out.push(pts[j]); ox = pts[j].x; oz = pts[j].z; i = j + 1;
  }
  return out;
}

const DIFF = {
  easy: { err: 3.2, react: 0.45, turn: 5, spread: 2.2 },
  normal: { err: 1.8, react: 0.28, turn: 8, spread: 1.1 },
  hard: { err: 0.9, react: 0.16, turn: 12, spread: 0.4 },
};

function angTo(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

export function botThink(b, game, dt) {
  const B = b.bot;
  const D = DIFF[game.settings.diff] || DIFF.normal;
  const now = game.time;
  const inp = { mx: 0, mz: 0, jumpHeld: false, jumpPressed: false, fire: false, firePressed: false, reload: false, swap: false, cast: null, scope: false };
  if (game.ph === 'end' || game.ph === 'over') return inp;
  B.think = (B.think || 0) - dt;
  const eye = { x: b.pos.x, y: b.pos.y + b.h * 0.9, z: b.pos.z };
  const art = game.art;

  if (B.think <= 0) {
    B.think = 0.12 + Math.random() * 0.06;
    // targets
    let best = null, bd = 1e9;
    for (const e of game.players.values()) {
      if (e.team === b.team || e.st !== 0 || (e.flags & 1)) continue;
      const P = e.rpos || e.pos;
      const d = Math.hypot(P.x - b.pos.x, P.y - b.pos.y, P.z - b.pos.z);
      if (d > 48) continue;
      const chest = { x: P.x, y: P.y + e.h * 0.62, z: P.z };
      if (!hasLOS(eye, chest)) continue;
      let score = d;
      if (e.carry) score -= 15;
      if (B.threat === e.id && now - B.threatT < 3) score -= 10;
      if (score < bd) { bd = score; best = e; }
    }
    if (best && best.id !== B.target) { B.target = best.id; B.acquired = now; }
    if (!best) B.target = null;

    // goal
    let goal = null;
    const mates = game.teamPlayers(b.team).filter(p => p.st === 0);
    const downed = game.teamPlayers(b.team).find(p => p.st === 1 && Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) < 20);
    if (b.carry) goal = PADS[b.team];
    else if (downed && game.has(b, 'rollback') && b.ess >= SKILLS.rollback.cost) {
      goal = downed.rpos || downed.pos;
      if (Math.hypot(goal.x - b.pos.x, goal.z - b.pos.z) < SKILLS.rollback.range - 2) inp.cast = 'rollback';
    } else if (B.retreatT > now) goal = { x: SPAWNS[b.team][0][0], z: SPAWNS[b.team][0][1] };
    else if (art.st !== 'carried') {
      const rank = mates.map(p => [Math.hypot(p.pos.x - art.x, p.pos.z - art.z), p]).sort((a, c) => a[0] - c[0]).findIndex(x => x[1] === b);
      goal = rank <= 1 || rank < 0 ? { x: art.x, z: art.z } : { x: art.x * 0.6 + (b.team ? 6 : -6) + (B.jit || 0), z: art.z + (rank % 2 ? 7 : -7) };
    } else {
      const c = game.players.get(art.carrier);
      if (c && c.team !== b.team) goal = c.rpos || c.pos;
      else if (c) { const P = c.rpos || c.pos; goal = { x: P.x + (b.team ? 3 : -3), z: P.z + ((b.id.charCodeAt(1) % 2) ? 3 : -3) }; }
    }
    if (game.ph === 'prep') goal = { x: PREP_LINE[b.team] + (b.team ? 1 : -1), z: ((b.id.charCodeAt(b.id.length - 1) % 5) - 2) * 1.4 };
    if (!B.jit) B.jit = (Math.random() - 0.5) * 6;
    if (goal) {
      const moved = !B.goal || Math.hypot(goal.x - B.goal.x, goal.z - B.goal.z) > 2.5;
      if (moved || !B.path || now - (B.pathT || 0) > 1.6) {
        B.goal = { x: goal.x, z: goal.z };
        B.path = findPath(b.pos.x, b.pos.z, goal.x, goal.z) || [];
        B.pathT = now;
      }
    }
    // skills
    const tgt = B.target && game.players.get(B.target);
    const hpk = b.hp / b.maxHp;
    if (!inp.cast && tgt) {
      const P = tgt.rpos || tgt.pos;
      const d = Math.hypot(P.x - b.pos.x, P.z - b.pos.z);
      if (hpk < 0.4 && game.has(b, 'clip') && !b.carry && Math.random() < 0.5) { inp.cast = 'clip'; B.retreatT = now + 3.5; }
      else if (d < 6 && game.has(b, 'ragdoll') && Math.random() < 0.3) inp.cast = 'ragdoll';
      else if (d < 9 && game.has(b, 'hotfix') && Math.random() < 0.15) inp.cast = 'hotfix';
      else if (P.y > b.pos.y + 2 && game.has(b, 'lowgrav') && !b.carry && Math.random() < 0.3) { inp.cast = 'lowgrav'; B.riseT = now + 1.2; }
      else if (game.has(b, 'overclock') && Math.random() < 0.06) { inp.cast = 'overclock'; }
      else if (hpk < 0.6 && game.has(b, 'checkpoint') && Math.random() < 0.2) inp.cast = 'checkpoint';
    } else if (!inp.cast && !tgt && B.path && B.path.length > 1 && game.has(b, 'warp') && b.ess > 4 && !b.carry && Math.random() < 0.08 && game.ph === 'live') {
      const n = B.path[0];
      b.yaw = Math.atan2(-(n.x - b.pos.x), -(n.z - b.pos.z)); b.pitch = 0;
      inp.cast = 'warp';
      B.path = null;
    }
    if (inp.cast && game.canCast(b, inp.cast)) inp.cast = null;
    // weapon housekeeping
    const am = b.ammo[b.slot];
    if (!tgt && am.mag < WEAPONS[game.weaponOf(b)].mag * 0.4 && am.res > 0) inp.reload = true;
    if (b.slot === 's' && b.ammo.p.mag + b.ammo.p.res > 0 && !tgt) inp.swap = true;
    if (game.weaponOf(b) === 'sniper' && tgt && !b.scoped && Math.random() < 0.5) inp.scope = true;
    // stuck detection
    const mv = Math.hypot(b.pos.x - (B.lx ?? b.pos.x), b.pos.z - (B.lz ?? b.pos.z));
    B.lx = b.pos.x; B.lz = b.pos.z;
    B.stuck = (B.wantMove && mv < 0.05) ? (B.stuck || 0) + 1 : 0;
  }

  // steering
  let dirx = 0, dirz = 0;
  if (B.path && B.path.length) {
    let n = B.path[0];
    if (Math.hypot(n.x - b.pos.x, n.z - b.pos.z) < 0.7) { B.path.shift(); n = B.path[0]; }
    if (n) { const dx = n.x - b.pos.x, dz = n.z - b.pos.z, L = Math.hypot(dx, dz) || 1; dirx = dx / L; dirz = dz / L; }
  }
  B.wantMove = dirx !== 0 || dirz !== 0;
  const tgt = B.target && game.players.get(B.target);
  let faceYaw = B.wantMove ? Math.atan2(-dirx, -dirz) : b.yaw, facePitch = 0;
  if (tgt && tgt.st === 0) {
    const P = tgt.rpos || tgt.pos;
    const dx = P.x - eye.x, dy = P.y + tgt.h * 0.62 - eye.y, dz = P.z - eye.z;
    faceYaw = Math.atan2(-dx, -dz); facePitch = Math.atan2(dy, Math.hypot(dx, dz));
    // strafe while fighting
    if (!b.carry) {
      B.strafeT = (B.strafeT || 0) - dt;
      if (B.strafeT <= 0) { B.strafeT = 0.6 + Math.random() * 1.2; B.strafe = Math.random() < 0.5 ? -1 : 1; }
      const d = Math.hypot(dx, dz);
      const keep = WEAPONS[game.weaponOf(b)].melee || game.weaponOf(b) === 'shotgun' ? 2 : 9;
      const rx = Math.cos(faceYaw), rz = -Math.sin(faceYaw);
      const fx = -Math.sin(faceYaw), fz = -Math.cos(faceYaw);
      const fwdAmt = d > keep + 6 ? 0.6 : d < keep ? -0.4 : 0;
      dirx = dirx * 0.5 + rx * B.strafe * 0.6 + fx * fwdAmt;
      dirz = dirz * 0.5 + rz * B.strafe * 0.6 + fz * fwdAmt;
    }
  }
  // turn smoothly toward desired facing
  const turn = Math.min(1, dt * D.turn);
  b.yaw += angTo(b.yaw, faceYaw) * turn;
  b.pitch += (facePitch - b.pitch) * turn;
  // shooting
  if (tgt && tgt.st === 0 && now - (B.acquired || 0) > D.react && game.ph === 'live') {
    const err = Math.abs(angTo(b.yaw, faceYaw)) + Math.abs(facePitch - b.pitch);
    const P = tgt.rpos || tgt.pos;
    const d = Math.hypot(P.x - b.pos.x, P.z - b.pos.z);
    const w = WEAPONS[game.weaponOf(b)];
    const inRange = w.melee ? d < w.range + 0.5 : true;
    if (err < 0.12 && inRange) { inp.fire = true; inp.firePressed = Math.random() < 0.35; }
    b.bot.aimErr = D.spread + D.err * (Math.hypot(tgt.vel.x, tgt.vel.z) > 3 ? 1 : 0.4);
  }
  // convert world dir into local input (mx right, mz forward)
  const L = Math.hypot(dirx, dirz);
  if (L > 0.01) {
    dirx /= Math.max(1, L); dirz /= Math.max(1, L);
    const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    inp.mx = dirx * rx + dirz * rz; inp.mz = dirx * fx + dirz * fz;
  }
  if (B.stuck > 3) { inp.jumpPressed = true; if (B.stuck > 8) { B.path = null; B.stuck = 0; inp.mx = Math.random() < 0.5 ? -1 : 1; } }
  if (b.levT > 0) inp.jumpHeld = (B.riseT || 0) > now;
  return inp;
}
