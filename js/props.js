// Physics props: explosive barrels, the "Physics Break" toys.
// The host (solo, host or campaign) simulates them. Clients only draw what the snapshot says and send hit claims.
//
// To add another prop kind later:
//   1. add a stats block next to BARREL in data.js,
//   2. give maps a placement list (like MAP.barrels) or a mission grid character (like 'x'),
//   3. build its mesh in render.js (see makeBarrelMesh),
//   4. branch on b.kind in stepProps/explode below.
import { BARREL } from './data.js';
import { MAP } from './map.js';
import { moveBody, rayAABB, hasLOS, groundAt, resolveStuck } from './physics.js';

const r2 = (n) => Math.round(n * 100) / 100;
const TAU = Math.PI * 2;

// ---------- setup ----------
export function resetProps(game) {
  let id = 1;
  game.props = (MAP.barrels || []).map(([x, z]) => makeBarrel(id++, x, z));
}
function makeBarrel(id, x, z) {
  const b = {
    id, kind: 'barrel', pos: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, r: BARREL.r, h: BARREL.h, onGround: true,
    hp: BARREL.hp, st: 0, fuse: 0, respawnT: 0, home: { x, z }, tilt: { x: 0, z: 0 }, spin: { x: 0, z: 0 },
    yaw: Math.random() * TAU, att: null, armed: 0, armT: 0, armTeam: -1, hitSomething: false, air: 0,
  };
  b.pos.y = groundAt(x, z, b.r, 3, 0.05);
  resolveStuck(b);
  b.rpos = b.pos; b.rtilt = b.tilt; // the host draws the simulated values directly
  return b;
}
function respawn(b) {
  b.pos.x = b.home.x; b.pos.z = b.home.z; b.pos.y = groundAt(b.home.x, b.home.z, b.r, 3, 0.05);
  b.vel.x = b.vel.y = b.vel.z = 0; b.tilt.x = b.tilt.z = 0; b.spin.x = b.spin.z = 0;
  b.hp = BARREL.hp; b.st = 0; b.armed = 0; b.att = null; b.onGround = true;
  resolveStuck(b);
}
function someoneNear(game, at, d) {
  for (const p of game.targets()) if (p.st === 0 && Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < d) return true;
  return false;
}
// wrap an angle to -PI..PI, then ease it back to 0 (barrels settle upright when they land)
function settle(a, dt) { a = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a * Math.exp(-12 * dt); }

// ---------- simulation (host only) ----------
export function stepProps(game, dt) {
  const list = game.props;
  for (const b of list) {
    if (b.st === 2) {
      if (!game.campaign && BARREL.respawn > 0) {
        b.respawnT -= dt;
        if (b.respawnT <= 0 && !someoneNear(game, b.home, 2.5)) respawn(b);
      }
      continue;
    }
    if (b.st === 1) { b.fuse -= dt; if (b.fuse <= 0) { explode(game, b); continue; } }
    // people shove barrels when they walk into them
    for (const p of game.targets()) {
      if (p.st !== 0 || game.phased(p)) continue;
      const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, d = Math.hypot(dx, dz), min = b.r + p.r;
      if (d >= min || d < 1e-4) continue;
      if (p.pos.y > b.pos.y + b.h - 0.15 || p.pos.y + p.h < b.pos.y) continue; // standing on it / under it
      if (b.armed && p.team !== b.armTeam) { b.hitSomething = true; continue; }
      if (b.armed) continue;
      const nx = dx / d, nz = dz / d, pen = min - d;
      b.pos.x += nx * pen * 0.6; b.pos.z += nz * pen * 0.6;
      const into = Math.max(1.6, (p.vel.x * nx + p.vel.z * nz) * 1.1);
      b.vel.x += (nx * into - b.vel.x) * 0.5; b.vel.z += (nz * into - b.vel.z) * 0.5;
    }
    // gravity, collisions, bounce
    b.vel.y -= BARREL.gravity * dt;
    const vy0 = b.vel.y, wasAir = !b.onGround;
    moveBody(b, dt, false);
    if (b.onGround) {
      if (wasAir && vy0 < -4) {
        b.vel.y = -vy0 * 0.3; b.onGround = false; b.spin.x *= 0.6; b.spin.z *= 0.6;
        if (b.armed && b.air > 0.12) b.hitSomething = true;
      }
      const f = Math.exp(-BARREL.friction * dt); b.vel.x *= f; b.vel.z *= f;
    }
    if (b.blocked && b.armed) b.hitSomething = true;
    b.air = b.onGround ? 0 : b.air + dt;
    // tumble in the air, settle upright on the ground
    if (!b.onGround) { b.tilt.x += b.spin.x * dt; b.tilt.z += b.spin.z * dt; b.yaw += (b.spin.x - b.spin.z) * 0.25 * dt; }
    else { b.tilt.x = settle(b.tilt.x, dt); b.tilt.z = settle(b.tilt.z, dt); b.spin.x = b.spin.z = 0; }
    // a Ragdolled barrel is a grenade: it pops when it hits a wall, the floor or an enemy
    if (b.armed) {
      b.armT -= dt;
      if (b.hitSomething) { b.armed = 0; b.st = 1; b.fuse = 0; }
      else if (b.armT <= 0) b.armed = 0;
    }
  }
  // barrels don't sit inside each other
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (a.st === 2) continue;
    for (let j = i + 1; j < list.length; j++) {
      const c = list[j]; if (c.st === 2) continue;
      const dx = c.pos.x - a.pos.x, dz = c.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.r + c.r;
      if (d >= min || Math.abs(a.pos.y - c.pos.y) > a.h) continue;
      const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0, pen = (min - d) * 0.5;
      a.pos.x -= nx * pen; a.pos.z -= nz * pen; c.pos.x += nx * pen; c.pos.z += nz * pen;
    }
  }
}

// bullets and claims hurt barrels; at 0 hp the fuse is lit
export function damageProp(game, b, dmg, attId, dir) {
  if (!b || b.st !== 0) return;
  b.hp -= dmg;
  if (attId) b.att = attId;
  if (dir) { b.vel.x += dir.x * BARREL.bulletPush; b.vel.z += dir.z * BARREL.bulletPush; }
  if (b.hp <= 0) { b.st = 1; b.fuse = BARREL.fuse; }
}

export function explode(game, b) {
  b.st = 2; b.respawnT = BARREL.respawn; b.armed = 0;
  const c = { x: b.pos.x, y: b.pos.y + b.h * 0.5, z: b.pos.z };
  const att = b.att ? (game.players.get(b.att) || null) : null;
  game.fx({ k: 'boom', p: [r2(c.x), r2(c.y), r2(c.z)] });
  const R = BARREL.radius;
  for (const e of [...game.targets()]) {
    if (e.st !== 0 || game.phased(e)) continue; // Clip dodges explosions
    const ey = e.pos.y + e.h * 0.5;
    const dx = e.pos.x - c.x, dy = ey - c.y, dz = e.pos.z - c.z, d = Math.hypot(dx, dy, dz);
    if (d > R) continue;
    if (!hasLOS(c, { x: e.pos.x, y: ey, z: e.pos.z }) && !hasLOS(c, { x: e.pos.x, y: e.pos.y + e.h * 0.9, z: e.pos.z })) continue;
    const k = 1 - d / R, hl = Math.hypot(dx, dz) || 1, push = BARREL.push * (0.35 + 0.65 * k);
    game.applyDamage(e, BARREL.dmg * (0.3 + 0.7 * k), att, 'barrel', false, false);
    game.impulse(e, [dx / hl * push, BARREL.lift * (0.45 + 0.55 * k), dz / hl * push], true, true);
  }
  // knock other barrels flying and set them off (chain reactions)
  for (const o of game.props) {
    if (o === b || o.st === 2) continue;
    const dx = o.pos.x - c.x, dy = o.pos.y + o.h * 0.5 - c.y, dz = o.pos.z - c.z, d = Math.hypot(dx, dy, dz);
    if (d > R * 1.15) continue;
    const k = 1 - d / (R * 1.15), hl = Math.hypot(dx, dz) || 1;
    o.vel.x += dx / hl * 10 * k; o.vel.z += dz / hl * 10 * k; o.vel.y += 7 * k + 2; o.onGround = false;
    o.spin.x = (Math.random() - 0.5) * 16; o.spin.z = (Math.random() - 0.5) * 16;
    if (o.st === 0) {
      o.hp -= BARREL.chainDmg * k; if (!o.att) o.att = b.att;
      if (o.hp <= 0) { o.st = 1; o.fuse = 0.12 + Math.random() * 0.25; o.att = b.att || o.att; }
    }
  }
  if (game.camp) game.camp.noise(c, 26);
}

// the Ragdoll skill throws barrels in front of the caster
export function ragdollProps(game, p, pos, d, range) {
  for (const b of game.props) {
    if (b.st === 2) continue;
    const dx = b.pos.x - pos.x, dz = b.pos.z - pos.z, dist = Math.hypot(dx, dz);
    if (dist > range + 1 || dist < 0.01) continue;
    if ((dx * d.x + dz * d.z) / dist < Math.cos(45 * Math.PI / 180)) continue;
    b.vel.x = d.x * BARREL.throwSpeed + dx / dist * 2; b.vel.z = d.z * BARREL.throwSpeed + dz / dist * 2;
    b.vel.y = BARREL.throwLift; b.onGround = false; b.pos.y += 0.05;
    b.spin.x = 9 + Math.random() * 6; b.spin.z = (Math.random() - 0.5) * 8;
    b.armed = 1; b.armT = BARREL.armTime; b.armTeam = p.team; b.att = p.id; b.hitSomething = false; b.air = 0;
  }
}

// ---------- queries ----------
export function rayProps(props, o, d, maxT) {
  let best = null, bt = maxT;
  for (const b of props) {
    if (b.st === 2) continue;
    const P = b.rpos;
    const t = rayAABB(o.x, o.y, o.z, d.x, d.y, d.z, P.x - b.r, P.y, P.z - b.r, P.x + b.r, P.y + b.h, P.z + b.r, bt);
    if (t >= 0 && t < bt) { bt = t; best = { b, t }; }
  }
  return best;
}

// ---------- network ----------
export function propSnap(props) {
  return props.map(b => [b.id, r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), b.st, r2(b.tilt.x), r2(b.tilt.z), r2(b.yaw)]);
}
export function applyPropSnap(game, arr) {
  if (!arr) return;
  const byId = new Map(game.props.map(b => [b.id, b]));
  game.props = arr.map(a => {
    let b = byId.get(a[0]);
    if (!b) {
      b = { id: a[0], kind: 'barrel', r: BARREL.r, h: BARREL.h, pos: { x: a[1], y: a[2], z: a[3] }, rpos: { x: a[1], y: a[2], z: a[3] }, tilt: { x: 0, z: 0 }, rtilt: { x: a[5], z: a[6] }, yaw: a[7], st: a[4] };
    }
    const respawned = b.st === 2 && a[4] !== 2;
    b.pos.x = a[1]; b.pos.y = a[2]; b.pos.z = a[3]; b.st = a[4]; b.tilt.x = a[5]; b.tilt.z = a[6]; b.yaw = a[7];
    if (respawned) { b.rpos.x = a[1]; b.rpos.y = a[2]; b.rpos.z = a[3]; b.rtilt.x = a[5]; b.rtilt.z = a[6]; }
    return b;
  });
}
// clients: glide the drawn barrel toward the last snapshot
export function smoothProps(game, dt) {
  const k = 1 - Math.exp(-dt * 14);
  const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  for (const b of game.props) {
    if (b.rpos === b.pos) continue;
    if (Math.hypot(b.pos.x - b.rpos.x, b.pos.z - b.rpos.z) > 4) { b.rpos.x = b.pos.x; b.rpos.y = b.pos.y; b.rpos.z = b.pos.z; }
    b.rpos.x += (b.pos.x - b.rpos.x) * k; b.rpos.y += (b.pos.y - b.rpos.y) * k; b.rpos.z += (b.pos.z - b.rpos.z) * k;
    b.rtilt.x += wrap(b.tilt.x - b.rtilt.x) * k; b.rtilt.z += wrap(b.tilt.z - b.rtilt.z) * k;
  }
}
