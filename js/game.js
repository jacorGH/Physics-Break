// Match simulation. The host (or solo) runs the rules; clients own their own movement.
import { RACES, WEAPONS, SKILLS, MOVE, RULES, TEAMS, PRESETS, RADIO, essMax, sanitizeLoadout, HEADSHOT } from './data.js';
import { PADS, ARTIFACT_HOME, SPAWNS, SPAWN_YAW, PREP_LINE, MAP } from './map.js';
import { moveBody, resolveStuck, rayWorld, rayAABB, hasLOS, overlapsAny, groundAt } from './physics.js';
import * as R from './render.js';
import { sfx } from './audio.js';
import { botThink, initNav } from './bots.js';
import { resetProps, stepProps, damageProp, ragdollProps, rayProps, propSnap, applyPropSnap, smoothProps } from './props.js';

const BOT_NAMES = ['Rook', 'Vex', 'Kestrel', 'Moth', 'Jinx', 'Talon', 'Echo', 'Wren', 'Cinder', 'Sable', 'Quill', 'Nyx'];
const D2R = Math.PI / 180;

function v3(x = 0, y = 0, z = 0) { return { x, y, z }; }
function fwd(yaw, pitch) { const c = Math.cos(pitch); return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c }; }
function r2(n) { return Math.round(n * 100) / 100; }
function lerpAngle(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

export class Game {
  constructor({ mode, net, ui, me }) {
    this.mode = mode; // solo | host | client | campaign
    this.campaign = mode === 'campaign';
    this.enemies = [];
    this.camp = null;
    this.isHost = mode !== 'client';
    this.net = net;
    this.ui = ui;
    this.players = new Map();
    this.localId = mode === 'client' ? null : 'h';
    this.time = 0;
    this.ph = 'lobby'; this.phT = 0; this.roundNum = 0; this.score = [0, 0];
    this.settings = { teamSize: 4, fill: true, rtw: RULES.roundsToWin, diff: 'normal', map: MAP.id };
    this.art = { st: 'home', x: ARTIFACT_HOME.x, y: ARTIFACT_HOME.y, z: ARTIFACT_HOME.z, carrier: null, t: 0 };
    this.totems = []; this.fields = [];
    this.props = []; // explosive barrels (js/props.js)
    this.nextFx = 1;
    this.snapT = 0; this.stT = 0;
    this.peerToId = new Map();
    this.nextPid = 1;
    this.roundWinner = -1; this.roundWhy = '';
    this.paused = false;
    this.spec = null;
    this.lastHurtT = -9;
    this.lastHostMsg = performance.now();
    initNav();
    if (this.campaign) {
      // solo mission: you are always GLITCH; the mission code (campaign.js) places you
      const p = this.addPlayer('h', me.name, 1, me.lo, false);
      p.lo = sanitizeLoadout(me.lo, true); this.applyLoadout(p);
      p.st = 0; this.ph = 'live';
    } else if (this.isHost) {
      const p = this.addPlayer('h', me.name, 0, me.lo, false);
      p.st = 3;
      this.rebuildBots();
    }
    if (net) {
      net.onMsg = (from, m) => this.onMsg(from, m);
      net.onJoin = (peerId) => {};
      net.onLeave = (peerId) => this.onLeave(peerId);
    }
  }

  get me() { return this.players.get(this.localId); }

  // ---------------- players ----------------
  addPlayer(id, name, team, lo, isBot) {
    const p = {
      id, name: String(name || 'Ghost').slice(0, 14), team, isBot, lo: sanitizeLoadout(lo), nextLo: null,
      pos: v3(), vel: v3(), yaw: 0, pitch: 0, r: 0.42, h: 1.8, onGround: true,
      hp: 100, maxHp: 100, st: 3, bleed: 0, lastHitT: -99, lastAttacker: null,
      ess: 6, essMax: 6, essT: 0, phaseT: 0, levT: 0, dashT: 0, dashDir: v3(), cds: {}, carry: false,
      slot: 'p', ammo: { p: { mag: 0, res: 0 }, s: { mag: 0, res: 0 } }, fireCd: 0, reloadT: 0, scoped: false, swapT: 0,
      flags: 0, seq: 0, rpos: v3(), rvel: v3(), ryaw: 0, rpitch: 0, buf: [],
      stats: { k: 0, d: 0, r: 0, x: 0 }, char: null, bot: isBot ? {} : null, stepT: 0, fallV: 0, launchT: 0,
    };
    this.applyLoadout(p);
    this.players.set(id, p);
    return p;
  }
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.carry) this.dropArtifact(p);
    R.removeCharacter(p.char);
    this.players.delete(id);
  }
  applyLoadout(p) {
    const lo = p.lo, race = RACES[lo.race];
    p.r = race.r; p.h = race.h; p.maxHp = race.hp; p.hp = race.hp;
    p.essMax = essMax(lo.race, lo.skills); p.ess = p.essMax;
    const w = lo.primary ? WEAPONS[lo.primary] : { mag: 0, reserve: 0 }, s = WEAPONS.pistol;
    p.ammo = { p: { mag: w.mag, res: w.reserve }, s: { mag: s.mag, res: s.reserve } };
    p.slot = lo.primary ? 'p' : 's'; p.cds = {}; p.phaseT = p.levT = p.dashT = 0; p.reloadT = 0; p.fireCd = 0; p.scoped = false;
    if (p.char) { R.removeCharacter(p.char); p.char = null; }
  }
  has(p, sk) { return p.lo.skills.includes(sk); }
  weaponOf(p) { return p.slot === 'p' && p.lo.primary ? p.lo.primary : 'pistol'; }
  // everything that can be shot: players, plus campaign enemies
  *targets() { yield* this.players.values(); yield* this.enemies; }
  phased(p) { return (p.flags & 1) !== 0; }
  teamPlayers(t) { return [...this.players.values()].filter(p => p.team === t); }

  rebuildBots() {
    if (!this.isHost) return;
    for (const t of [0, 1]) {
      const humans = this.teamPlayers(t).filter(p => !p.isBot).length;
      const bots = this.teamPlayers(t).filter(p => p.isBot);
      const want = this.settings.fill ? Math.max(0, this.settings.teamSize - humans) : 0;
      while (bots.length > want) this.removePlayer(bots.pop().id);
      let n = bots.length;
      while (n < want) {
        const used = new Set([...this.players.values()].map(p => p.name));
        const name = BOT_NAMES.find(b => !used.has(b)) || 'Bot' + n;
        const pre = PRESETS[Math.floor(Math.random() * PRESETS.length)];
        const id = 'b' + (this.nextPid++);
        const p = this.addPlayer(id, name, t, pre, true);
        p.st = (this.ph === 'prep' || this.ph === 'lobby') ? (this.ph === 'prep' ? 0 : 3) : 3;
        n++;
      }
    }
    this.sendRoster();
  }

  // ---------------- networking ----------------
  sendRoster() {
    if (this.mode !== 'host') return;
    this.net.broadcast(this.rosterMsg());
  }
  rosterMsg() {
    return { t: 'roster', ps: [...this.players.values()].map(p => ({ id: p.id, n: p.name, tm: p.team, b: p.isBot ? 1 : 0, lo: p.lo, s: p.stats })), set: this.settings, ph: this.ph };
  }
  send(m) { if (this.mode === 'client') this.net.send('host', m); }
  toPlayer(id, m) {
    if (id === this.localId) { this.onLocalMsg(m); return; }
    const p = this.players.get(id);
    if (!p || p.isBot) return;
    if (this.mode === 'host') this.net.send(p.peer, m);
  }
  fx(ev, exceptId) {
    // host: play locally + relay
    if (!this.isHost) return;
    this.playFx(ev);
    if (this.mode === 'host') {
      const ex = exceptId ? this.players.get(exceptId) : null;
      this.net.broadcast({ t: 'fx', e: ev }, ex && ex.peer);
    }
  }

  onLeave(peerId) {
    const id = this.peerToId.get(peerId);
    if (!id) return;
    const p = this.players.get(id);
    this.peerToId.delete(peerId);
    if (p) this.ui.toast(`${p.name} left`);
    this.removePlayer(id);
    if (this.ph === 'lobby' || this.ph === 'over') this.rebuildBots(); else this.sendRoster();
  }

  onMsg(from, m) {
    if (!m || !m.t) return;
    if (this.mode === 'host') return this.hostMsg(from, m);
    return this.clientMsg(m);
  }

  hostMsg(peerId, m) {
    let id = this.peerToId.get(peerId);
    if (id) { const q = this.players.get(id); if (q) q.lastMsg = performance.now(); }
    if (m.t === 'hello') {
      if (id) return;
      if (this.players.size >= 10 && [...this.players.values()].filter(p => !p.isBot).length >= 8) {
        this.net.send(peerId, { t: 'full' }); return;
      }
      id = 'p' + (this.nextPid++);
      this.peerToId.set(peerId, id);
      const c0 = this.teamPlayers(0).filter(p => !p.isBot).length, c1 = this.teamPlayers(1).filter(p => !p.isBot).length;
      const p = this.addPlayer(id, m.name, c0 <= c1 ? 0 : 1, m.lo, false);
      p.peer = peerId;
      p.st = 3; p.lastMsg = performance.now();
      this.net.send(peerId, { t: 'welcome', id, code: this.net.code });
      this.ui.toast(`${p.name} joined`);
      if (this.ph === 'lobby' || this.ph === 'over') this.rebuildBots(); else this.sendRoster();
      this.net.send(peerId, this.rosterMsg());
      return;
    }
    const p = this.players.get(id);
    if (!p) return;
    switch (m.t) {
      case 'st': {
        if (m.s !== p.seq) return;
        p.pos.x = m.p[0]; p.pos.y = m.p[1]; p.pos.z = m.p[2];
        p.vel.x = m.v[0]; p.vel.y = m.v[1]; p.vel.z = m.v[2];
        p.yaw = m.y; p.pitch = m.pi; p.flags = (m.f & ~4) | (p.carry ? 4 : 0); p.slot = m.w; p.ess = m.e;
        p.buf.push({ t: this.time, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch });
        if (p.buf.length > 12) p.buf.shift();
        break;
      }
      case 'fire': this.fx({ k: 'shot', id, w: m.w, o: m.o, e: m.e }, id); break;
      case 'hit': {
        const tg = this.players.get(m.tg);
        if (tg) this.applyDamage(tg, Math.min(200, +m.d || 0), p, m.w, false, !!m.hs);
        break;
      }
      case 'hitp': { const b = this.props.find(x => x.id === m.id); if (b) damageProp(this, b, Math.min(120, +m.d || 0), p.id, m.dir ? { x: +m.dir[0] || 0, z: +m.dir[1] || 0 } : null); break; }
      case 'cast': this.hostCast(p, m.s, m); break;
      case 'lo': {
        const lo = sanitizeLoadout(m.lo);
        this.changeLoadout(p, lo);
        break;
      }
      case 'team': {
        if (this.ph === 'lobby' || this.ph === 'over') { p.team = 1 - p.team; this.rebuildBots(); }
        break;
      }
      case 'radio': this.fx({ k: 'radio', id, m: m.m, at: m.at }); break;
      case 'ping': this.net.send(peerId, { t: 'pong', c: m.c }); break;
      case 'bye': this.onLeave(peerId); break;
    }
  }

  clientMsg(m) {
    this.lastHostMsg = performance.now();
    switch (m.t) {
      case 'welcome': this.localId = m.id; break;
      case 'full': this.ui.fatal('That match is full.'); break;
      case 'roster': {
        const seen = new Set();
        for (const r of m.ps) {
          seen.add(r.id);
          let p = this.players.get(r.id);
          if (!p) { p = this.addPlayer(r.id, r.n, r.tm, r.lo, !!r.b); p.st = 3; }
          if (p.team !== r.tm || JSON.stringify(p.lo) !== JSON.stringify(sanitizeLoadout(r.lo))) {
            p.team = r.tm;
            if (r.id !== this.localId) { p.lo = sanitizeLoadout(r.lo); if (p.char) { R.removeCharacter(p.char); p.char = null; } p.r = RACES[p.lo.race].r; p.h = RACES[p.lo.race].h; }
          }
          p.name = r.n; p.stats = r.s || p.stats;
        }
        for (const id of [...this.players.keys()]) if (!seen.has(id)) this.removePlayer(id);
        this.settings = m.set;
        if (m.set.map && m.set.map !== MAP.id) { this.ui.applyMap(m.set.map); initNav(); }
        this.ph = m.ph;
        this.ui.rosterChanged();
        break;
      }
      case 'snap': this.applySnap(m); break;
      case 'fx': this.playFx(m.e); break;
      case 'bye': this.ui.fatal('The host ended the match.'); return;
      case 'pong': this.ping = Math.round(performance.now() - m.c); break;
      default: this.onLocalMsg(m);
    }
  }

  // messages addressed to the local player (from host or self)
  onLocalMsg(m) {
    const me = this.me;
    if (!me) return;
    switch (m.t) {
      case 'spawn': {
        me.seq = m.s;
        if (m.lo) { me.lo = sanitizeLoadout(m.lo); }
        this.applyLoadout(me);
        me.pos.x = m.p[0]; me.pos.y = m.p[1]; me.pos.z = m.p[2];
        me.vel = v3(); me.yaw = m.y; me.pitch = 0; me.st = 0; me.carry = false;
        me.rpos = { ...me.pos };
        this.ui.loadoutApplied();
        break;
      }
      case 'imp': {
        me.vel.x += m.v[0]; me.vel.y = Math.max(me.vel.y, 0) + m.v[1]; me.vel.z += m.v[2];
        me.onGround = false;
        if (m.cl) { me.levT = 0; }
        if (m.l) me.launchT = 1.6; // tumbling through the air (camera wobble + flailing body for everyone else)
        break;
      }
      case 'hurt': {
        this.lastHurtT = this.time;
        const a = Math.atan2(-(m.f[0] - me.pos.x), -(m.f[1] - me.pos.z));
        this.ui.hurt(a, m.d);
        sfx('hurt', null, 0.7);
        break;
      }
      case 'hm': this.ui.hitmarker(m.k, m.hs); sfx(m.k ? 'kill' : (m.hs ? 'hs' : 'hit'), null, 0.8); break;
      case 'revived': me.st = 0; me.hp = m.hp; this.ui.toast(`${m.by} rolled you back`); break;
      case 'deny': this.ui.toast(m.why); sfx('denied'); break;
    }
  }

  applySnap(m) {
    this.ph = m.ph; this.phT = m.tl; this.score = m.sc; this.roundNum = m.rn;
    const a = m.a;
    this.art.st = ['home', 'carried', 'dropped'][a[0]]; this.art.x = a[1]; this.art.y = a[2]; this.art.z = a[3]; this.art.carrier = a[4] || null; this.art.t = a[5] || 0; this.art.ext = a[6] || 0;
    for (const e of m.ps) {
      const [id, x, y, z, yaw, pitch, hp, st, flags, w, mhp] = e;
      const p = this.players.get(id);
      if (!p) continue;
      p.hp = hp; p.maxHp = mhp;
      if (id === this.localId) {
        if (p.st !== st) {
          if (st === 1) { p.phaseT = p.levT = 0; }
          p.st = st;
        }
        p.carry = (flags & 4) !== 0;
        continue;
      }
      p.st = st; p.flags = flags; p.slot = w; p.carry = (flags & 4) !== 0;
      p.pos.x = x; p.pos.y = y; p.pos.z = z; p.yaw = yaw; p.pitch = pitch;
      p.buf.push({ t: this.time, x, y, z, yaw, pitch });
      if (p.buf.length > 12) p.buf.shift();
    }
    this.totems = m.tt.map(t => ({ id: t[0], x: t[1], y: t[2], z: t[3], team: t[4], t: t[5] }));
    this.fields = m.fl.map(f => ({ id: f[0], x: f[1], y: f[2], z: f[3], team: f[4], t: f[5] }));
    applyPropSnap(this, m.pr);
  }

  snapshot() {
    const a = this.art;
    return {
      t: 'snap', ph: this.ph, tl: r2(this.phT), sc: this.score, rn: this.roundNum,
      a: [['home', 'carried', 'dropped'].indexOf(a.st), r2(a.x), r2(a.y), r2(a.z), a.carrier || 0, r2(a.t), r2(a.ext || 0)],
      ps: [...this.players.values()].map(p => [p.id, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.yaw), r2(p.pitch), Math.round(p.hp), p.st, p.flags, p.slot, p.maxHp]),
      tt: this.totems.map(t => [t.id, r2(t.x), r2(t.y), r2(t.z), t.team, r2(t.t)]),
      fl: this.fields.map(f => [f.id, r2(f.x), r2(f.y), r2(f.z), f.team, r2(f.t)]),
      pr: propSnap(this.props),
    };
  }

  // ---------------- match flow (host) ----------------
  startMatch() {
    this.score = [0, 0]; this.roundNum = 0;
    for (const p of this.players.values()) p.stats = { k: 0, d: 0, r: 0, x: 0 };
    this.startRound();
  }
  startRound() {
    this.roundNum++;
    initNav();
    this.rebuildBots();
    this.ph = 'prep'; this.phT = RULES.prepTime;
    this.art = { st: 'home', x: ARTIFACT_HOME.x, y: ARTIFACT_HOME.y, z: ARTIFACT_HOME.z, carrier: null, t: 0 };
    this.totems = []; this.fields = [];
    resetProps(this);
    for (const t of [0, 1]) {
      const list = this.teamPlayers(t);
      list.forEach((p, i) => this.spawnPlayer(p, SPAWNS[t][i % SPAWNS[t].length]));
    }
    this.sendRoster();
    this.fx({ k: 'rphase', ph: 'prep', n: this.roundNum });
  }
  spawnPlayer(p, sp) {
    if (p.nextLo) { p.lo = p.nextLo; p.nextLo = null; }
    p.seq++;
    this.applyLoadout(p);
    p.pos = v3(sp[0], groundAt(sp[0], sp[1], p.r, 3, 0.05), sp[1]); p.vel = v3(); p.yaw = SPAWN_YAW[p.team]; p.pitch = 0;
    resolveStuck(p); p.rpos = { ...p.pos }; p.buf = [];
    p.st = 0; p.carry = false; p.flags = 0; p.lastHitT = -99;
    if (p.bot) p.bot = {};
    if (!p.isBot && p.id !== this.localId) this.toPlayer(p.id, { t: 'spawn', s: p.seq, p: [p.pos.x, p.pos.y, p.pos.z], y: p.yaw, lo: p.lo });
    if (p.id === this.localId) this.onLocalMsg({ t: 'spawn', s: p.seq, p: [p.pos.x, p.pos.y, p.pos.z], y: p.yaw, lo: p.lo });
  }
  changeLoadout(p, lo) {
    if (!this.isHost) return;
    if (this.ph === 'prep' && p.st === 0) {
      p.lo = lo; p.nextLo = null;
      const sp = [p.pos.x, p.pos.z];
      const yaw = p.yaw;
      this.spawnPlayer(p, sp);
      p.yaw = yaw;
    } else if (this.ph === 'lobby' || this.ph === 'over') {
      p.lo = lo; this.applyLoadout(p);
    } else {
      p.nextLo = lo;
    }
    this.sendRoster();
  }
  endRound(w, why) {
    if (this.ph !== 'live') return;
    this.ph = 'end'; this.phT = RULES.endTime;
    if (w >= 0) this.score[w]++;
    this.roundWinner = w; this.roundWhy = why;
    if (this.art.carrier) { const c = this.players.get(this.art.carrier); if (c) c.carry = false; }
    this.sendRoster();
    this.fx({ k: 'rphase', ph: 'end', w, why, sc: this.score });
  }

  hostRules(dt) {
    this.phT -= dt;
    if (this.ph === 'prep' && this.phT <= 0) { this.ph = 'live'; this.phT = RULES.roundTime; this.fx({ k: 'rphase', ph: 'live', n: this.roundNum }); }
    else if (this.ph === 'end' && this.phT <= 0) {
      if (Math.max(...this.score) >= this.settings.rtw) {
        this.ph = 'over'; this.phT = 0;
        for (const p of this.players.values()) { if (p.carry) p.carry = false; }
        this.sendRoster();
        this.fx({ k: 'rphase', ph: 'over', sc: this.score });
      } else this.startRound();
    }
    if (this.ph !== 'live' && this.ph !== 'prep' && this.ph !== 'end') return;
    const now = this.time;
    for (const p of this.players.values()) {
      if (p.st === 1) {
        p.bleed -= dt;
        if (p.bleed <= 0) { p.st = 2; this.fx({ k: 'dead', id: p.id }); }
      }
      if (p.st === 0) {
        const race = RACES[p.lo.race];
        if (now - p.lastHitT > race.regenDelay && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + race.hpRegen * dt);
      }
    }
    // totems
    for (const t of this.totems) {
      t.t -= dt;
      for (const p of this.players.values()) {
        if (p.st === 0 && p.team === t.team && Math.hypot(p.pos.x - t.x, p.pos.z - t.z) < SKILLS.checkpoint.r && Math.abs(p.pos.y - t.y) < 3)
          p.hp = Math.min(p.maxHp, p.hp + SKILLS.checkpoint.heal * dt);
      }
    }
    this.totems = this.totems.filter(t => t.t > 0);
    for (const f of this.fields) f.t -= dt;
    this.fields = this.fields.filter(f => f.t > 0);
    if (this.ph !== 'live') return;
    // artifact
    const a = this.art;
    if (a.st === 'carried') {
      const c = this.players.get(a.carrier);
      if (!c || c.st !== 0) { this.dropArtifact(c); }
      else {
        a.x = c.pos.x; a.y = c.pos.y + c.h + 0.6; a.z = c.pos.z;
        const pad = PADS[c.team];
        if (Math.hypot(c.pos.x - pad.x, c.pos.z - pad.z) < RULES.padR && c.pos.y < 1.5) {
          if (!a.ext) this.fx({ k: 'extracting', id: c.id });
          a.ext = (a.ext || 0) + dt;
          if (a.ext >= RULES.extractTime) {
            c.stats.x++;
            this.fx({ k: 'extract', id: c.id });
            this.endRound(c.team, `${c.name} uploaded the Root Key`);
            return;
          }
        } else a.ext = Math.max(0, (a.ext || 0) - dt * 2);
      }
    } else {
      if (a.st === 'dropped') {
        a.t -= dt;
        if (a.t <= 0) { a.st = 'home'; a.x = ARTIFACT_HOME.x; a.y = ARTIFACT_HOME.y; a.z = ARTIFACT_HOME.z; this.fx({ k: 'return' }); }
      }
      for (const p of this.players.values()) {
        if (p.st !== 0 || this.phased(p)) continue;
        const gy = a.st === 'home' ? a.y : a.y - 0.6;
        if (Math.hypot(p.pos.x - a.x, p.pos.z - a.z) < RULES.pickupR && Math.abs(p.pos.y - gy) < 1.8) {
          a.st = 'carried'; a.carrier = p.id; p.carry = true; a.ext = 0;
          if (p.levT > 0 && p.isBot) p.levT = 0;
          this.fx({ k: 'pickup', id: p.id });
          break;
        }
      }
    }
    // elimination / timeout
    const alive = [0, 0], total = [0, 0];
    for (const p of this.players.values()) { if (p.st !== 3) total[p.team]++; if (p.st === 0) alive[p.team]++; }
    if (total[0] > 0 && total[1] > 0) {
      if (alive[0] === 0 && alive[1] === 0) return this.endRound(-1, 'Both teams wiped out');
      if (alive[0] === 0) return this.endRound(1, `${TEAMS[0].name} eliminated`);
      if (alive[1] === 0) return this.endRound(0, `${TEAMS[1].name} eliminated`);
    }
    if (this.phT <= 0) {
      if (alive[0] > alive[1]) this.endRound(0, 'Time — more players standing');
      else if (alive[1] > alive[0]) this.endRound(1, 'Time — more players standing');
      else this.endRound(-1, 'Time — draw');
    }
  }

  tickEffects(dt) {
    for (const t of this.totems) {
      t.t -= dt;
      for (const p of this.players.values()) {
        if (p.st === 0 && p.team === t.team && Math.hypot(p.pos.x - t.x, p.pos.z - t.z) < SKILLS.checkpoint.r && Math.abs(p.pos.y - t.y) < 3)
          p.hp = Math.min(p.maxHp, p.hp + SKILLS.checkpoint.heal * dt);
      }
    }
    this.totems = this.totems.filter(t => t.t > 0);
    for (const f of this.fields) f.t -= dt;
    this.fields = this.fields.filter(f => f.t > 0);
  }

  dropArtifact(c) {
    const a = this.art;
    if (a.st !== 'carried') return;
    if (c) c.carry = false;
    const x = c ? c.pos.x : a.x, z = c ? c.pos.z : a.z;
    const gy = groundAt(x, z, 0.3, (c ? c.pos.y : a.y) + 0.2, 0.3);
    a.st = 'dropped'; a.carrier = null; a.t = RULES.artifactReturn; a.ext = 0;
    a.x = x; a.z = z; a.y = gy + 0.6;
    this.fx({ k: 'drop', x, z });
  }

  applyDamage(tg, dmg, att, wid, magic, hs) {
    if (!this.isHost) return;
    if (tg.enemy) { if (this.camp && att && att.team !== tg.team) this.camp.damageEnemy(tg, dmg, att, hs, magic); return; }
    if (tg.st !== 0 || this.phased(tg) || (this.ph !== 'live')) return;
    if (att && att.team === tg.team && att !== tg) return;
    const race = RACES[tg.lo.race];
    dmg *= race.dmgRes; if (magic) dmg *= race.magicRes;
    tg.hp -= dmg; tg.lastHitT = this.time; tg.lastAttacker = att && att.id;
    const kill = tg.hp <= 0;
    if (att) this.toPlayer(att.id, { t: 'hm', k: kill ? 1 : 0, hs: hs ? 1 : 0 });
    this.toPlayer(tg.id, { t: 'hurt', f: att ? [att.pos.x, att.pos.z] : [tg.pos.x, tg.pos.z], d: Math.round(dmg) });
    if (tg.isBot && att) { tg.bot.threat = att.id; tg.bot.threatT = this.time; }
    if (kill) {
      tg.hp = 0; tg.st = 1; tg.bleed = RULES.bleedTime; tg.phaseT = 0; tg.levT = 0;
      tg.stats.d++; if (att && att !== tg) att.stats.k++;
      if (tg.carry) this.dropArtifact(tg);
      this.fx({ k: 'down', v: tg.id, a: att ? att.id : null, w: wid, hs: hs ? 1 : 0 });
    }
  }

  hostCast(p, s, m) {
    if (p.st !== 0) return;
    const sk = SKILLS[s];
    if (!sk) return;
    const pos = m.p ? { x: m.p[0], y: m.p[1], z: m.p[2] } : p.pos;
    switch (s) {
      case 'rollback': {
        const tg = this.players.get(m.tg);
        if (tg && tg.st === 1 && tg.team === p.team && Math.hypot(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z) < sk.range + 3) {
          tg.st = 0; tg.hp = Math.round(tg.maxHp * RULES.resHp); tg.lastHitT = this.time;
          p.stats.r++;
          this.toPlayer(tg.id, { t: 'revived', hp: tg.hp, by: p.name });
          this.fx({ k: 'res', id: p.id, tg: tg.id });
        } else this.toPlayer(p.id, { t: 'deny', why: 'Rollback failed' });
        return;
      }
      case 'ragdoll': {
        const d = m.d ? { x: m.d[0], y: 0, z: m.d[2] } : fwd(p.yaw, 0);
        const L = Math.hypot(d.x, d.z) || 1; d.x /= L; d.z /= L;
        for (const e of this.targets()) {
          if (e.team === p.team || e.st !== 0) continue;
          const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z, dist = Math.hypot(dx, dz);
          if (dist > sk.range || dist < 0.01) continue;
          if ((dx * d.x + dz * d.z) / dist < Math.cos(42 * D2R)) continue;
          if (!hasLOS({ x: pos.x, y: pos.y + 1.2, z: pos.z }, { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z })) continue;
          this.applyDamage(e, sk.dmg, p, 'ragdoll', true, false);
          const k = 13 * (1 - dist / sk.range * 0.4);
          this.impulse(e, [dx / dist * k, 5.5, dz / dist * k], true, true);
        }
        ragdollProps(this, p, pos, d, sk.range);
        this.fx({ k: 'cast', id: p.id, s, p: [pos.x, pos.y, pos.z], d: [d.x, 0, d.z] });
        return;
      }
      case 'checkpoint': {
        const t = { id: this.nextFx++, x: pos.x, y: groundAt(pos.x, pos.z, 0.2, pos.y + 0.1, 0.2), z: pos.z, team: p.team, t: sk.dur };
        this.totems.push(t);
        this.fx({ k: 'cast', id: p.id, s, p: [t.x, t.y, t.z] });
        return;
      }
      case 'hotfix': {
        const f = { id: this.nextFx++, x: pos.x, y: groundAt(pos.x, pos.z, 0.2, pos.y + 0.1, 0.2), z: pos.z, team: p.team, t: sk.dur };
        this.fields.push(f);
        this.fx({ k: 'cast', id: p.id, s, p: [f.x, f.y, f.z] });
        return;
      }
      default:
        this.fx({ k: 'cast', id: p.id, s, p: m.p, q: m.q }, p.isBot || p.id === this.localId ? null : p.id);
    }
  }
  // push someone; launch = big hit that sends them tumbling (barrels, Ragdoll)
  impulse(e, v, cancelLev, launch) {
    if (e.enemy) { e.vel.x += v[0]; e.vel.y = Math.max(e.vel.y, 0) + v[1]; e.vel.z += v[2]; e.stunT = launch ? 1.2 : 0.8; e.onGround = false; if (launch) e.launchT = 1.6; return; }
    if (e.id === this.localId) this.onLocalMsg({ t: 'imp', v, cl: cancelLev, l: launch ? 1 : 0 });
    else if (e.isBot) { e.vel.x += v[0]; e.vel.y = Math.max(e.vel.y, 0) + v[1]; e.vel.z += v[2]; e.onGround = false; if (cancelLev) e.levT = 0; if (launch) e.launchT = 1.6; }
    else this.toPlayer(e.id, { t: 'imp', v, cl: cancelLev, l: launch ? 1 : 0 });
  }

  // ---------------- actor simulation (local player + bots) ----------------
  inEnemyField(p) {
    for (const f of this.fields) if (f.team !== p.team && Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < SKILLS.hotfix.r && p.pos.y - f.y < SKILLS.hotfix.r) return true;
    return false;
  }

  stepActor(p, inp, dt, isLocal) {
    // timers
    for (const k in p.cds) p.cds[k] = Math.max(0, p.cds[k] - dt);
    p.fireCd -= dt; p.swapT = Math.max(0, p.swapT - dt);
    const wasPhased = p.phaseT > 0;
    if (p.phaseT > 0) p.phaseT -= dt;
    if (p.levT > 0) p.levT -= dt;
    if (p.dashT > 0) p.dashT -= dt;
    if (p.launchT > 0) { p.launchT -= dt; if (p.onGround && p.launchT < 1.35) p.launchT = 0; }
    if (wasPhased && p.phaseT <= 0) this.endPhase(p, isLocal);
    p.essT -= dt;
    if (p.essT <= 0) p.ess = Math.min(p.essMax, p.ess + RACES[p.lo.race].essRegen * dt);
    const inField = this.inEnemyField(p);
    if (inField) {
      p.ess = Math.max(0, p.ess - 0.5 * dt);
      if (p.phaseT > 0) { p.phaseT = 0; this.endPhase(p, isLocal); if (isLocal) this.ui.toast('A Hotfix knocked you out of Clip'); }
      if (p.levT > 0) p.levT = 0;
    }
    if (p.st !== 0) { p.vel.x = p.vel.z = 0; p.phaseT = 0; p.levT = 0; p.launchT = 0; p.scoped = false; this.computeFlags(p); return; }

    // movement
    const race = RACES[p.lo.race];
    const frozen = this.ph === 'over' || this.ph === 'lobby';
    let speed = MOVE.speed * race.speed * (p.carry ? RULES.carrySpeed : 1) * (p.scoped ? 0.5 : 1) * (p.phaseT > 0 ? 1.25 : 1) * (p.levT > 0 ? 0.85 : 1);
    if (frozen) speed = 0;
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    // input: mx = right, mz = forward
    let wx = inp.mx * cy - inp.mz * sy, wz = -inp.mx * sy - inp.mz * cy;
    const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    if (p.dashT > 0) {
      p.vel.x = p.dashDir.x * MOVE.dash; p.vel.z = p.dashDir.z * MOVE.dash;
    } else {
      const acc = (p.onGround || p.levT > 0) ? MOVE.accel : MOVE.airAccel;
      const tx = wx * speed, tz = wz * speed;
      const dx = tx - p.vel.x, dz = tz - p.vel.z, dl = Math.hypot(dx, dz), mx = acc * dt;
      if (dl <= mx) { p.vel.x = tx; p.vel.z = tz; } else { p.vel.x += dx / dl * mx; p.vel.z += dz / dl * mx; }
    }
    if (p.levT > 0) {
      const target = inp.jumpHeld ? 4.2 : -0.8;
      p.vel.y += (target - p.vel.y) * Math.min(1, dt * 5);
      if (p.pos.y > 11 && p.vel.y > 0) p.vel.y = 0;
    } else {
      if (p.onGround && inp.jumpPressed && !frozen) { p.vel.y = MOVE.jump; p.onGround = false; if (isLocal) sfx('jump', null, 0.6); }
      else p.vel.y -= MOVE.gravity * dt;
    }
    const preVy = p.vel.y;
    moveBody(p, dt, p.phaseT > 0);
    // prep barrier
    if (this.ph === 'prep') {
      if (p.team === 0 && p.pos.x > PREP_LINE[0]) { p.pos.x = PREP_LINE[0]; p.vel.x = Math.min(0, p.vel.x); }
      if (p.team === 1 && p.pos.x < PREP_LINE[1]) { p.pos.x = PREP_LINE[1]; p.vel.x = Math.max(0, p.vel.x); }
    }
    if (isLocal) {
      if (p.onGround && preVy < -7) sfx('land', null, 0.6);
      const hs = Math.hypot(p.vel.x, p.vel.z);
      if (p.onGround && hs > 2 && p.phaseT <= 0) { p.stepT -= dt * hs; if (p.stepT <= 0) { p.stepT = 2.2; sfx('step', null, 0.5); } }
    }
    p.bot && (p.bot.moved = Math.hypot(p.vel.x, p.vel.z));

    // weapons
    if (inp.swap && p.swapT <= 0) this.swapWeapon(p, isLocal);
    if (inp.scope) { p.scoped = this.weaponOf(p) === 'sniper' ? !p.scoped : false; }
    this.stepWeapon(p, inp, dt, isLocal);
    if (inp.cast) this.tryCast(p, inp.cast, isLocal, inp);
    this.computeFlags(p);
  }

  computeFlags(p) {
    // flag bits: 1 Clip, 2 Lowgrav, 4 carrying the key, 8 scoped, 16 Overclock dash, 64 reloading, 128 launched (tumbling)
    p.flags = (p.phaseT > 0 ? 1 : 0) | (p.levT > 0 ? 2 : 0) | (p.carry ? 4 : 0) | (p.scoped ? 8 : 0) | (p.dashT > 0 ? 16 : 0) | (p.reloadT > 0 ? 64 : 0) | (p.launchT > 0 ? 128 : 0);
  }

  endPhase(p, isLocal) {
    p.phaseT = 0;
    const f = fwd(p.yaw, 0);
    resolveStuck(p, f);
    if (isLocal) sfx('unphase', null, 0.8);
  }

  swapWeapon(p, isLocal) {
    if (!p.lo.primary) return;
    p.slot = p.slot === 'p' ? 's' : 'p';
    p.reloadT = 0; p.scoped = false; p.swapT = 0.35; p.fireCd = Math.max(p.fireCd, 0.3);
    if (isLocal) { R.vmSetWeapon(this.weaponOf(p), TEAMS[p.team].color); sfx('reload', null, 0.5); }
  }
  setSlot(p, slot, isLocal) { if (p.slot !== slot) this.swapWeapon(p, isLocal); }

  stepWeapon(p, inp, dt, isLocal) {
    const wid = this.weaponOf(p), w = WEAPONS[wid];
    const am = p.ammo[p.slot];
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) { const take = Math.min(am.res, w.mag - am.mag); am.mag += take; am.res -= take; p.reloadT = 0; }
      return;
    }
    if (inp.reload && !w.melee && am.mag < w.mag && am.res > 0) { this.startReload(p, isLocal); return; }
    if (!inp.fire || p.fireCd > 0 || this.phased(p) || this.ph !== 'live' || p.swapT > 0) return;
    if (!w.auto && !inp.firePressed) return;
    if (w.melee) { this.melee(p, isLocal); p.fireCd = w.rate; return; }
    if (am.mag <= 0) {
      if (am.res > 0) this.startReload(p, isLocal);
      else { if (isLocal && inp.firePressed) sfx('empty'); if (p.isBot) this.swapWeapon(p, false); }
      p.fireCd = 0.25; return;
    }
    am.mag--; p.fireCd = w.rate;
    this.shoot(p, wid, isLocal, inp);
    if (am.mag === 0 && am.res > 0) setTimeout(() => { if (p.st === 0 && p.ammo[p.slot] === am && am.mag === 0 && p.reloadT <= 0) this.startReload(p, isLocal); }, 220);
  }
  startReload(p, isLocal) {
    const w = WEAPONS[this.weaponOf(p)];
    p.reloadT = w.reload; p.scoped = false;
    if (isLocal) sfx('reload', null, 0.7);
  }

  eye(p) { return { x: p.pos.x, y: p.pos.y + p.h * 0.9, z: p.pos.z }; }

  // nearest enemy/ally body along a ray
  rayPlayers(o, d, maxT, shooter) {
    let best = null, bt = maxT;
    for (const q of this.targets()) {
      if (q === shooter || q.st !== 0 || this.phased(q)) continue;
      const P = q.id === this.localId || q.isBot && this.isHost ? q.pos : q.rpos;
      const t = rayAABB(o.x, o.y, o.z, d.x, d.y, d.z, P.x - q.r, P.y, P.z - q.r, P.x + q.r, P.y + q.h, P.z + q.r, bt);
      if (t >= 0 && t < bt) {
        bt = t;
        const hy = o.y + d.y * t;
        best = { q, t, hs: hy > P.y + q.h * 0.8 };
      }
    }
    return best;
  }

  aimAssist(p, dir, angleDeg) {
    let best = null, bestA = angleDeg * D2R;
    const o = this.eye(p);
    for (const q of this.targets()) {
      if (q.team === p.team || q.st !== 0 || this.phased(q)) continue;
      const P = q.isBot && this.isHost ? q.pos : q.rpos;
      const c = { x: P.x, y: P.y + q.h * 0.62, z: P.z };
      const dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z, L = Math.hypot(dx, dy, dz);
      if (L > 60) continue;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / L)));
      const allowed = bestA * Math.min(1.6, Math.max(0.7, 10 / L));
      if (a < allowed && hasLOS(o, c)) { bestA = a; best = { x: dx / L, y: dy / L, z: dz / L, q }; }
    }
    return best;
  }

  shoot(p, wid, isLocal, inp) {
    const w = WEAPONS[wid];
    const o = this.eye(p);
    let dir = fwd(p.yaw, p.pitch);
    const smart = this.has(p, 'lockon');
    if (isLocal && this.ui.settings.aim && !p.scoped) {
      const as = this.aimAssist(p, dir, smart ? 6 : 3);
      if (as) dir = as;
    } else if (isLocal && smart) {
      const as = this.aimAssist(p, dir, 2.5);
      if (as) dir = as;
    }
    const hs = Math.hypot(p.vel.x, p.vel.z);
    let spread = (p.scoped && w.scopedSpread != null) ? w.scopedSpread : w.spread;
    spread = spread * (smart ? 0.55 : 1) + w.moveSpread * Math.min(1, hs / 6) * (p.scoped ? 0.3 : 1) + (p.onGround || p.levT > 0 ? 0 : 1.5);
    if (p.isBot) spread += p.bot.aimErr || 0;
    const ends = [], hits = new Map(), propHits = new Map();
    // basis
    const up = Math.abs(dir.y) > 0.95 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
    let rx = dir.y * up.z - dir.z * up.y, ry = dir.z * up.x - dir.x * up.z, rz = dir.x * up.y - dir.y * up.x;
    const rl = Math.hypot(rx, ry, rz); rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * dir.z - rz * dir.y, uy = rz * dir.x - rx * dir.z, uz = rx * dir.y - ry * dir.x;
    for (let i = 0; i < w.pellets; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * Math.tan(spread * D2R);
      let dx = dir.x + (rx * Math.cos(a) + ux * Math.sin(a)) * r, dy = dir.y + (ry * Math.cos(a) + uy * Math.sin(a)) * r, dz = dir.z + (rz * Math.cos(a) + uz * Math.sin(a)) * r;
      const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
      const d = { x: dx, y: dy, z: dz };
      let tw = rayWorld(o.x, o.y, o.z, dx, dy, dz, 150);
      const pb = rayProps(this.props, o, d, tw);
      if (pb) tw = pb.t; // barrels stop bullets
      const hp = this.rayPlayers(o, d, tw, p);
      const t = hp ? hp.t : tw;
      ends.push([r2(o.x + dx * t), r2(o.y + dy * t), r2(o.z + dz * t), hp ? 1 : pb ? 2 : 0]);
      if (!hp && pb) propHits.set(pb.b, (propHits.get(pb.b) || 0) + w.dmg);
      if (hp && hp.q.team !== p.team) {
        const [f0, f1, fmin] = w.falloff;
        const fo = t <= f0 ? 1 : t >= f1 ? fmin : 1 - (t - f0) / (f1 - f0) * (1 - fmin);
        const dmg = w.dmg * fo * (hp.hs ? HEADSHOT : 1);
        const cur = hits.get(hp.q) || { d: 0, hs: false };
        cur.d += dmg; cur.hs = cur.hs || hp.hs;
        hits.set(hp.q, cur);
      }
    }
    // FX
    const ev = { k: 'shot', id: p.id, w: wid, o: [r2(o.x), r2(o.y), r2(o.z)], e: ends };
    if (this.isHost) this.fx(ev); else { this.playFx(ev); this.send({ t: 'fire', w: wid, o: ev.o, e: ends }); }
    if (isLocal) { R.vmFire(false); this.ui.fired(wid); }
    if (this.camp && !p.enemy) this.camp.noise(p.pos, 20);
    for (const [q, h] of hits) this.claimHit(p, q, h.d, h.hs, wid);
    for (const [b, dmg] of propHits) {
      if (this.isHost) damageProp(this, b, dmg, p.id, dir);
      else this.send({ t: 'hitp', id: b.id, d: Math.round(dmg), dir: [r2(dir.x), r2(dir.z)] });
    }
  }

  melee(p, isLocal) {
    const w = WEAPONS.blade;
    const f = fwd(p.yaw, 0);
    let best = null, bd = w.range + 0.6;
    const o = this.eye(p);
    for (const q of this.targets()) {
      if (q.team === p.team || q.st !== 0 || this.phased(q)) continue;
      const P = q.isBot && this.isHost ? q.pos : q.rpos;
      const dx = P.x - p.pos.x, dz = P.z - p.pos.z, dy = P.y - p.pos.y, d = Math.hypot(dx, dz);
      if (d > bd || Math.abs(dy) > 2) continue;
      if (d > 0.3 && (dx * f.x + dz * f.z) / d < Math.cos(48 * D2R)) continue;
      if (!hasLOS(o, { x: P.x, y: P.y + q.h * 0.6, z: P.z })) continue;
      best = q; bd = d;
    }
    p.vel.x += f.x * 7; p.vel.z += f.z * 7;
    const ev = { k: 'shot', id: p.id, w: 'blade', o: [r2(o.x), r2(o.y), r2(o.z)], e: [] };
    if (this.isHost) this.fx(ev); else { this.playFx(ev); this.send({ t: 'fire', w: 'blade', o: ev.o, e: [] }); }
    if (isLocal) R.vmFire(true);
    if (best) this.claimHit(p, best, w.dmg, false, 'blade');
  }

  claimHit(p, q, dmg, hs, wid) {
    if (this.isHost) this.applyDamage(q, dmg, p, wid, false, hs);
    else this.send({ t: 'hit', tg: q.id, d: Math.round(dmg * 10) / 10, hs: hs ? 1 : 0, w: wid });
  }

  // ---------------- skills ----------------
  canCast(p, s) {
    const sk = SKILLS[s];
    if (!sk || !this.has(p, s)) return 'Not in your loadout';
    if (sk.passive) return `${sk.name} is always on`;
    if (p.st !== 0) return 'You are down';
    if (this.ph === 'lobby' || this.ph === 'over') return 'Not now';
    if ((p.cds[s] || 0) > 0) return `${sk.name} recharging`;
    if (sk.kind === 'magic') {
      if (p.ess < sk.cost) return 'Not enough bandwidth';
      if (this.inEnemyField(p)) return 'Hotfixed — exploits are patched here';
      if (p.carry && (s === 'clip' || s === 'warp' || s === 'lowgrav')) return 'The Root Key pins you to the world';
      if (s === 'clip' && p.phaseT > 0) return 'Already phased';
    }
    if (s === 'rollback' && !this.resTarget(p)) return 'No desynced teammate in range';
    return null;
  }
  resTarget(p) {
    let best = null, bs = 1e9;
    const f = fwd(p.yaw, 0);
    for (const q of this.players.values()) {
      if (q.team !== p.team || q.st !== 1 || q === p) continue;
      const P = q.id === this.localId || (q.isBot && this.isHost) ? q.pos : q.rpos;
      const dx = P.x - p.pos.x, dz = P.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > SKILLS.rollback.range || Math.abs(P.y - p.pos.y) > 4) continue;
      const score = d - (d > 0.1 ? (dx * f.x + dz * f.z) / d : 0) * 3;
      if (score < bs) { bs = score; best = q; }
    }
    return best;
  }

  tryCast(p, s, isLocal, inp) {
    const why = this.canCast(p, s);
    if (why) { if (isLocal) { this.ui.toast(why); sfx('denied'); } return false; }
    const sk = SKILLS[s];
    if (sk.kind === 'magic') { p.ess -= sk.cost; p.essT = 1.5; }
    p.cds[s] = sk.cd || 0;
    const msg = { t: 'cast', s, p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)] };
    switch (s) {
      case 'clip': p.phaseT = sk.dur; p.scoped = false; p.reloadT = 0; break;
      case 'lowgrav': p.levT = sk.dur; p.vel.y = Math.max(p.vel.y, 2.5); break;
      case 'warp': {
        const from = { ...p.pos };
        const f = fwd(p.yaw, Math.max(-0.3, Math.min(0.5, p.pitch)));
        let placed = false;
        for (let d = sk.dist; d >= 1; d -= 0.4) {
          const x = p.pos.x + f.x * d, z = p.pos.z + f.z * d;
          const ys = [p.pos.y + f.y * d, p.pos.y, groundAt(x, z, p.r, p.pos.y + 1.5, 0)];
          for (const y of ys) {
            if (y < 0 || y > 11) continue;
            if (!overlapsAny(x, y, z, p.r, p.h)) { p.pos.x = x; p.pos.y = y; p.pos.z = z; placed = true; break; }
          }
          if (placed) break;
        }
        if (!placed) { p.ess += sk.cost; p.cds[s] = 0; if (isLocal) { this.ui.toast('Nowhere to warp'); sfx('denied'); } return false; }
        p.vel.y = Math.max(0, p.vel.y);
        msg.p = [r2(from.x), r2(from.y), r2(from.z)]; msg.q = [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)];
        break;
      }
      case 'rollback': msg.tg = this.resTarget(p).id; break;
      case 'ragdoll': { const f = fwd(p.yaw, 0); msg.d = [r2(f.x), 0, r2(f.z)]; break; }
      case 'overclock': {
        let dx = p.vel.x, dz = p.vel.z, L = Math.hypot(dx, dz);
        if (L < 1) { const f = fwd(p.yaw, 0); dx = f.x; dz = f.z; L = 1; }
        p.dashDir = { x: dx / L, y: 0, z: dz / L }; p.dashT = MOVE.dashTime;
        break;
      }
    }
    if (this.isHost) this.hostCast(p, s, msg);
    else { this.send(msg); this.playFx({ k: 'cast', id: p.id, s, p: msg.p, q: msg.q, d: msg.d }); }
    if (isLocal) this.ui.skillUsed(s);
    return true;
  }

  // ---------------- FX playback (everyone) ----------------
  playFx(e) {
    const P = (id) => this.players.get(id);
    const isMe = (id) => id === this.localId;
    switch (e.k) {
      case 'shot': {
        const p = P(e.id);
        if (!p) return;
        const w = WEAPONS[e.w];
        const mine = isMe(e.id);
        // muzzle origin: for me, near the right hand; for others, their gun
        let ox = e.o[0], oy = e.o[1] - 0.18, oz = e.o[2];
        if (mine) { const f = fwd(p.yaw, p.pitch); const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw); ox += f.x * 0.6 + rx * 0.2; oy += f.y * 0.6 - 0.05; oz += f.z * 0.6 + rz * 0.2; }
        else if (p.rpos) {
          ox = p.rpos.x; oy = p.rpos.y + p.h * 0.78; oz = p.rpos.z; R.burst(ox, oy, oz, 0xffc070, 2, 0.5, 0.35, 0.06);
          const me = this.me; if (me && Math.hypot(me.pos.x - ox, me.pos.z - oz) < 22) R.muzzleLight(ox, oy, oz);
        }
        const col = TEAMS[p.team].color === 0x35d6ff ? 0x9ae8ff : 0xffc08a;
        for (const en of e.e || []) {
          if (Math.random() < (w.pellets > 1 ? 0.5 : 1)) R.tracer(ox, oy, oz, en[0], en[1], en[2], col);
          if (en[3] === 1) R.burst(en[0], en[1], en[2], 0xff5a5a, 3, 2, 0.18, 0.2);
          else if (en[3] === 2) { R.burst(en[0], en[1], en[2], 0xffb040, 5, 4, 0.12, 0.25, 9); sfx('clang', { x: en[0], y: en[1], z: en[2] }, 0.5); }
          else R.burst(en[0], en[1], en[2], 0xfff0c0, 2, 2.5, 0.12, 0.18, 6);
        }
        sfx(w.sound, mine ? null : { x: e.o[0], y: e.o[1], z: e.o[2] }, mine ? 0.55 : 0.9);
        break;
      }
      case 'cast': {
        const p = P(e.id); if (!p) return;
        const pos = e.p ? { x: e.p[0], y: e.p[1], z: e.p[2] } : p.rpos;
        const at = isMe(e.id) ? null : pos;
        if (e.s === 'clip') { R.burst(pos.x, pos.y + 1, pos.z, 0xb07cff, 16, 2, 0.6, 0.8); sfx('clip', at); }
        if (e.s === 'lowgrav') { R.shockRing(pos.x, pos.y, pos.z, 0x6ad8ff, 3, 0.6); sfx('lowgrav', at); }
        if (e.s === 'warp') {
          R.burst(pos.x, pos.y + 1, pos.z, 0x9ae8ff, 14, 3, 0.4, 0.5);
          if (e.q) { R.burst(e.q[0], e.q[1] + 1, e.q[2], 0x9ae8ff, 14, 3, 0.4, 0.5); R.tracer(pos.x, pos.y + 1, pos.z, e.q[0], e.q[1] + 1, e.q[2], 0x9ae8ff); }
          sfx('warp', at);
        }
        if (e.s === 'ragdoll') {
          const d = e.d || [0, 0, 1];
          for (let i = 0; i < 18; i++) R.spawnParticle(pos.x + d[0], pos.y + 1.2, pos.z + d[2], { color: 0xd8f0ff, vx: d[0] * 12 + (Math.random() - 0.5) * 5, vy: (Math.random() - 0.3) * 3, vz: d[2] * 12 + (Math.random() - 0.5) * 5, size: 0.5, life: 0.5, grow: 2 });
          sfx('ragdoll', at);
        }
        if (e.s === 'checkpoint') { R.pillar(pos.x, pos.y, pos.z, 0x5dff86, 0.8, 0.6, 5); sfx('checkpoint', at); }
        if (e.s === 'hotfix') { R.shockRing(pos.x, pos.y, pos.z, TEAMS[p.team].color, 14, 0.7); sfx('hotfix', at); }
        if (e.s === 'overclock') { R.burst(pos.x, pos.y + 1, pos.z, 0x9affff, 6, 2, 0.3, 0.3); sfx('overclock', at); }
        break;
      }
      case 'res': {
        const t = P(e.tg), p = P(e.id);
        if (t) { const q = t.id === this.localId ? t.pos : t.rpos; R.pillar(q.x, q.y, q.z, 0xffd75a, 1.2, 0.9, 7); R.burst(q.x, q.y + 1, q.z, 0xffd75a, 20, 3, 0.4, 1); sfx('rollback', isMe(e.tg) ? null : q); }
        if (t && p) this.ui.feed(`<b style="color:${TEAMS[p.team].css}">${esc(p.name)}</b> ✚ <b style="color:${TEAMS[t.team].css}">${esc(t.name)}</b>`);
        break;
      }
      case 'down': {
        const v = P(e.v), a = P(e.a);
        if (!v) return;
        if (v.id !== this.localId) { v.st = 1; }
        const q = v.id === this.localId ? v.pos : v.rpos;
        R.burst(q.x, q.y + 1, q.z, 0xff4444, 14, 3, 0.3, 0.6, 5);
        sfx('down', isMe(v.id) ? null : q, 0.8);
        const wn = e.w === 'ragdoll' ? 'Ragdoll' : e.w === 'barrel' ? 'Barrel' : (WEAPONS[e.w] ? WEAPONS[e.w].short : '');
        this.ui.feed(a ? `<b style="color:${TEAMS[a.team].css}">${esc(a.name)}</b> <span class="fw">${wn}${e.hs ? ' ◎' : ''}</span> <b style="color:${TEAMS[v.team].css}">${esc(v.name)}</b>` : `<b style="color:${TEAMS[v.team].css}">${esc(v.name)}</b> went down`);
        if (isMe(e.v)) this.ui.downed(a ? a.name : null);
        break;
      }
      case 'dead': { const v = P(e.id); if (v && v.id !== this.localId) v.st = 2; if (v && isMe(e.id)) { v.st = 2; this.ui.toast('You bled out — spectating'); } break; }
      case 'pickup': {
        const p = P(e.id); if (!p) return;
        const mineTeam = this.me && p.team === this.me.team;
        sfx('pickup', null, 0.7);
        this.ui.toast(isMe(e.id) ? 'You have the Root Key! Get it to your uplink' : `${p.name} grabbed the Root Key`, mineTeam ? 'good' : 'bad');
        break;
      }
      case 'drop': sfx('drop', null, 0.6); this.ui.toast('The Root Key was dropped'); break;
      case 'return': this.ui.toast('The Root Key reset to the center'); break;
      case 'extract': break;
      case 'extracting': {
        const p = P(e.id); if (!p) return;
        const mine = this.me && p.team === this.me.team;
        sfx('tick'); this.ui.toast(mine ? `${isMe(e.id) ? 'You are' : p.name + ' is'} uploading — hold the uplink!` : `${p.name} is uploading — stop them!`, mine ? 'good' : 'bad');
        break;
      }
      case 'radio': {
        const p = P(e.id); if (!p || !this.me || p.team !== this.me.team) return;
        const r = RADIO.find(x => x.id === e.m); if (!r) return;
        sfx('radio', null, 0.7);
        this.ui.radio(p.name, r.text, TEAMS[p.team].css, e.at);
        break;
      }
      case 'rphase': this.ui.phase(e); break;
      case 'boom': {
        const [x, y, z] = e.p;
        R.explosion(x, y, z);
        sfx('boom', { x, y, z }, 1.2);
        const me = this.me;
        if (me && this.ui.shake) { const d = Math.hypot(me.pos.x - x, me.pos.y - y, me.pos.z - z); this.ui.shake(Math.max(0, 1 - d / 22) * 0.9); }
        break;
      }
    }
  }

  // ---------------- per-frame ----------------
  update(dt, inp) {
    this.time += dt;
    if (this.paused) return;
    const me = this.me;
    if (me && (this.ph === 'prep' || this.ph === 'live' || this.ph === 'end')) {
      this.stepActor(me, inp, dt, true);
    }
    if (this.isHost) {
      for (const p of this.players.values()) {
        if (!p.isBot) continue;
        if (this.ph === 'prep' || this.ph === 'live' || this.ph === 'end') {
          const bi = p.st === 0 ? botThink(p, this, dt) : { mx: 0, mz: 0 };
          this.stepActor(p, bi, dt, false);
        }
      }
      if (this.campaign) { if (this.camp) this.camp.update(dt); this.tickEffects(dt); }
      else this.hostRules(dt);
      if (this.campaign || this.ph === 'prep' || this.ph === 'live' || this.ph === 'end') stepProps(this, dt);
      if (this.mode === 'host') {
        const now = performance.now(), quiet = (this.ph === 'lobby' || this.ph === 'over') ? 30000 : 15000;
        for (const [peerId, id] of this.peerToId) {
          const q = this.players.get(id);
          if (q && q.lastMsg && now - q.lastMsg > quiet) { const c = this.net.conns.get(peerId); try { c && c.close(); } catch (e) { /* */ } this.net.conns.delete(peerId); this.onLeave(peerId); }
        }
        this.snapT -= dt;
        if (this.snapT <= 0) { this.snapT = 1 / 15; this.net.broadcast(this.snapshot()); }
      }
    } else if (me) {
      this.stT -= dt;
      if (this.stT <= 0) {
        this.stT = 1 / 20;
        this.send({ t: 'st', s: me.seq, p: [r2(me.pos.x), r2(me.pos.y), r2(me.pos.z)], v: [r2(me.vel.x), r2(me.vel.y), r2(me.vel.z)], y: r2(me.yaw), pi: r2(me.pitch), f: me.flags, w: me.slot, e: r2(me.ess) });
      }
    }
    this.interpolate(dt);
    if (!this.isHost) smoothProps(this, dt);
  }

  interpolate(dt) {
    const rt = this.time - 0.1;
    for (const p of this.players.values()) {
      const local = p.id === this.localId || (p.isBot && this.isHost);
      if (local) {
        p.rvel.x = (p.pos.x - p.rpos.x) / Math.max(dt, 1e-3); p.rvel.z = (p.pos.z - p.rpos.z) / Math.max(dt, 1e-3);
        if (Math.hypot(p.rvel.x, p.rvel.z) > 30) p.rvel.x = p.rvel.z = 0;
        p.rpos.x = p.pos.x; p.rpos.y = p.pos.y; p.rpos.z = p.pos.z;
        p.ryaw = p.yaw; p.rpitch = p.pitch;
        continue;
      }
      const b = p.buf;
      if (!b.length) continue;
      let a = b[0], c = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i].t <= rt && b[i + 1].t >= rt) { a = b[i]; c = b[i + 1]; break; }
      let k = c.t > a.t ? (rt - a.t) / (c.t - a.t) : 1;
      k = Math.max(0, Math.min(1, k));
      if (rt > c.t) { a = c; k = 0; }
      const nx = a.x + (c.x - a.x) * k, ny = a.y + (c.y - a.y) * k, nz = a.z + (c.z - a.z) * k;
      // big jumps (blink/spawn) snap
      if (Math.hypot(nx - p.rpos.x, nz - p.rpos.z) > 6) { p.rpos.x = nx; p.rpos.y = ny; p.rpos.z = nz; }
      p.rvel.x = (nx - p.rpos.x) / Math.max(dt, 1e-3); p.rvel.z = (nz - p.rpos.z) / Math.max(dt, 1e-3);
      p.rpos.x = nx; p.rpos.y = ny; p.rpos.z = nz;
      p.ryaw = lerpAngle(a.yaw, c.yaw, k); p.rpitch = a.pitch + (c.pitch - a.pitch) * k;
    }
  }

  destroy() {
    if (this.camp) this.camp.destroy();
    for (const p of this.players.values()) R.removeCharacter(p.char);
    this.players.clear();
    R.syncTotems([]); R.syncFields([]); R.syncProps([], 0);
  }
}

export function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export { fwd };
