// Physics Break — all tuning numbers live here.
export const VERSION = '0.8.1';
export const TITLE = 'PHYSICS BREAK';
export const TAGLINE = 'Reality has bugs. Use them.';

export const TEAMS = [
  // colors come from the key art: SYSOP hazard yellow + red visors, GLITCH graffiti magenta + cyan visors
  { name: 'SYSOP', tag: 'Corp security — patches reality', color: 0xffc23a, css: '#ffc23a', dark: 0x5a4210, visor: 0xff3a3a },
  { name: 'GLITCH', tag: 'Street crews — keep the exploits free', color: 0xff3d9a, css: '#ff3d9a', dark: 0x5a1238, visor: 0x3ad8ff },
];

// Builds: after the Crash some bodies render wrong. bw = bandwidth pool; bwRegen per second.
export const RACES = {
  stock:   { name: 'Stock',   hp: 100, speed: 1.0,  ess: 6, essRegen: 0.38, hpRegen: 3, regenDelay: 5, magicRes: 1,    dmgRes: 1,    slots: 4, r: 0.42, h: 1.8,
    perk: 'Standard render: 4 skill slots instead of 3.' },
  stretch: { name: 'Stretch', hp: 95,  speed: 1.08, ess: 6, essRegen: 0.38, hpRegen: 9, regenDelay: 3, magicRes: 1,    dmgRes: 1,    slots: 3, r: 0.4,  h: 1.95,
    perk: 'Pulled thin: fastest mover, heals quickly out of a fight.' },
  squash:  { name: 'Squash',  hp: 110, speed: 0.95, ess: 6, essRegen: 0.55, hpRegen: 3, regenDelay: 5, magicRes: 0.55, dmgRes: 1,    slots: 3, r: 0.46, h: 1.45,
    perk: 'Low-res and dense: shrugs off exploits, bandwidth refills fast.' },
  upscale: { name: 'Upscale', hp: 150, speed: 0.9,  ess: 5, essRegen: 0.34, hpRegen: 3, regenDelay: 5, magicRes: 1,    dmgRes: 0.85, slots: 3, r: 0.55, h: 2.2,
    perk: 'Blown up too big: huge health and thick skin. Big target.' },
};
export const RACE_IDS = ['stock', 'stretch', 'squash', 'upscale'];

// Weapons. dmg per bullet; rate = seconds between shots; spread in degrees
export const WEAPONS = {
  smg:     { name: 'Chatterbox SMG',     short: 'Chatterbox', dmg: 12, pellets: 1, rate: 0.075, mag: 32, reserve: 128, reload: 1.6, spread: 3.0, moveSpread: 1.5, falloff: [12, 30, 0.6], auto: true, recoil: 0.6, sound: 'smg' },
  rifle:   { name: 'Linebreaker Rifle',  short: 'Linebreaker', dmg: 18, pellets: 1, rate: 0.11, mag: 28, reserve: 112, reload: 1.9, spread: 1.5, moveSpread: 2.0, falloff: [25, 50, 0.7], auto: true, recoil: 0.9, sound: 'rifle' },
  shotgun: { name: 'Scatter Shotgun',    short: 'Scatter',    dmg: 10, pellets: 9, rate: 0.78,  mag: 6,  reserve: 30,  reload: 2.1, spread: 6.5, moveSpread: 1.0, falloff: [6, 18, 0.25], auto: true, recoil: 3.0, sound: 'shotgun' },
  sniper:  { name: 'Longshot Sniper',    short: 'Longshot',   dmg: 95, pellets: 1, rate: 1.25,  mag: 5,  reserve: 20,  reload: 2.4, spread: 5.0, scopedSpread: 0.15, moveSpread: 3, falloff: [60, 90, 0.9], auto: false, recoil: 4.0, scope: 28, sound: 'sniper' },
  blade:   { name: 'Edgecase Blade',     short: 'Edgecase',   dmg: 65, pellets: 0, rate: 0.55,  mag: 0,  reserve: 0,   reload: 0,   spread: 0, moveSpread: 0, range: 3.0, melee: true, auto: true, recoil: 0, sound: 'blade' },
  pistol:  { name: 'Backup Pistol',      short: 'Backup',     dmg: 24, pellets: 1, rate: 0.22,  mag: 12, reserve: 60,  reload: 1.3, spread: 1.3, moveSpread: 1.2, falloff: [15, 35, 0.65], auto: true, recoil: 1.2, sound: 'pistol' },
};
export const PRIMARY_IDS = ['smg', 'rifle', 'shotgun', 'sniper', 'blade'];
export const HEADSHOT = 1.4;

// Skills. 'magic' = exploits (spend bandwidth); 'tech' = hardware (takes permanent overhead from max bandwidth)
export const SKILLS = {
  clip:       { short: 'CLIP',     name: 'Clip',       kind: 'magic', cost: 2.5, cd: 5,  dur: 4,  desc: 'Turn to static for 4s. Walk through thin walls and objects, and bullets pass through you. You cannot shoot.' },
  lowgrav:    { short: 'LOWGRAV',  name: 'Lowgrav',    kind: 'magic', cost: 2,   cd: 4,  dur: 6,  desc: 'Gravity switches off for 6s. Hold Jump to rise, let go to drift down. You can shoot while floating.' },
  warp:       { short: 'WARP',     name: 'Warp',       kind: 'magic', cost: 1.5, cd: 2.5, dist: 9, desc: 'Skip 9m where you look, straight through walls.' },
  rollback:   { short: 'ROLLBACK', name: 'Rollback',   kind: 'magic', cost: 3,   cd: 3,  range: 12, desc: 'Roll a desynced teammate within 12m back to life with 60% health.' },
  ragdoll:    { short: 'RAGDOLL',  name: 'Ragdoll',    kind: 'magic', cost: 1.5, cd: 3,  range: 8, dmg: 12, desc: 'Break the physics in front of you: enemies get launched and floaters drop.' },
  checkpoint: { short: 'CHECKPT',  name: 'Checkpoint', kind: 'magic', cost: 3,   cd: 12, dur: 7, r: 5, heal: 16, desc: 'Plant a checkpoint beacon that heals teammates around it for 7s.' },
  overclock:  { short: 'OVERCLK',  name: 'Overclock',  kind: 'tech', essCost: 1,   cd: 3.2, desc: 'Hardware. A lightning-fast dash in the direction you are moving.' },
  lockon:     { short: 'LOCK-ON',  name: 'Lock-On',    kind: 'tech', essCost: 1,   passive: true, desc: 'Hardware, always on. Tighter spread and stronger aim assist on every gun.' },
  debug:      { short: 'DEBUG',    name: 'Debug View', kind: 'tech', essCost: 1,   passive: true, desc: 'Hardware, always on. See enemy hitboxes through walls within 35m.' },
  hotfix:     { short: 'HOTFIX',   name: 'Hotfix',     kind: 'tech', essCost: 1.5, cd: 18, dur: 10, r: 7, desc: 'Hardware. Patch an area for 10s: enemies inside cannot use exploits, lose bandwidth and get pulled out of Clip and Lowgrav.' },
};
export const SKILL_IDS = ['clip', 'lowgrav', 'warp', 'rollback', 'ragdoll', 'checkpoint', 'overclock', 'lockon', 'debug', 'hotfix'];

export const PRESETS = [
  { name: 'Clipper',    race: 'stretch', primary: 'smg',     skills: ['clip', 'warp', 'overclock'] },
  { name: 'Medic',      race: 'stock',   primary: 'rifle',   skills: ['lowgrav', 'rollback', 'checkpoint', 'ragdoll'] },
  { name: 'Tank',       race: 'upscale', primary: 'shotgun', skills: ['overclock', 'debug', 'hotfix'] },
  { name: 'Overwatch',  race: 'squash',  primary: 'sniper',  skills: ['lowgrav', 'lockon', 'warp'] },
  { name: 'Edgelord',   race: 'stretch', primary: 'blade',   skills: ['clip', 'overclock', 'rollback'] },
];

export const RADIO = [
  { id: 'go', text: 'Go for the Root Key!' },
  { id: 'def', text: 'Defend the uplink!' },
  { id: 'res', text: 'I need a rollback!' },
  { id: 'enemy', text: 'Enemy spotted here!' },
  { id: 'cover', text: 'Cover me!' },
  { id: 'push', text: 'Push now!' },
  { id: 'thx', text: 'Thanks!' },
  { id: 'gg', text: 'GG, good round!' },
];

export const MOVE = { speed: 6.2, accel: 60, airAccel: 14, jump: 7.2, gravity: 20, step: 0.56, dash: 17, dashTime: 0.17 };
// Explosive barrels (js/props.js). Shoot one to light it; it bursts after a short fuse, hurts and launches
// everyone in range, and sets off nearby barrels. Ragdoll a barrel and it flies like a grenade that pops on impact.
export const BARREL = {
  hp: 30, r: 0.36, h: 1.0, gravity: 20, friction: 5, bulletPush: 0.9,
  fuse: 0.32, radius: 6, dmg: 120, push: 15, lift: 8, chainDmg: 60, respawn: 30,
  throwSpeed: 16, throwLift: 4.5, armTime: 2.5,
};
export const RULES = { prepTime: 6, roundTime: 150, endTime: 5, bleedTime: 12, artifactReturn: 20, carrySpeed: 0.8, extractTime: 3, padR: 2.4, pickupR: 1.6, roundsToWin: 3, resHp: 0.6 };
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PEER_PREFIX = 'physicsbreak-v1-';

export function essMax(race, skills) {
  let m = RACES[race].ess;
  for (const s of skills) if (SKILLS[s] && SKILLS[s].kind === 'tech') m -= SKILLS[s].essCost;
  return Math.max(1, m);
}

// allowNoPrimary: campaign loadouts can start with only the Backup pistol
export function sanitizeLoadout(lo, allowNoPrimary = false) {
  const out = { race: 'stock', primary: 'rifle', skills: [] };
  if (lo && RACES[lo.race]) out.race = lo.race;
  if (lo && PRIMARY_IDS.includes(lo.primary)) out.primary = lo.primary;
  else if (allowNoPrimary && lo && lo.primary === null) out.primary = null;
  const slots = RACES[out.race].slots;
  if (lo && Array.isArray(lo.skills)) {
    for (const s of lo.skills) if (SKILLS[s] && !out.skills.includes(s) && out.skills.length < slots) out.skills.push(s);
  }
  if (lo && lo.name) out.name = String(lo.name).slice(0, 16);
  return out;
}
