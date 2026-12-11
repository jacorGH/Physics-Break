// Campaign: missions, enemies, pickups, doors, triggers, checkpoints and the end-of-level tally.
// Solo for now; everything runs on the "host" side so co-op can reuse it later.
import { MAP, BOXES, setMissionMap } from './map.js';
import { moveBody, hasLOS, rayWorld, groundAt, resolveStuck } from './physics.js';
import { findPath, initNav } from './bots.js';
import { WEAPONS } from './data.js';
import * as R from './render.js';
import { sfx } from './audio.js';
import { resetProps } from './props.js';

const HANDLER = 'PATCH-ME-NOT';
const HANDLER_CSS = '#ff6ad5';

// ---------------- mission list ----------------
export const EPISODES = [
  { n: 1, name: 'Patch Notes' },
  { n: 2, name: 'Underlayer' },
  { n: 3, name: 'Root Access' },
];

const M1 = {
  id: 'm1', ep: 1, num: 1, name: 'Hard Reset', par: 360,
  brief: 'Sysop caught you glitching in public. Now you wake up in a patch cell inside their containment lab, scheduled to be wiped next cycle. They took your gear. They did not take the bugs in your body.',
  goals: ['Clip out of your cell', 'Find the red access token', 'Reach the freight lift'],
  tools: 'Clip (exploit) · Backup pistol',
  loadout: { race: 'stock', primary: null, skills: ['clip'] },
  startYaw: Math.PI,
  grid: [
    '##############################',
    '#$.|S.###.e..h################',
    '#.b|..###c..a.#####......#..##',
    '####--#####.#######.c..k.|.$##',
    '#......T.........##..x...#b.##',
    '#................##..d...#####',
    '###############..##......#####',
    '###############..##..V...#####',
    '###############C.####.########',
    '########.................#####',
    '########......o....xd.r..#.h##',
    '########...cc............|$.##',
    '########.....d.....cc....#.a##',
    '########.........h.......#####',
    '########..rex.....o...e..#...#',
    '########.................#..d#',
    '################R#########.E.#',
    '#########...c...U....a.c.....#',
    '#########.....h....c....ex.e.#',
    '##########################...#',
    '##############################',
  ],
  lights: [[3, 4.5, 0xcfe0ff], [11, 1.5, 0xcfe0ff], [12, 12, 0xbcd4ff], [20, 12, 0xbcd4ff], [21.5, 4.5, 0xdce8ff], [17, 17.5, 0x9fd0ff], [27, 16.5, 0x9fffc0]],
  floorLogos: [[16, 12]], envAt: [16, 12],
  // enemies that start facing a direction (radians; PI = south)
  facing: { '10,1': Math.PI, '11,14': 0, '22,14': 0, '24,18': -Math.PI / 2, '27,18': Math.PI / 2 },
  intro: [
    [0.8, 'Ghost? You awake? Good. Sysop has you in a patch cell. Next cycle, they wipe you.'],
    [5.5, 'But your body still glitches. The wall in front of you is thinner than it looks. Hit CLIP and walk through it.'],
  ],
  objective0: 'Clip through the front wall of your cell',
  leaveStart: { row: 4, obj: 'Get out of the cell block' },
  triggers: {
    T: { say: ['Sysop guard in the office up ahead. You still have your Backup pistol. They never scan glitch storage.'], obj: 'Get to the lab hall' },
    C: { say: ['Lab hall. Drones and two ops. Use the consoles for cover, and Clip if you get pinned: bullets pass right through you.', 'The red access token is in the security office, top right of the hall.'], obj: 'Find the red access token', mark: 'k' },
    V: { say: ['Security office. The token is on the desk.'] },
    U: { say: ['Server row. The freight lift is at the far end. They know you are coming.'], obj: 'Reach the freight lift', mark: 'E', alertRows: [16, 20] },
  },
  onKey: { say: ['Got it. Red door, south wall of the lab hall.'], obj: 'Open the red door', mark: 'R' },
  onDoor: { say: ['Door is open. Keep moving.'], obj: 'Reach the freight lift', mark: 'E' },
  secrets: [
    'Scratched into the wall: "they patched Rook last week. the walls remember."',
    'A glitcher stash. Health, ammo, bandwidth. Pay it forward.',
    'A Sysop memo: "Exploit monetization launches next quarter. Premium physics tiers TBD."',
  ],
  outro: 'Lift is moving. Welcome back to the Low, Ghost. Next stop: the crew.',
};

const M2 = {
  id: 'm2', ep: 1, num: 2, name: 'Low Street', par: 420, theme: 'street',
  brief: 'The freight lift drops you into the Low, the night market under the Sysop towers. The crew is waiting on a rooftop across the market. Sysop has sealed the alleys and put drones on night patrol. Your body still remembers how to switch gravity off.',
  goals: ['Float over the Sysop barricade', 'Grab the Chatterbox SMG from the crew stash', "Climb to the crew's rooftop"],
  tools: 'Lowgrav (exploit) \u00b7 Chatterbox SMG \u00b7 Clip',
  loadout: { race: 'stock', primary: null, skills: ['clip', 'lowgrav'] },
  weapon: 'smg',
  startYaw: 0,
  droneAlt: 3.6,
  grid: [
    '################################',
    '#############......#####44E4|$##',
    '##$##########......#####44444###',
    '##-##########...a..#####3#######',
    '#....###...........e####2#######',
    '#..h.###..x.....d.......1....b.#',
    '#........m....m.....m..V.....x.#',
    '#..e.....m..d.m.....m......e...#',
    '#.....x.......w..........r.....#',
    '#........m....m.....m..........#',
    '#..r.....m....m.e...m.....d....#',
    '#.................C............#',
    '#####.......U...........x..h####',
    '##########.....##########.######',
    '#$|...........d........#...a...#',
    '###...#....C.......x...#...e...#',
    '#.......................e......#',
    '###########3333#################',
    '#...........T..................#',
    '#....................x...e.....#',
    '#..............................#',
    '#..S...........b.........h.....#',
    '################################',
  ],
  // the exit and one secret sit up on the crew's rooftop
  raised: { '26,1': 4.8, '29,1': 4.8 },
  lights: [[5, 20, 0xff3d9a], [20, 19, 0x3ad8ff], [12, 15, 0xffb040], [11, 8, 0xff3d9a], [18, 8, 0x3ad8ff], [24, 9, 0xffc23a], [5, 10, 0x8a6aff], [26, 2, 0x3ad8ff]],
  envAt: [15, 11],
  facing: { '19,4': Math.PI, '3,7': -Math.PI / 2, '27,7': Math.PI / 2, '27,15': Math.PI, '24,16': Math.PI / 2, '25,19': Math.PI / 2 },
  // drone patrol routes: the drone at 'i,j' loops through these cells while it hasn't spotted you
  patrols: {
    '16,5': [[9, 5], [22, 5]],
    '12,7': [[12, 7], [12, 11], [4, 11], [4, 6]],
    '26,10': [[26, 7], [29, 11], [22, 11]],
    '14,14': [[4, 16], [21, 16], [21, 14]],
  },
  intro: [
    [0.8, 'You made it out. This is the Low: the night market under the Sysop towers.'],
    [6.5, "The crew is on a rooftop on the far side of the market. Sysop drones sweep the streets at night. Stay out of their lights."],
  ],
  objective0: 'Head for the market',
  triggers: {
    T: { say: ['Sysop sealed the alley with a barricade. Your body can switch gravity off: hit LOWGRAV, hold jump to rise, let go to drift down.'], obj: 'Float over the barricade' },
    U: { say: ['Night market. Our stash is under the noodle stall in the middle: a Chatterbox SMG. Grab it.'], obj: 'Find the Chatterbox in the market', mark: 'w' },
    V: { say: ["Crew's roof is up those stacked crates. Climb, or float."], obj: "Climb to the crew's rooftop", mark: 'E' },
  },
  onWeapon: { say: ['Chatterbox. Fast, loud, ugly. Perfect. Now get to the roof, north-east corner.'], obj: "Climb to the crew's rooftop", mark: 'E' },
  secrets: [
    'Under the alley stairs: a tag that says "the walls are thinner at night."',
    'A dead drop. Somebody left a full kit for the next ghost through.',
    'The best view in the Low. From up here you can see the Server Shrine glowing.',
  ],
  outro: "You're in. Meet the crew, Ghost. Next job: the Server Shrine.",
};

const COMING = (num, ep, name, tools) => ({ id: 'm' + num, ep, num, name, tools, soon: true });
export const MISSIONS = [
  M1,
  M2,
  COMING(3, 1, 'Server Shrine', 'Overclock'),
  COMING(4, 1, 'Firmware', 'Boss: the Auditor'),
  COMING(5, 2, 'Hollow Deep', 'Warp'),
  COMING(6, 2, 'Cold Cache', 'Rollback · Scatter'),
  COMING(7, 2, 'Legacy Code', 'Debug View'),
  COMING(8, 2, 'Memory Leak', 'Boss: the Memory Leak'),
  COMING(9, 3, 'Uplink', 'Checkpoint · Longshot'),
  COMING(10, 3, 'Kernel', 'Lock-On · Hotfix'),
  COMING(11, 3, 'The Admin', 'Final boss'),
];

export const DIFFS = {
  casual: { name: 'Casual', dmg: 0.55, acc: -0.12, react: 0.8, hp: 0.8 },
  standard: { name: 'Standard', dmg: 1, acc: 0, react: 0.5, hp: 1 },
  hardcore: { name: 'Hardcore', dmg: 1.45, acc: 0.1, react: 0.3, hp: 1.2 },
};

const ENEMY = {
  drone: { hp: 36, r: 0.38, h: 0.6, speed: 5, sight: 26, dmg: 5, rate: 1.1, acc: 0.5 },
  enforcer: { hp: 90, r: 0.42, h: 1.8, speed: 3.8, sight: 30, dmg: 6, rate: 1.5, acc: 0.55 },
};

// ---------------- runtime ----------------
export class Campaign {
  constructor(game, def, diff = 'standard') {
    this.game = game; this.def = def; this.diff = DIFFS[diff] || DIFFS.standard; this.diffId = diff;
    this.time = 0; this.kills = 0; this.deaths = 0;
    this.keys = new Set(); this.secrets = new Set(); this.fired = new Set();
    this.pickups = []; this.enemies = game.enemies; this.enemies.length = 0;
    this.objective = def.objective0; this.markCh = null;
    this.done = false; this.deadT = 0; this.msgQ = []; this.doorMsgT = 0; this.nextId = 1;
    setMissionMap(def);
    R.buildWorld(); initNav(true);
    resetProps(game); // explosive barrels from the grid's 'x' cells
    const cell = (ch) => MAP.cells.find(c => c.ch === ch);
    const S = cell('S');
    this.checkpoint = { x: S.x, z: S.z, yaw: def.startYaw || 0 };
    this.secretTotal = MAP.cells.filter(c => c.ch === '$').length;
    for (const c of MAP.cells) {
      if (c.ch === 'd' || c.ch === 'e') this.spawnEnemy(c.ch === 'd' ? 'drone' : 'enforcer', c);
      if ('habw'.includes(c.ch)) this.addPickup(c.ch, c.x, c.z);
      if (c.ch === 'k') this.addPickup('k', c.x, c.z);
    }
    this.enemyTotal = this.enemies.length;
    const me = game.me;
    this.placePlayer(me, this.checkpoint);
    for (const [t, text] of def.intro || []) this.msgQ.push({ t, text });
    game.ui.campaignStart && game.ui.campaignStart(this);
  }

  // ---- helpers ----
  cellAt(x, z) {
    const i = Math.floor((x - MAP.x0) / MAP.cell), j = Math.floor((z - MAP.z0) / MAP.cell);
    return { i, j, ch: (MAP.grid[j] || '')[i] };
  }
  say(text) { this.game.ui.radio(HANDLER, text, HANDLER_CSS, null, Math.min(10, 3 + text.length / 22)); sfx('radio', null, 0.6); }
  setObjective(text, mark) { if (text) { this.objective = text; this.game.ui.objective && this.game.ui.objective(text); } this.markCh = mark || null; }
  markPos() {
    if (!this.markCh) return null;
    if (this.markCh === 'R') { const d = MAP.doors.find(d => !d.open); return d ? { x: d.x, y: 2, z: d.z } : null; }
    const c = MAP.cells.find(c => c.ch === this.markCh);
    if (this.markCh === 'k' && this.keys.has('red')) return null;
    if (this.markCh === 'w' && this.gotWeapon) return null;
    return c ? { x: c.x, y: 1.2, z: c.z } : null;
  }
  placePlayer(p, at) {
    p.pos.x = at.x; p.pos.z = at.z; p.pos.y = groundAt(at.x, at.z, p.r, 2, 0.05);
    p.vel = { x: 0, y: 0, z: 0 }; p.yaw = at.yaw; p.pitch = 0;
    p.rpos = { ...p.pos }; resolveStuck(p);
  }

  spawnEnemy(type, c) {
    const T = ENEMY[type];
    const e = {
      id: 'x' + (this.nextId++), enemy: true, type, team: 0, name: '', isBot: false,
      pos: { x: c.x, y: type === 'drone' ? 2.4 : 0, z: c.z }, vel: { x: 0, y: 0, z: 0 },
      yaw: (this.def.facing && this.def.facing[c.i + ',' + c.j]) ?? Math.random() * Math.PI * 2, pitch: 0,
      r: T.r, h: T.h, hp: Math.round(T.hp * this.diff.hp), maxHp: Math.round(T.hp * this.diff.hp), st: 0, flags: 0,
      stats: { k: 0, d: 0, r: 0, x: 0 }, lo: { race: 'stock', skills: [] },
      state: 'idle', home: { x: c.x, z: c.z }, row: c.j, seeT: 0, lostT: 0, lastSeen: null,
      fireCd: 0.5 + Math.random(), burst: 0, burstCd: 0, path: null, pathT: 0, think: Math.random() * 0.2,
      onGround: true, stunT: 0, launchT: 0, strafe: 1, strafeT: 0, deadT: 0, bob: Math.random() * 6,
    };
    e.rpos = e.pos; e.rvel = e.vel; e.ryaw = e.yaw; e.rpitch = 0;
    const route = this.def.patrols && this.def.patrols[c.i + ',' + c.j];
    if (route) { e.patrol = route.map(([i, j]) => ({ x: MAP.x0 + (i + 0.5) * MAP.cell, z: MAP.z0 + (j + 0.5) * MAP.cell })); e.pi = 0; }
    e.vis = type === 'drone' ? R.makeDrone() : R.makeCharacter({ lo: { race: 'stock' }, team: 0, name: ' ' });
    this.enemies.push(e);
    return e;
  }

  addPickup(type, x, z) {
    const g = R.makePickup(type);
    const y = groundAt(x, z, 0.2, 2, 0.05) + 0.7;
    g.position.set(x, y, z);
    this.pickups.push({ type, x, y, z, g, t: Math.random() * 6 });
  }

  noise(pos, radius) {
    for (const e of this.enemies) {
      if (e.st !== 0 || e.state === 'alert') continue;
      if (Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) < radius) this.alert(e, pos, false);
    }
  }
  alert(e, pos, spread = true) {
    const was = e.state;
    e.state = 'alert'; e.lastSeen = { x: pos.x, z: pos.z }; e.lostT = 0;
    if (was !== 'alert') { e.seeT = 0; sfx('tick', e.pos, 0.6); }
    if (spread) for (const o of this.enemies) if (o !== e && o.st === 0 && o.state !== 'alert' && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 12) this.alert(o, pos, false);
  }

  damageEnemy(e, dmg, att, hs) {
    if (e.st !== 0 || this.done) return;
    e.hp -= dmg;
    const me = this.game.me;
    const kill = e.hp <= 0;
    if (att === me) { this.game.ui.hitmarker(kill, hs); sfx(kill ? 'kill' : (hs ? 'hs' : 'hit'), null, 0.8); }
    R.burst(e.pos.x, e.pos.y + e.h * 0.6, e.pos.z, e.type === 'drone' ? 0x9ae8ff : 0xff5a5a, 5, 2.5, 0.2, 0.25, 4);
    if (att) this.alert(e, att.pos);
    if (kill) {
      e.st = 2; e.hp = 0; this.kills++;
      R.burst(e.pos.x, e.pos.y + e.h * 0.5, e.pos.z, 0xffc070, 14, 4, 0.3, 0.6, 6);
      sfx('down', e.pos, 0.7);
      if (Math.random() < 0.55) this.addPickup('a', e.pos.x + 0.3, e.pos.z);
    }
  }

  // ---- per frame ----
  update(dt) {
    const g = this.game, me = g.me;
    if (this.done || !me) return;
    this.time += dt;
    // radio queue
    for (const m of this.msgQ) if (!m.sent && this.time >= m.t) { m.sent = true; this.say(m.text); }
    this.msgQ = this.msgQ.filter(m => !m.sent);
    // death -> roll back to the last checkpoint
    if (me.st !== 0) {
      this.deadT += dt;
      if (this.deadT > 2.4) {
        this.deadT = 0; this.deaths++;
        me.st = 0; me.hp = me.maxHp; me.ess = me.essMax; me.phaseT = me.levT = 0;
        this.placePlayer(me, this.checkpoint);
        for (const e of this.enemies) if (e.st === 0) { e.state = 'idle'; e.lastSeen = null; e.path = null; }
        sfx('rollback', null, 0.6);
        g.ui.toast('Rolled back to the last checkpoint', 'good');
      }
    } else {
      this.playerChecks(me, dt);
      // regen like PvP
      if (g.time - me.lastHitT > 6 && me.hp < me.maxHp) me.hp = Math.min(me.maxHp, me.hp + 4 * dt);
    }
    for (const e of this.enemies) this.stepEnemy(e, me, dt);
    for (const p of this.pickups) { p.t += dt; p.g.rotation.y += dt * 1.8; p.g.position.y = p.y + Math.sin(p.t * 2.5) * 0.12; }
  }

  playerChecks(me, dt) {
    const g = this.game, def = this.def;
    const { i, j, ch } = this.cellAt(me.pos.x, me.pos.z);
    // leaving the starting cell
    const lv = def.leaveStart; // first objective change once you leave the start area (Mission 1: the cell block)
    if (lv && !this.fired.has('_out') && j >= lv.row) { this.fired.add('_out'); this.setObjective(lv.obj); sfx('pickup', null, 0.4); }
    // pickups
    for (let k = this.pickups.length - 1; k >= 0; k--) {
      const p = this.pickups[k];
      if (Math.hypot(p.x - me.pos.x, p.z - me.pos.z) > 1.3 || Math.abs(p.y - 0.7 - me.pos.y) > 2) continue;
      if (!this.take(me, p.type)) continue;
      R.removeObj(p.g); this.pickups.splice(k, 1);
    }
    // grid triggers
    const key = i + ',' + j;
    if (ch === '$' && !this.secrets.has(key)) {
      this.secrets.add(key);
      me.hp = Math.min(me.maxHp, me.hp + 25); me.ess = me.essMax; me.ammo.s.res += 12;
      sfx('pickup', null, 0.8);
      g.ui.banner('SECRET FOUND', `${this.secrets.size} of ${this.secretTotal}`, '#ffd75a');
      const text = def.secrets[(this.secrets.size - 1) % def.secrets.length];
      if (text) setTimeout(() => !this.done && this.say(text), 900);
    }
    if (ch === 'C' && !this.fired.has('C@' + key)) {
      this.fired.add('C@' + key);
      this.checkpoint = { x: me.pos.x, z: me.pos.z, yaw: me.yaw };
      g.ui.toast('Checkpoint saved', 'good'); sfx('checkpoint', null, 0.5);
    }
    const tr = def.triggers[ch];
    if (tr && !this.fired.has(ch)) {
      this.fired.add(ch);
      tr.say.forEach((t, n) => this.msgQ.push({ t: this.time + n * 5.5, text: t }));
      if (tr.obj) this.setObjective(tr.obj, tr.mark);
      if (tr.alertRows) for (const e of this.enemies) if (e.st === 0 && e.row >= tr.alertRows[0] && e.row <= tr.alertRows[1]) this.alert(e, me.pos, false);
    }
    // doors
    for (const d of MAP.doors) {
      if (d.open) continue;
      if (Math.hypot(d.x - me.pos.x, d.z - me.pos.z) > 2.6) continue;
      if (this.keys.has(d.key)) {
        d.open = true;
        const n = BOXES.indexOf(d.box); if (n >= 0) BOXES.splice(n, 1);
        R.openDoor(d.box); initNav(true); sfx('pickup', d, 0.8);
        if (def.onDoor) { def.onDoor.say.forEach((t, k) => this.msgQ.push({ t: this.time + k * 4, text: t })); this.setObjective(def.onDoor.obj, def.onDoor.mark); }
      } else if (this.time > this.doorMsgT) {
        this.doorMsgT = this.time + 4;
        g.ui.toast('Locked: needs the red access token', 'bad'); sfx('denied');
      }
    }
    // first time a barrel is in sight: the handler explains the toy
    if (!this.fired.has('_barrel')) {
      const eye = { x: me.pos.x, y: me.pos.y + 1.6, z: me.pos.z };
      const b = g.props.find(b => b.st === 0 && Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z) < 11 && hasLOS(eye, { x: b.pos.x, y: b.pos.y + 0.6, z: b.pos.z }));
      if (b) { this.fired.add('_barrel'); this.msgQ.push({ t: this.time + 0.6, text: 'See that red barrel? Sysop stores coolant in it. Shoot it next to their goons. Or Ragdoll it at them, it pops on impact.' }); }
    }
    // exit
    if (ch === 'E' && MAP.doors.every(d => d.open) && me.pos.y - groundAt(me.pos.x, me.pos.z, 0.1, me.pos.y + 0.1, 0.2) < 1) this.finish();
  }

  take(me, type) {
    if (type === 'h') { if (me.hp >= me.maxHp) return false; me.hp = Math.min(me.maxHp, me.hp + 35); this.game.ui.toast('+35 health'); }
    else if (type === 'a') { me.ammo.s.res += 24; if (me.lo.primary) me.ammo.p.res += Math.ceil(WEAPONS[me.lo.primary].mag * 0.75); this.game.ui.toast('Ammo'); }
    else if (type === 'b') { me.ess = me.essMax; this.game.ui.toast('Bandwidth refilled'); }
    else if (type === 'w') {
      const wid = this.def.weapon || 'smg', W = WEAPONS[wid];
      me.lo = { ...me.lo, primary: wid };
      me.ammo.p = { mag: W.mag, res: W.reserve };
      this.game.setSlot(me, 'p', true);
      this.gotWeapon = true;
      this.game.ui.banner(W.name.toUpperCase(), 'Swap weapons from the ammo panel or the ring', '#ff3d9a');
      const o = this.def.onWeapon; if (o) { o.say.forEach((t, k) => this.msgQ.push({ t: this.time + 0.8 + k * 4, text: t })); this.setObjective(o.obj, o.mark); }
    }
    else if (type === 'k') {
      this.keys.add('red'); this.game.ui.banner('RED ACCESS TOKEN', 'Opens red security doors', '#ff5a6a');
      const o = this.def.onKey; if (o) { o.say.forEach((t, k) => this.msgQ.push({ t: this.time + 0.8 + k * 4, text: t })); this.setObjective(o.obj, o.mark); }
    }
    sfx('pickup', null, type === 'k' ? 0.9 : 0.5);
    return true;
  }

  stepEnemy(e, me, dt) {
    const T = ENEMY[e.type];
    if (e.st !== 0) {
      e.deadT += dt;
      if (e.type === 'drone') {
        if (!e.onGround) { e.vel.y -= 20 * dt; moveBody(e, dt, false); e.yaw += dt * 8; }
        R.updateDrone(e.vis, e, dt);
      } else {
        // bodies keep flying after a blast, then drop
        if (!e.onGround || e.launchT > 0) {
          e.vel.y -= 20 * dt; moveBody(e, dt, false);
          if (e.launchT > 0) e.launchT -= dt;
          if (e.onGround) { e.vel.x *= 0.6; e.vel.z *= 0.6; if (e.launchT < 1.35) e.launchT = 0; }
        }
        e.flags = e.launchT > 0 && !e.onGround ? 128 : 0;
        R.updateCharacter(e.vis, e, dt, { visible: true, enemy: true, showTag: false, xray: false });
      }
      return;
    }
    const eye = { x: e.pos.x, y: e.pos.y + (e.type === 'drone' ? 0.3 : 1.6), z: e.pos.z };
    const chest = { x: me.pos.x, y: me.pos.y + me.h * 0.65, z: me.pos.z };
    const dx = chest.x - eye.x, dz = chest.z - eye.z, dist = Math.hypot(dx, dz);
    // perception (every ~0.15s)
    e.think -= dt;
    if (e.think <= 0) {
      e.think = 0.15;
      const clipped = (me.flags & 1) !== 0;
      let sees = false;
      if (me.st === 0 && dist < T.sight && (!clipped || dist < 3)) {
        const facing = Math.atan2(-dx, -dz);
        let da = facing - e.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        if ((e.state === 'alert' || Math.abs(da) < 1.0 || dist < 4) && hasLOS(eye, chest)) sees = true;
      }
      if (sees) { if (e.state !== 'alert') this.alert(e, me.pos); e.lastSeen = { x: me.pos.x, z: me.pos.z }; e.lostT = 0; }
      e.sees = sees;
    }
    if (e.sees) e.seeT += dt; else { e.seeT = 0; if (e.state === 'alert') { e.lostT += dt; if (e.lostT > 12) e.state = 'idle'; } }
    // movement goal
    let wantX = 0, wantZ = 0, faceYaw = e.yaw;
    if (e.state === 'alert') {
      if (e.sees) {
        faceYaw = Math.atan2(-dx, -dz);
        e.strafeT -= dt; if (e.strafeT <= 0) { e.strafeT = 0.8 + Math.random() * 1.4; e.strafe = Math.random() < 0.5 ? -1 : 1; }
        const rx = Math.cos(faceYaw), rz = -Math.sin(faceYaw), fx = -Math.sin(faceYaw), fz = -Math.cos(faceYaw);
        const keep = e.type === 'drone' ? 8 : 11;
        const fwd = dist > keep + 4 ? 0.8 : dist < keep - 4 ? -0.6 : 0;
        wantX = rx * e.strafe * 0.6 + fx * fwd; wantZ = rz * e.strafe * 0.6 + fz * fwd;
        e.path = null;
      } else if (e.lastSeen) {
        e.pathT -= dt;
        if (!e.path || e.pathT <= 0) { e.path = findPath(e.pos.x, e.pos.z, e.lastSeen.x, e.lastSeen.z) || []; e.pathT = 1.2; }
        const n = e.path[0];
        if (n) {
          if (Math.hypot(n.x - e.pos.x, n.z - e.pos.z) < 0.7) e.path.shift();
          const L = Math.hypot(n.x - e.pos.x, n.z - e.pos.z) || 1;
          wantX = (n.x - e.pos.x) / L; wantZ = (n.z - e.pos.z) / L;
          faceYaw = Math.atan2(-wantX, -wantZ);
        }
      }
    } else {
      // idle: drift home, drones bob
      const hx = e.home.x - e.pos.x, hz = e.home.z - e.pos.z, hl = Math.hypot(hx, hz);
      if (e.patrol) { // walk the route, cell to cell
        const wp = e.patrol[e.pi % e.patrol.length], px = wp.x - e.pos.x, pz = wp.z - e.pos.z, pl = Math.hypot(px, pz);
        if (pl < 1) e.pi++;
        else { wantX = px / pl * 0.55; wantZ = pz / pl * 0.55; faceYaw = Math.atan2(-px, -pz); }
      } else if (hl > 1.5) { wantX = hx / hl * 0.5; wantZ = hz / hl * 0.5; faceYaw = Math.atan2(-hx, -hz); }
      else if (e.type === 'drone') faceYaw = e.yaw + dt * 0.4;
    }
    let ya = faceYaw - e.yaw; while (ya > Math.PI) ya -= Math.PI * 2; while (ya < -Math.PI) ya += Math.PI * 2;
    e.yaw += ya * Math.min(1, dt * 6);
    e.pitch = e.sees ? Math.atan2(chest.y - eye.y, dist) : 0;
    e.ryaw = e.yaw; e.rpitch = e.pitch;
    // physics
    if (e.launchT > 0) { e.launchT -= dt; if (e.onGround && e.launchT < 1.35) e.launchT = 0; }
    e.flags = e.launchT > 0 ? 128 : 0;
    if (e.stunT > 0) { e.stunT -= dt; wantX = wantZ = 0; }
    const sp = T.speed;
    const k = Math.min(1, dt * (e.stunT > 0 ? 1 : 8));
    if (e.stunT <= 0) { e.vel.x += (wantX * sp - e.vel.x) * k; e.vel.z += (wantZ * sp - e.vel.z) * k; }
    if (e.type === 'drone') {
      e.bob += dt;
      const alt = Math.min(MAP.ceil - 1.2, (this.def.droneAlt || 2.5) + Math.sin(e.bob * 1.3) * 0.3);
      e.vel.y += ((alt - e.pos.y) * 2 - e.vel.y) * Math.min(1, dt * 4);
      if (e.stunT > 0) e.vel.y -= 10 * dt;
    } else e.vel.y -= 20 * dt;
    moveBody(e, dt, false);
    if (e.blocked && e.type === 'enforcer' && e.onGround && e.state === 'alert' && !e.sees) e.vel.y = 6;
    // weapons
    if (e.state === 'alert' && e.sees && e.seeT > this.diff.react && me.st === 0 && e.stunT <= 0) {
      e.fireCd -= dt;
      if (e.type === 'enforcer') {
        if (e.burst > 0) { e.burstCd -= dt; if (e.burstCd <= 0) { e.burst--; e.burstCd = 0.13; this.enemyShot(e, me, dist, T); } }
        else if (e.fireCd <= 0) { e.fireCd = T.rate + Math.random() * 0.5; e.burst = 3; e.burstCd = 0; }
      } else if (e.fireCd <= 0) { e.fireCd = T.rate + Math.random() * 0.4; this.enemyShot(e, me, dist, T); }
    }
    if (e.type === 'drone') R.updateDrone(e.vis, e, dt);
    else R.updateCharacter(e.vis, e, dt, { visible: true, enemy: true, showTag: false, xray: this.game.has(me, 'debug') && !hasLOS({ x: me.pos.x, y: me.pos.y + 1.6, z: me.pos.z }, eye) });
  }

  enemyShot(e, me, dist, T) {
    const speed = Math.hypot(me.vel.x, me.vel.z);
    let p = T.acc + this.diff.acc - dist * 0.012 - (speed > 3 ? 0.15 : 0) - (me.onGround ? 0 : 0.1);
    p = Math.max(0.08, Math.min(0.85, p));
    const clipped = (me.flags & 1) !== 0;
    const hit = !clipped && Math.random() < p;
    const f = { x: -Math.sin(e.yaw), z: -Math.cos(e.yaw) };
    const o = e.type === 'drone' ? { x: e.pos.x + f.x * 0.4, y: e.pos.y + 0.25, z: e.pos.z + f.z * 0.4 } : { x: e.pos.x + f.x * 0.5 + Math.cos(e.yaw) * 0.15, y: e.pos.y + 1.35, z: e.pos.z + f.z * 0.5 - Math.sin(e.yaw) * 0.15 };
    let tx = me.pos.x, ty = me.pos.y + me.h * 0.6, tz = me.pos.z;
    if (!hit) { tx += (Math.random() - 0.5) * 2.4; ty += (Math.random() - 0.3) * 1.4; tz += (Math.random() - 0.5) * 2.4; }
    // stop the tracer at walls
    const dx = tx - o.x, dy = ty - o.y, dz = tz - o.z, L = Math.hypot(dx, dy, dz) || 1;
    const tw = rayWorld(o.x, o.y, o.z, dx / L, dy / L, dz / L, L + 6);
    const end = hit ? { x: tx, y: ty, z: tz } : { x: o.x + dx / L * tw, y: o.y + dy / L * tw, z: o.z + dz / L * tw };
    R.tracer(o.x, o.y, o.z, end.x, end.y, end.z, e.type === 'drone' ? 0xff4a6a : 0x7ad8ff);
    if (!hit) R.burst(end.x, end.y, end.z, 0xfff0c0, 2, 2, 0.12, 0.15, 6);
    sfx(e.type === 'drone' ? 'zap' : 'rifle', e.pos, 0.7);
    if (hit) this.game.applyDamage(me, T.dmg * this.diff.dmg, e, e.type, false, false);
  }

  finish() {
    this.done = true;
    const res = { id: this.def.id, time: this.time, par: this.def.par, kills: this.kills, enemies: this.enemyTotal, secrets: this.secrets.size, secretTotal: this.secretTotal, deaths: this.deaths, diff: this.diffId };
    res.medal = (res.time <= res.par && res.secrets === res.secretTotal && res.deaths === 0) ? 'Platinum' : res.time <= res.par ? 'Gold' : res.time <= res.par * 1.5 ? 'Silver' : 'Bronze';
    this.result = res;
    sfx('win');
    this.say(this.def.outro);
    this.game.ui.missionComplete && this.game.ui.missionComplete(res);
  }

  destroy() {
    for (const e of this.enemies) { if (e.type === 'drone') R.removeObj(e.vis.root); else R.removeCharacter(e.vis); }
    this.enemies.length = 0;
    for (const p of this.pickups) R.removeObj(p.g);
    this.pickups = [];
  }
}

// ---------------- saved progress ----------------
export function loadProgress() { try { return JSON.parse(localStorage.getItem('pb_campaign') || '{}'); } catch (e) { return {}; } }
export function saveResult(res) {
  const all = loadProgress();
  const prev = all[res.id];
  const rank = { Bronze: 1, Silver: 2, Gold: 3, Platinum: 4 };
  const best = !prev || res.time < prev.best;
  all[res.id] = {
    best: prev ? Math.min(prev.best, res.time) : res.time,
    medal: !prev || rank[res.medal] > rank[prev.medal] ? res.medal : prev.medal,
    secrets: Math.max(prev ? prev.secrets : 0, res.secrets),
  };
  try { localStorage.setItem('pb_campaign', JSON.stringify(all)); } catch (e) { /* */ }
  return best;
}
