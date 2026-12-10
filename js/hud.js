// In-match HUD (DOM overlay).
import { WEAPONS, SKILLS, TEAMS, RULES, RACES } from './data.js';
import { PADS } from './map.js';
import { icon, SKILL_ICON } from './icons.js';
import * as R from './render.js';
import { esc } from './game.js';

const $ = (id) => document.getElementById(id);
let els = {};
const markerEls = new Map();
const pings = [];

export function initHud() {
  els = {
    hp: $('hpFill'), hpT: $('hpTxt'), ess: $('essFill'), essT: $('essTxt'), race: $('raceIco'),
    wName: $('wName'), mag: $('mag'), res: $('res'), wAlt: $('wAlt'),
    timer: $('timer'), phase: $('phaseLbl'), scA: $('scA'), scB: $('scB'),
    feed: $('feed'), toasts: $('toasts'), radio: $('radioLog'), markers: $('markers'), dmg: $('dmg'),
    cross: $('cross'), hitm: $('hitm'), scope: $('scopeOv'), tint: $('tint'), status: $('statusFx'),
    spec: $('specLbl'), down: $('downOv'), downT: $('downTxt'), banner: $('banner'),
    sk: [$('bSk1'), $('bSk2'), $('bSk3')], bScope: $('bScope'),
  };
  $('bFire').innerHTML = icon('fire'); $('bJump').innerHTML = icon('jump'); $('bReload').innerHTML = icon('reload');
  $('bScope').innerHTML = icon('scope'); $('bMenu').innerHTML = icon('menu'); $('bRing').innerHTML = icon('ring');
}

// Buttons sit on arcs around the fire button so every one is a short, consistent thumb reach.
// [id, radius, angle (deg, 180 = straight left, 90 = straight up), size]
const ARC = [
  ['bFire', 0, 0, 96],
  ['bJump', 104, 192, 66],
  ['bSk1', 108, 142, 60],
  ['bSk2', 110, 98, 60],
  ['bReload', 182, 194, 48],
  ['bSk3', 186, 148, 58],
  ['bScope', 186, 114, 50],
];
export function layoutButtons(scale = 1, safe = { r: 0, b: 0 }) {
  const W = window.innerWidth, H = window.innerHeight;
  // half the notch inset is plenty — the full inset pushes the cluster too far in
  const k = Math.min(scale, Math.max(0.7, H / 400) * scale);
  const cx = W - Math.max(10, safe.r * 0.5) - 62 * k, cy = H - Math.max(8, safe.b * 0.6) - 62 * k;
  for (const [id, r, a, size] of ARC) {
    const el = document.getElementById(id); if (!el) continue;
    const sz = size * k, rad = a * Math.PI / 180;
    const x = cx + Math.cos(rad) * r * k, y = cy - Math.sin(rad) * r * k;
    el.style.width = el.style.height = sz + 'px';
    el.style.left = (x - sz / 2) + 'px'; el.style.top = (y - sz / 2) + 'px';
  }
}

export function activeSkills(p) { return p.lo.skills.filter(s => !SKILLS[s].passive); }

export const hud = {
  toast(text, kind = '') {
    const d = document.createElement('div'); d.textContent = text; if (kind) d.className = kind;
    els.toasts.appendChild(d);
    while (els.toasts.children.length > 3) els.toasts.firstChild.remove();
    setTimeout(() => d.remove(), 2700);
  },
  feed(html) {
    const d = document.createElement('div'); d.innerHTML = html;
    els.feed.appendChild(d);
    while (els.feed.children.length > 5) els.feed.firstChild.remove();
    setTimeout(() => d.remove(), 6100);
  },
  hitmarker(kill, hs) {
    const h = els.hitm; h.className = ''; void h.offsetWidth;
    h.className = 'show' + (kill ? ' kill' : hs ? ' hs' : '');
  },
  hurt(angleWorld, me) {
    const d = document.createElement('div'); d.className = 'di';
    const rel = angleWorld - (me ? me.yaw : 0);
    d.style.transform = `rotate(${-rel * 180 / Math.PI}deg)`;
    els.dmg.appendChild(d);
    setTimeout(() => d.remove(), 1000);
    hurtT = 0.35;
  },
  radio(name, text, css, at, dur = 5) {
    const d = document.createElement('div'); d.style.borderLeftColor = css; d.style.animation = `fadeout ${dur}s forwards`;
    d.innerHTML = `<b style="color:${css}">${esc(name)}:</b> ${esc(text)}`;
    els.radio.appendChild(d);
    while (els.radio.children.length > 3) els.radio.firstChild.remove();
    setTimeout(() => d.remove(), dur * 1000 + 100);
    if (at) pings.push({ x: at[0], y: at[1], z: at[2], t: 5, by: name });
  },
  objective(text) {
    const o = document.getElementById('objective');
    document.getElementById('objTxt').textContent = text;
    o.classList.remove('flash'); void o.offsetWidth; o.classList.add('flash');
  },
  banner(title, sub, color = '#fff') {
    const b = els.banner;
    b.classList.add('hidden'); void b.offsetWidth; b.classList.remove('hidden');
    b.querySelector('.bT').textContent = title; b.querySelector('.bT').style.color = color;
    b.querySelector('.bS').textContent = sub || '';
    clearTimeout(b._t); b._t = setTimeout(() => b.classList.add('hidden'), 3300);
  },
};
let hurtT = 0;

function fmtTime(t) { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }

function marker(key, cls, x, y, z, label, ico) {
  let m = markerEls.get(key);
  if (!m) {
    m = document.createElement('div'); m.className = 'mk ' + cls;
    m.innerHTML = `<div class="mi">${icon(ico)}</div><div class="ml"></div>`;
    els.markers.appendChild(m); markerEls.set(key, m);
  }
  m.className = 'mk ' + cls;
  m._used = true;
  const s = R.projectToScreen(x, y, z);
  const W = window.innerWidth, H = window.innerHeight, pad = 40;
  let sx = s.x, sy = s.y;
  const off = s.behind || sx < pad || sx > W - pad || sy < 70 || sy > H - 90;
  if (off) {
    // pin to the screen edge in the direction of the target
    let dx = sx - W / 2, dy = sy - H / 2;
    if (s.behind) { dx = -dx; dy = -dy; if (Math.abs(dx) < 1) dx = 1; }
    const kx = (W / 2 - pad) / Math.max(1e-3, Math.abs(dx)), ky = (H / 2 - 90) / Math.max(1e-3, Math.abs(dy));
    const k = Math.min(kx, ky);
    sx = W / 2 + dx * k; sy = H / 2 + dy * k;
  }
  sx = Math.max(pad, Math.min(W - pad, sx)); sy = Math.max(70, Math.min(H - 90, sy));
  m.style.left = sx + 'px'; m.style.top = sy + 'px';
  const lbl = m.querySelector('.ml');
  if (lbl.textContent !== label) lbl.textContent = label;
}

export function updateHud(game, dt, view) {
  const me = game.me;
  if (!me) return;
  // score / timer
  const camp = game.camp;
  document.getElementById('hud').classList.toggle('camp', !!camp);
  document.getElementById('objective').classList.toggle('hidden', !camp);
  if (camp) {
    els.timer.textContent = fmtTime(camp.time);
    els.phase.textContent = `MISSION ${camp.def.num}`;
    const sec = `Secrets ${camp.secrets.size}/${camp.secretTotal} · Takedowns ${camp.kills}/${camp.enemyTotal}`;
    const se = document.getElementById('objSec'); if (se.textContent !== sec) se.textContent = sec;
  } else {
    els.scA.textContent = game.score[0]; els.scB.textContent = game.score[1];
    els.timer.textContent = game.ph === 'lobby' || game.ph === 'over' ? '--:--' : fmtTime(game.phT);
    els.phase.textContent = { prep: 'PREP', live: `ROUND ${game.roundNum}`, end: 'ROUND OVER', over: 'MATCH OVER', lobby: 'LOBBY' }[game.ph] || '';
  }
  // vitals
  const hpk = Math.max(0, me.hp / me.maxHp);
  els.hp.style.transform = `scaleX(${hpk})`; els.hpT.textContent = Math.ceil(Math.max(0, me.hp));
  els.ess.style.transform = `scaleX(${me.ess / 6})`; els.essT.textContent = `${me.ess.toFixed(1)}/${me.essMax}`;
  if (els.race._r !== me.lo.race) { els.race._r = me.lo.race; els.race.innerHTML = icon(me.lo.race); }
  // weapon
  const wid = game.weaponOf(me), w = WEAPONS[wid], am = me.ammo[me.slot];
  els.wName.textContent = w.short.toUpperCase();
  if (w.melee) { els.mag.textContent = '∞'; els.res.textContent = ''; }
  else { els.mag.textContent = me.reloadT > 0 ? '…' : am.mag; els.res.textContent = '/' + am.res; }
  els.wAlt.textContent = me.lo.primary ? 'tap: ' + (me.slot === 'p' ? WEAPONS.pistol.short : WEAPONS[me.lo.primary].short) : '';
  // skills
  const act = activeSkills(me);
  els.sk.forEach((b, i) => {
    const s = act[i];
    if (!s || me.st !== 0) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden');
    if (b._s !== s) { b._s = s; b.querySelector('.ic').innerHTML = icon(SKILL_ICON[s]); b.querySelector('.kc').textContent = SKILLS[s].short; b.classList.toggle('tech', SKILLS[s].kind === 'tech'); }
    const sk = SKILLS[s];
    const cd = me.cds[s] || 0;
    let p = 0;
    if (cd > 0 && sk.cd) p = cd / sk.cd * 100;
    if (s === 'clip' && me.phaseT > 0) p = 0;
    b.querySelector('.cd').style.setProperty('--p', p + '%');
    b.classList.toggle('low', sk.kind === 'magic' && me.ess < sk.cost);
  });
  els.bScope.classList.toggle('hidden', !(wid === 'sniper' && me.st === 0));
  // crosshair
  const alive = me.st === 0;
  document.getElementById('hud').classList.toggle('notalive', !alive);
  els.cross.classList.toggle('hidden', !alive || me.scoped || game.ph === 'lobby');
  els.cross.classList.toggle('melee', !!w.melee);
  els.cross.classList.toggle('enemy', !!view.aimEnemy);
  if (alive && !w.melee) {
    const sp = Math.hypot(me.vel.x, me.vel.z);
    const spread = (w.spread * (game.has(me, 'lockon') ? 0.55 : 1) + w.moveSpread * Math.min(1, sp / 6) + (me.onGround ? 0 : 1.5));
    const px = 5 + Math.tan(spread * Math.PI / 180) * window.innerHeight / (2 * Math.tan(R.camera.fov * Math.PI / 360));
    const ch = els.cross.children;
    ch[0].style.top = (-px - 7) + 'px'; ch[1].style.top = px + 'px'; ch[2].style.left = (-px - 7) + 'px'; ch[3].style.left = px + 'px';
  }
  els.scope.classList.toggle('hidden', !(me.scoped && alive));
  // tint
  hurtT -= dt;
  const inField = alive && game.inEnemyField(me);
  els.tint.className = me.phaseT > 0 ? 'clip' : inField ? 'field' : hurtT > 0 || (alive && hpk < 0.3) ? 'hurt' : '';
  // status chips
  let chips = '';
  if (me.phaseT > 0) chips += `<span style="color:#d8b0ff">CLIPPING ${me.phaseT.toFixed(1)}</span>`;
  if (me.levT > 0) chips += `<span style="color:#9ae8ff">LOWGRAV ${me.levT.toFixed(1)}</span>`;
  if (me.carry) chips += `<span style="color:#c9a6ff">${game.art.ext > 0 ? 'HOLD THE UPLINK — UPLOADING' : 'ROOT KEY — GET TO YOUR UPLINK'}</span>`;
  if (inField) chips += `<span style="color:#ffd75a">HOTFIXED</span>`;
  if (game.ph === 'prep' && !camp) chips += `<span>LOADOUT CHANGES APPLY NOW</span>`;
  if (els.status._c !== chips) { els.status._c = chips; els.status.innerHTML = chips; }
  // downed / spectating
  els.down.classList.toggle('hidden', me.st !== 1);
  if (me.st === 1 && camp) els.downT.textContent = 'Rolling back to the last checkpoint…';
  else if (me.st === 1) {
    const mates = game.teamPlayers(me.team).filter(p => p.st === 0 && p.lo.skills.includes('rollback'));
    els.downT.innerHTML = mates.length ? `Hold on — ${mates.map(p => esc(p.name)).join(', ')} can roll you back` : 'No teammate carries Rollback this round';
  }
  const spec = view.spectating;
  els.spec.classList.toggle('hidden', !spec);
  if (spec) els.spec.textContent = spec === 'map' ? (me.st === 3 ? 'You join next round — spectating' : 'Spectating') : `Spectating ${spec} — tap to switch`;

  // markers
  for (const m of markerEls.values()) m._used = false;
  if (camp) {
    const mp = camp.markPos();
    if (mp) marker('obj', 'obj', mp.x, mp.y, mp.z, `${Math.round(Math.hypot(mp.x - me.pos.x, mp.z - me.pos.z))}m`, camp.markCh === 'k' ? 'key' : camp.markCh === 'R' ? 'door' : 'flag');
  } else if (game.ph === 'live' || game.ph === 'prep') {
    const a = game.art;
    if (a.st === 'carried') {
      const c = game.players.get(a.carrier);
      if (c && c.id !== me.id) {
        const P = c.rpos;
        const ally = c.team === me.team;
        const ex = a.ext > 0 ? ` ${Math.round(a.ext / RULES.extractTime * 100)}%` : '';
        marker('art', ally ? 'allyc' : 'enemyc', P.x, P.y + c.h + 0.9, P.z, (ally ? 'ESCORT' : 'STOP CARRIER') + ex, 'rollback');
      }
    } else {
      const d = Math.hypot(a.x - me.pos.x, a.z - me.pos.z);
      marker('art', 'art', a.x, a.y + 1.1, a.z, `ROOT KEY ${Math.round(d)}m`, 'key');
    }
    if (me.carry) {
      const pad = PADS[me.team];
      const ex = game.art.ext > 0 ? `UPLOADING ${Math.round(game.art.ext / RULES.extractTime * 100)}%` : `UPLINK ${Math.round(Math.hypot(pad.x - me.pos.x, pad.z - me.pos.z))}m`;
      marker('pad', 'pad', pad.x, 1.5, pad.z, ex, 'go');
    }
    for (const p of game.players.values()) {
      if (p.team === me.team && p.st === 1 && p !== me) marker('dn' + p.id, 'res', p.rpos.x, p.rpos.y + 1.2, p.rpos.z, `${p.name} ${Math.ceil(Math.max(0, p.bleed || 0)) || ''}`, 'rollback');
    }
  }
  for (let i = pings.length - 1; i >= 0; i--) {
    const pg = pings[i]; pg.t -= dt;
    if (pg.t <= 0) { pings.splice(i, 1); continue; }
    marker('ping' + i, 'ping', pg.x, pg.y + 0.5, pg.z, 'ENEMY', 'enemy');
  }
  for (const [k, m] of markerEls) if (!m._used) { m.remove(); markerEls.delete(k); }
}

export function clearHud() {
  for (const m of markerEls.values()) m.remove();
  markerEls.clear(); pings.length = 0;
  els.feed.innerHTML = ''; els.toasts.innerHTML = ''; els.radio.innerHTML = '';
}
