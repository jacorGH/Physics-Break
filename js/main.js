// Physics Break — boot, menus, lobby, loadout, ring contents, camera and main loop.
import * as R from './render.js';
import { Game, fwd, esc } from './game.js';
import { Net, cleanCode } from './net.js';
import { initInput, consumeInput, setInputEnabled, inputHooks, usingTouch, setZones, readSafeArea, layoutZones } from './input.js';
import { initRing, openRing, closeRing, isRingOpen } from './ring.js';
import { initHud, updateHud, hud, activeSkills, clearHud, layoutButtons } from './hud.js';
import { initAudio, sfx, setListener, setVolume } from './audio.js';
import { icon, SKILL_ICON } from './icons.js';
import { rayWorld, hasLOS } from './physics.js';
import { setMap, MAP, MAP_LIST } from './map.js';
import { initNav } from './bots.js';
import { Campaign, MISSIONS, EPISODES, DIFFS, loadProgress, saveResult } from './campaign.js';
import { VERSION, RACES, RACE_IDS, WEAPONS, PRIMARY_IDS, SKILLS, SKILL_IDS, PRESETS, RADIO, TEAMS, essMax, sanitizeLoadout } from './data.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('pb_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pb_' + k, JSON.stringify(v)); } catch (e) { /* */ } },
};

const S = Object.assign({ sens: 1, aim: true, inv: false, q: 1, glow: true, vol: 0.8, fps: false, zone: 0.38, btn: 1, zones: false, map: 'shrine', diff: 'standard' }, store.get('settings', {}));
const profile = {
  name: store.get('name', 'Ghost' + Math.floor(Math.random() * 90 + 10)),
  lo: sanitizeLoadout(store.get('loadout', PRESETS[0])),
};

let game = null, net = null;
let overlay = null, menuScreen = 'sTitle', lastPh = null;
const view = { kick: 0, shake: 0, aimEnemy: null, spectating: null, specIdx: 0, orbit: 0, pendingCast: null, lastWeapon: null, lastSlot: null };

// ---------------- UI bridge for the game ----------------
const ui = {
  settings: S,
  toast: (t, k) => hud.toast(t, k),
  feed: (h) => hud.feed(h),
  hitmarker: (k, hs) => hud.hitmarker(k, hs),
  hurt: (a) => hud.hurt(a, game && game.me),
  radio: (n, t, c, at) => hud.radio(n, t, c, at),
  fired: (wid) => { view.kick += (WEAPONS[wid].recoil || 0) * 0.006; },
  shake: (a) => { view.shake = Math.min(1.2, view.shake + a); },
  downed: (by) => { hud.toast(by ? `Desynced by ${by}` : 'You desynced', 'bad'); if (isRingOpen()) closeRing(); },
  skillUsed: () => {},
  rosterChanged: () => { if (!overlay && game && (game.ph === 'lobby')) renderLobby(); if (overlay === 'sResults' || (game && game.ph === 'over')) renderResults(); },
  loadoutApplied: () => { const me = game && game.me; if (me) R.vmSetWeapon(game.weaponOf(me), TEAMS[me.team].color); },
  fatal: (msg) => fatal(msg),
  applyMap: (id) => applyMap(id),
  objective: (t) => hud.objective(t),
  banner: (t, sub, c) => hud.banner(t, sub, c),
  campaignStart: (c) => { hud.objective(c.objective); },
  missionComplete: (res) => onMissionComplete(res),
  phase: (e) => onPhase(e),
};

function onPhase(e) {
  const me = game && game.me;
  if (e.ph === 'prep') { hud.banner(`ROUND ${e.n}`, 'Get ready — swap loadouts now', '#ffd75a'); sfx('tick'); }
  if (e.ph === 'live') { hud.banner('ROOT RUN', 'Carry the Root Key to your uplink — or wipe them out', '#c9a6ff'); sfx('horn'); }
  if (e.ph === 'end') {
    const w = e.w;
    if (w < 0) hud.banner('DRAW', e.why);
    else hud.banner(`${TEAMS[w].name} TAKES THE ROUND`, e.why, TEAMS[w].css);
    if (me && w >= 0) sfx(w === me.team ? 'win' : 'lose');
  }
  if (e.ph === 'over' && me) { const w = game.score[0] > game.score[1] ? 0 : 1; sfx(w === me.team ? 'win' : 'lose'); }
}

function applyMap(id) {
  if (MAP.id === id) return;
  setMap(id); R.buildWorld(); initNav();
}

// ---------------- screens ----------------
const SCREENS = ['sTitle', 'sBoard', 'sBrief', 'sTally', 'sJoin', 'sLobby', 'sLoadout', 'sSettings', 'sHow', 'sPause', 'sResults', 'sBusy', 'sFatal'];
function baseScreen() {
  if (!game) return menuScreen;
  if (game.camp) return game.camp.done && view.tallyShown ? 'sTally' : null;
  if (game.ph === 'lobby') return 'sLobby';
  if (game.ph === 'over') return 'sResults';
  return null;
}
function refreshScreens() {
  const base = baseScreen();
  const show = overlay || base;
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== show);
  const inMatch = game && !base && !overlay;
  $('hud').classList.toggle('hidden', !game || !!base);
  setInputEnabled(!!inMatch);
  if (show === 'sBoard') renderBoardScreen();
  if (game && (game.mode === 'solo' || game.mode === 'campaign')) game.paused = overlay === 'sPause' || overlay === 'sLoadout' || overlay === 'sSettings';
  if (show === 'sLobby') renderLobby();
  if (show === 'sResults') renderResults();
  if (show === 'sPause') { const c = !!(game && game.camp); $('pRestart').classList.toggle('hidden', !c); $('pLoadout').classList.toggle('hidden', c); $('pauseBoard').classList.toggle('hidden', c); if (!c) renderBoard($('pauseBoard')); }
}
function openOverlay(id) { overlay = id; refreshScreens(); }
function closeOverlay() { overlay = null; refreshScreens(); }
function busy(text, onCancel) { $('busyTxt').textContent = text; $('busyCancel').onclick = onCancel; openOverlay('sBusy'); }

function fatal(msg) {
  leaveMatch(true);
  $('fatalTxt').textContent = msg;
  openOverlay('sFatal');
}

// ---------------- match lifecycle ----------------
function startGame(mode) {
  clearHud();
  if (mode !== 'client') applyMap(S.map);
  game = new Game({ mode, net, ui, me: { name: profile.name, lo: profile.lo } });
  lastPh = null;
  view.lastWeapon = null;
  if (mode === 'client') game.send({ t: 'hello', name: profile.name, lo: profile.lo, v: VERSION });
  overlay = null; refreshScreens();
}
async function hostMatch() {
  initAudio();
  net = new Net();
  let cancelled = false;
  busy('Opening a match…', () => { cancelled = true; net.close(); net = null; closeOverlay(); });
  try {
    await net.host();
    if (cancelled) return;
    net.onHostLost = () => {};
    startGame('host');
  } catch (err) {
    if (cancelled) return;
    net = null;
    overlay = null; menuScreen = 'sTitle'; refreshScreens();
    hud.toast(err.message);
    alertMenu(err.message);
  }
}
function alertMenu(msg) { $('fatalTxt').textContent = msg; $('sFatal').querySelector('h2').textContent = 'Could not start'; openOverlay('sFatal'); }
async function joinMatch(code) {
  initAudio();
  code = cleanCode(code);
  if (code.length !== 4) { $('joinErr').textContent = 'Codes are 4 characters.'; return; }
  net = new Net();
  let cancelled = false;
  busy(`Joining ${code}…`, () => { cancelled = true; net.close(); net = null; overlay = null; menuScreen = 'sJoin'; refreshScreens(); });
  try {
    await net.join(code);
    if (cancelled) return;
    net.onHostLost = () => { if (game) fatal('The host left the match.'); };
    startGame('client');
  } catch (err) {
    if (cancelled) return;
    net = null; overlay = null; menuScreen = 'sJoin'; refreshScreens();
    $('joinErr').textContent = err.message;
  }
}
function practice() { initAudio(); net = null; startGame('solo'); }
let pendingReload = null; // set when a new version is ready (see boot)
function leaveMatch(silent) {
  if (isRingOpen()) closeRing();
  const wasCampaign = !!(game && game.camp);
  if (game && net && !silent) { if (game.mode === 'host') net.broadcast({ t: 'bye' }); else net.send('host', { t: 'bye' }); }
  if (game) game.destroy();
  game = null;
  if (net) { const n = net; setTimeout(() => n.close(), 200); }
  net = null;
  clearHud();
  overlay = null; menuScreen = wasCampaign ? 'sBoard' : 'sTitle';
  if (!silent) refreshScreens();
  releaseWake();
  if (pendingReload) setTimeout(pendingReload, 300);
}

// ---------------- campaign ----------------
let briefMission = null;
function renderBoardScreen() {
  const prog = loadProgress();
  $('diffSel').value = S.diff || 'standard';
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  $('boardList').innerHTML = EPISODES.map(ep => `<div class="boardEp">EPISODE ${ep.n} · ${ep.name.toUpperCase()}</div><div class="boardRow">${MISSIONS.filter(m => m.ep === ep.n).map(m => {
    const p = prog[m.id];
    return `<div class="mcard ${m.soon ? 'soon' : 'play'}" data-m="${m.id}"><span class="mn">MISSION ${m.num}</span><b>${m.name}</b>${m.soon ? 'Coming in a later update' : m.tools}${p ? `<div class="best">${p.medal} · best ${fmt(p.best)} · secrets ${p.secrets}</div>` : ''}</div>`;
  }).join('')}</div>`).join('');
  $('boardList').querySelectorAll('.mcard.play').forEach(c => c.onclick = () => { sfx('click'); openBrief(MISSIONS.find(m => m.id === c.dataset.m)); });
}
function openBrief(m) {
  briefMission = m;
  $('briefEp').textContent = `EPISODE ${m.ep} · ${EPISODES[m.ep - 1].name.toUpperCase()} · MISSION ${m.num}`;
  $('briefName').textContent = m.name;
  $('briefText').textContent = m.brief;
  $('briefGoals').innerHTML = m.goals.map(g => `<div>${esc(g)}</div>`).join('');
  $('briefTools').textContent = `Your gear: ${m.tools} · Par time ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, '0')}`;
  menuScreen = 'sBrief'; refreshScreens();
}
function startCampaign(m) {
  initAudio(); clearHud();
  if (game) { game.destroy(); game = null; }
  net = null;
  game = new Game({ mode: 'campaign', net: null, ui, me: { name: profile.name, lo: m.loadout } });
  game.camp = new Campaign(game, m, S.diff || 'standard');
  lastPh = null; view.lastWeapon = null; view.tallyShown = false;
  overlay = null; refreshScreens();
  requestWake(); flashZones(2.5);
}
function onMissionComplete(res) {
  const best = saveResult(res);
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const m = MISSIONS.find(x => x.id === res.id), next = MISSIONS.find(x => x.num === m.num + 1);
  setTimeout(() => {
    if (!game || !game.camp) return;
    $('tallyEp').textContent = `MISSION ${m.num} · ${m.name.toUpperCase()} · ${DIFFS[res.diff].name.toUpperCase()}`;
    $('tallyMedal').textContent = res.medal.toUpperCase(); $('tallyMedal').className = 'medal ' + res.medal;
    $('tallyBoard').innerHTML = `<table>
      <tr><td>Time</td><td>${fmt(res.time)}${best ? ' <small>(new best)</small>' : ''}</td></tr>
      <tr><td>Par time</td><td>${fmt(res.par)}</td></tr>
      <tr><td>Takedowns</td><td>${res.kills} / ${res.enemies}</td></tr>
      <tr><td>Secrets</td><td>${res.secrets} / ${res.secretTotal}</td></tr>
      <tr><td>Rollbacks used</td><td>${res.deaths}</td></tr></table>`;
    $('tallyNext').textContent = next ? `Next: Mission ${next.num}, ${next.name}${next.soon ? ' (coming in a later update)' : ''}` : '';
    $('tallyNextBtn').classList.toggle('hidden', !next || !!next.soon);
    $('tallyNextBtn').onclick = () => { if (next && !next.soon) { sfx('click'); leaveMatch(true); openBrief(next); } };
    view.tallyShown = true; if (isRingOpen()) closeRing();
    refreshScreens();
  }, 2600);
}

// ---------------- lobby ----------------
function inviteText() {
  const url = location.origin + location.pathname + '?j=' + net.code;
  return { url, text: `Join my Physics Break match! Code: ${net.code}\n${url}` };
}
function renderLobby() {
  if (!game) return;
  const host = game.isHost, solo = game.mode === 'solo';
  $('codeCard').classList.toggle('hidden', solo);
  if (!solo && net) $('lobbyCode').textContent = net.code || '----';
  $('lobbyTitle').textContent = solo ? 'Practice' : host ? 'Your match' : 'Lobby';
  const humans = [...game.players.values()].filter(p => !p.isBot).length;
  $('lobbySub').innerHTML = solo ? 'Play against bots to learn the skills. Bots fill both teams.'
    : host ? `Text the code to your friends. ${humans} player${humans > 1 ? 's' : ''} here — bots fill empty spots.`
      : 'Connected. Waiting for the host to start…';
  for (const t of [0, 1]) {
    const list = game.teamPlayers(t);
    $(t ? 'teamB' : 'teamA').innerHTML = list.map(p => `<div class="pRow ${p.id === game.localId ? 'me' : ''} ${p.isBot ? 'bot' : ''}">
      <span class="pi">${icon(p.lo.race)}</span><span class="pn">${esc(p.name)}${p.isBot ? ' <small>(bot)</small>' : ''}</span>
      <span class="pl">${WEAPONS[p.lo.primary].short} · ${p.lo.skills.map(s => SKILLS[s].name.split(' ')[0]).join(', ')}</span></div>`).join('') || '<div class="pRow"><span class="pn" style="opacity:.5">empty</span></div>';
  }
  const st = game.settings;
  if (host) {
    $('lobbySet').innerHTML = `
      <label>Map <select id="lsMap">${MAP_LIST.map(m => `<option value="${m.id}" ${m.id === st.map ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
      <label>Team size <select id="lsSize">${[1, 2, 3, 4].map(n => `<option ${n === st.teamSize ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Bots fill <input type="checkbox" id="lsFill" ${st.fill ? 'checked' : ''}></label>
      <label>Bots <select id="lsDiff">${['easy', 'normal', 'hard'].map(d => `<option ${d === st.diff ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label>Rounds to win <select id="lsRtw">${[2, 3, 4, 5].map(n => `<option ${n === st.rtw ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    const upd = () => {
      st.teamSize = +$('lsSize').value; st.fill = $('lsFill').checked; st.diff = $('lsDiff').value; st.rtw = +$('lsRtw').value;
      game.rebuildBots(); renderLobby();
    };
    ['lsSize', 'lsFill', 'lsDiff', 'lsRtw'].forEach(id => $(id).addEventListener('change', upd));
    $('lsMap').addEventListener('change', () => {
      st.map = $('lsMap').value; S.map = st.map; store.set('settings', S);
      applyMap(st.map); game.sendRoster(); renderLobby();
    });
  } else {
    $('lobbySet').innerHTML = `<span>${(MAP_LIST.find(m => m.id === st.map) || MAP_LIST[0]).name} · ${st.teamSize}v${st.teamSize} · bots ${st.fill ? st.diff : 'off'} · first to ${st.rtw}</span>`;
  }
  $('lStart').disabled = !host;
  $('lStart').textContent = host ? 'Start match' : 'Waiting for host';
}
function switchTeam() {
  if (!game) return;
  if (game.isHost) { const me = game.me; me.team = 1 - me.team; game.rebuildBots(); renderLobby(); }
  else game.send({ t: 'team' });
}

// ---------------- results / scoreboard ----------------
function renderBoard(el) {
  if (!game) return;
  const rows = [...game.players.values()].sort((a, b) => a.team - b.team || b.stats.k - a.stats.k);
  el.innerHTML = `<table><tr><th>Player</th><th>Takedowns</th><th>Desynced</th><th>Rollbacks</th><th>Uploads</th></tr>${rows.map(p => `<tr class="${p.team ? 'tB' : 'tA'} ${p.id === game.localId ? 'me' : ''}"><td>${esc(p.name)}${p.isBot ? ' <small>(bot)</small>' : ''}</td><td>${p.stats.k}</td><td>${p.stats.d}</td><td>${p.stats.r}</td><td>${p.stats.x}</td></tr>`).join('')}</table>`;
}
function renderResults() {
  if (!game) return;
  const [a, b] = game.score;
  const w = a > b ? 0 : b > a ? 1 : -1;
  $('resTitle').textContent = w < 0 ? 'Match drawn' : `${TEAMS[w].name} wins`;
  $('resTitle').style.color = w < 0 ? '' : TEAMS[w].css;
  $('resSub').textContent = `${TEAMS[0].name} ${a} — ${b} ${TEAMS[1].name}`;
  renderBoard($('resBoard'));
  $('rAgain').disabled = !game.isHost; $('rLobby').disabled = !game.isHost;
  if (!game.isHost) $('resSub').textContent += ' · waiting for the host';
}

// ---------------- loadout editor ----------------
let edit = null, loReturn = null;
function openLoadout() {
  edit = JSON.parse(JSON.stringify(profile.lo));
  loReturn = overlay;
  renderLoadout();
  openOverlay('sLoadout');
}
function renderLoadout() {
  $('presetRow').innerHTML = PRESETS.map((p, i) => `<button data-p="${i}">${p.name}</button>`).join('');
  $('presetRow').querySelectorAll('button').forEach(b => b.onclick = () => { edit = sanitizeLoadout(PRESETS[+b.dataset.p]); sfx('click'); renderLoadout(); });
  $('raceRow').innerHTML = RACE_IDS.map(r => {
    const R0 = RACES[r];
    return `<div class="card ${edit.race === r ? 'on' : ''}" data-r="${r}"><div class="ct"><i>${icon(r)}</i>${R0.name}</div>HP ${R0.hp} · Speed ${Math.round(R0.speed * 100)}% · Bandwidth ${R0.ess}<br>${R0.perk}</div>`;
  }).join('');
  $('raceRow').querySelectorAll('.card').forEach(c => c.onclick = () => { edit.race = c.dataset.r; edit = sanitizeLoadout(edit); sfx('click'); renderLoadout(); });
  $('wpnRow').innerHTML = PRIMARY_IDS.map(w => {
    const W0 = WEAPONS[w];
    const stat = W0.melee ? `${W0.dmg} dmg · lunge · no ammo` : `${W0.dmg}${W0.pellets > 1 ? '×' + W0.pellets : ''} dmg · ${Math.round(60 / W0.rate)}/min · ${W0.mag} mag`;
    return `<div class="card ${edit.primary === w ? 'on' : ''}" data-w="${w}"><div class="ct"><i>${icon(w)}</i>${W0.name}</div>${stat}</div>`;
  }).join('');
  $('wpnRow').querySelectorAll('.card').forEach(c => c.onclick = () => { edit.primary = c.dataset.w; sfx('click'); renderLoadout(); });
  const slots = RACES[edit.race].slots;
  const em = essMax(edit.race, edit.skills);
  $('slotInfo').textContent = `${edit.skills.length}/${slots} slots`;
  $('essMeter').innerHTML = `Bandwidth: <b>${em}</b> of ${RACES[edit.race].ess}. Hardware takes permanent overhead; exploits spend bandwidth and it refills.`;
  $('skRow').innerHTML = SKILL_IDS.map(s => {
    const k = SKILLS[s], on = edit.skills.includes(s);
    const full = !on && edit.skills.length >= slots;
    const tag = k.kind === 'magic' ? `EXPLOIT · ${k.cost} BW` : `HARDWARE · −${k.essCost} max BW`;
    return `<div class="card ${on ? 'on' : ''} ${full ? 'off' : ''}" data-s="${s}"><div class="ct"><i>${icon(SKILL_ICON[s])}</i>${k.name}</div><span class="tagk ${k.kind}">${tag}</span>${k.desc}</div>`;
  }).join('');
  $('skRow').querySelectorAll('.card').forEach(c => c.onclick = () => {
    const s = c.dataset.s, i = edit.skills.indexOf(s);
    if (i >= 0) edit.skills.splice(i, 1);
    else if (edit.skills.length < RACES[edit.race].slots) edit.skills.push(s);
    else { sfx('denied'); return; }
    sfx('click'); renderLoadout();
  });
}
function saveLoadout(lo) {
  profile.lo = sanitizeLoadout(lo);
  store.set('loadout', profile.lo);
  if (!game) return;
  const me = game.me;
  if (game.isHost) game.changeLoadout(me, profile.lo);
  else game.send({ t: 'lo', lo: profile.lo });
  if (game.ph === 'live' || game.ph === 'end') hud.toast('Loadout set — it applies next round');
  else if (game.ph === 'prep') hud.toast('Loadout applied', 'good');
  if (game.ph === 'lobby') renderLobby();
}

// ---------------- ring menu contents ----------------
function loSummary(lo) { return `${RACES[lo.race].name} · ${lo.primary ? WEAPONS[lo.primary].short : 'Backup'} · ${lo.skills.map(s => SKILLS[s].name).join(', ')}`; }
function buildRings() {
  const me = game.me;
  const same = (a, b) => a.race === b.race && a.primary === b.primary && a.skills.join() === b.skills.join();
  const custom = profile.lo;
  const loItems = [...PRESETS.map(p => sanitizeLoadout(p)), custom].map((lo, i) => ({
    label: i < PRESETS.length ? PRESETS[i].name : 'My loadout', icon: lo.race, sub: loSummary(lo), active: same(lo, me.lo),
    act: () => saveLoadout(lo),
  }));
  const wItems = [
    ...(me.lo.primary ? [{ label: WEAPONS[me.lo.primary].short, icon: me.lo.primary, sub: WEAPONS[me.lo.primary].name, active: me.slot === 'p', act: () => game.setSlot(me, 'p', true) }] : []),
    { label: WEAPONS.pistol.short, icon: 'pistol', sub: WEAPONS.pistol.name, active: me.slot === 's', act: () => game.setSlot(me, 's', true) },
    { label: 'Reload', icon: 'reload', sub: 'Top off the magazine', act: () => { view.pendingReload = true; } },
  ];
  const sItems = me.lo.skills.map(s => {
    const k = SKILLS[s];
    const why = game.canCast(me, s);
    return {
      label: k.name, icon: SKILL_ICON[s], sub: k.passive ? 'Passive — always on' : (k.kind === 'magic' ? `${k.cost} bandwidth · ` : '') + k.desc,
      disabled: !!why, disabledWhy: why, act: () => { view.pendingCast = s; },
    };
  });
  if (!sItems.length) sItems.push({ label: 'No skills', icon: 'loadout', sub: 'Add skills in your loadout', disabled: true });
  const rItems = RADIO.map(r => ({ label: r.text.replace(/!$/, ''), icon: r.id, sub: 'Send to your team', act: () => sendRadio(r.id) }));
  if (game.camp) return [
    { id: 'weapons', title: 'WEAPONS', items: wItems },
    { id: 'skills', title: 'SKILLS', items: sItems },
  ];
  return [
    { id: 'loadout', title: 'LOADOUT', items: loItems },
    { id: 'weapons', title: 'WEAPONS', items: wItems },
    { id: 'skills', title: 'SKILLS', items: sItems },
    { id: 'radio', title: 'RADIO', items: rItems },
  ];
}
function sendRadio(id) {
  const me = game.me;
  let at = null;
  if (id === 'enemy' && me) {
    const o = { x: me.pos.x, y: me.pos.y + me.h * 0.9, z: me.pos.z }, d = fwd(me.yaw, me.pitch);
    const t = rayWorld(o.x, o.y, o.z, d.x, d.y, d.z, 80);
    at = [+(o.x + d.x * t).toFixed(2), +(o.y + d.y * t).toFixed(2), +(o.z + d.z * t).toFixed(2)];
  }
  if (game.isHost) game.fx({ k: 'radio', id: game.localId, m: id, at });
  else game.send({ t: 'radio', m: id, at });
}
inputHooks.onRing = (dir) => {
  if (!game || !game.me || isRingOpen()) return;
  const map = { up: 'radio', down: 'skills', left: 'weapons', right: 'loadout', button: 'skills' };
  openRing(buildRings(), map[dir] || 'skills', () => {});
};
inputHooks.onMenu = () => { if (game) openOverlay('sPause'); };
inputHooks.onTapLook = () => { view.specIdx++; };

// ---------------- camera ----------------
function updateCamera(dt, inp) {
  const cam = R.camera;
  const me = game && game.me;
  view.spectating = null;
  if (!game || !me || game.ph === 'lobby' || game.ph === 'over') {
    view.orbit += dt * 0.08;
    cam.position.set(Math.cos(view.orbit) * 30, 13, Math.sin(view.orbit) * 22);
    cam.lookAt(0, 1.5, 0);
    R.setFov(R.baseFov);
    return false;
  }
  if (me.st === 0) {
    view.kick = Math.max(0, view.kick - dt * 0.5);
    view.kick *= Math.pow(0.0005, dt);
    // explosion shake, and a wobble while you're launched through the air
    view.shake = Math.max(0, view.shake - dt * 1.8);
    const sh = view.shake * view.shake, jit = () => (Math.random() - 0.5) * sh;
    const tumble = me.launchT > 0 ? Math.min(1, me.launchT) : 0;
    cam.position.set(me.pos.x + jit() * 0.12, me.pos.y + me.h * 0.9 + jit() * 0.12, me.pos.z + jit() * 0.12);
    cam.rotation.set(me.pitch + view.kick + jit() * 0.07, me.yaw + jit() * 0.07, Math.sin(game.time * 8) * 0.12 * tumble + jit() * 0.05);
    const w = WEAPONS[game.weaponOf(me)];
    let fov = me.scoped ? w.scope : R.baseFov + (me.dashT > 0 ? 8 : 0) + (me.phaseT > 0 ? 4 : 0);
    R.setFov(R.camera.fov + (fov - R.camera.fov) * Math.min(1, dt * 14));
    return true;
  }
  if (me.st === 1) {
    cam.position.set(me.pos.x, me.pos.y + 0.45, me.pos.z);
    cam.rotation.set(0.25, me.yaw, 0.35);
    R.setFov(R.baseFov);
    return false;
  }
  // spectate a teammate
  const mates = game.teamPlayers(me.team).filter(p => p.st === 0 && p !== me);
  R.setFov(R.baseFov);
  if (!mates.length) {
    view.spectating = 'map';
    view.orbit += dt * 0.1;
    cam.position.set(Math.cos(view.orbit) * 26, 16, Math.sin(view.orbit) * 18);
    cam.lookAt(0, 1, 0);
    return false;
  }
  const t = mates[view.specIdx % mates.length];
  view.spectating = t.name;
  const head = { x: t.rpos.x, y: t.rpos.y + t.h + 0.3, z: t.rpos.z };
  const f = fwd(t.ryaw, -0.25);
  let dist = 3.6;
  const hit = rayWorld(head.x, head.y, head.z, -f.x, -f.y, -f.z, dist);
  dist = Math.max(0.6, hit - 0.3);
  cam.position.set(head.x - f.x * dist, head.y - f.y * dist + 0.2, head.z - f.z * dist);
  cam.lookAt(head.x + f.x * 4, head.y - 0.4, head.z + f.z * 4);
  return false;
}

// ---------------- render sync ----------------
function syncWorld(dt) {
  const me = game.me;
  const camPos = R.camera.position;
  // what am I aiming at?
  view.aimEnemy = null;
  if (me && me.st === 0) {
    const o = { x: me.pos.x, y: me.pos.y + me.h * 0.9, z: me.pos.z }, d = fwd(me.yaw, me.pitch);
    const tw = rayWorld(o.x, o.y, o.z, d.x, d.y, d.z, 90);
    const hit = game.rayPlayers(o, d, tw, me);
    if (hit && hit.q.team !== me.team) view.aimEnemy = hit.q;
  }
  const vision = me && me.st === 0 && game.has(me, 'debug');
  for (const p of game.players.values()) {
    const isMe = p.id === game.localId;
    if (!p.char) p.char = R.makeCharacter(p);
    const enemy = me ? p.team !== me.team : true;
    const visible = p.st !== 3 && !(isMe && p.st !== 2) && game.ph !== 'lobby' && game.ph !== 'over';
    let xray = false;
    if (vision && enemy && p.st === 0 && visible) {
      const dd = Math.hypot(p.rpos.x - me.pos.x, p.rpos.z - me.pos.z);
      if (dd < 35 && !hasLOS({ x: camPos.x, y: camPos.y, z: camPos.z }, { x: p.rpos.x, y: p.rpos.y + p.h * 0.6, z: p.rpos.z })) xray = true;
    }
    R.updateCharacter(p.char, p, dt, { visible, enemy, showTag: !enemy || view.aimEnemy === p, xray });
  }
  // artifact
  const a = game.art;
  let ap = { x: a.x, y: a.y + (a.st === 'home' ? 0.9 : 0.3) + Math.sin(game.time * 2) * 0.12, z: a.z };
  if (a.st === 'carried') {
    const c = game.players.get(a.carrier);
    if (c) {
      if (c.id === game.localId && me.st === 0) ap = { x: c.pos.x, y: -50, z: c.pos.z };
      else ap = { x: c.rpos.x, y: c.rpos.y + c.h + 0.6, z: c.rpos.z };
    }
  }
  const showArt = !game.camp && (game.ph === 'prep' || game.ph === 'live' || game.ph === 'end');
  R.updateArtifact(showArt ? ap : { x: 0, y: -50, z: 0 }, a.st === 'carried');
  let ct = -1;
  if (a.st === 'carried') { const c = game.players.get(a.carrier); if (c) ct = c.team; }
  R.updatePads(ct);
  R.syncTotems(game.totems);
  R.syncFields(game.fields);
  R.syncProps(game.props, dt);
}

// ---------------- main loop ----------------
let last = performance.now(), fpsT = 0, fpsN = 0, fpsV = 0, pingT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  if (dt <= 0) return;
  let showVM = false;
  if (game) {
    const inp = consumeInput();
    const me = game.me;
    // map skill buttons to skill ids
    if (inp.cast && me) { const act = activeSkills(me); inp.cast = act[{ sk1: 0, sk2: 1, sk3: 2 }[inp.cast]] || null; }
    if (view.pendingCast) { inp.cast = view.pendingCast; view.pendingCast = null; }
    if (view.pendingReload) { inp.reload = true; view.pendingReload = false; }
    if (isRingOpen()) { inp.fire = false; inp.mx = inp.mz = 0; }
    if (me && me.st === 0 && !game.paused) {
      let k = 0.0042 * S.sens * (usingTouch ? 1 : 0.8);
      if (me.scoped) k *= WEAPONS.sniper.scope / R.baseFov;
      if (view.aimEnemy && S.aim && usingTouch) k *= 0.6;
      me.yaw -= inp.lookDX * k;
      me.pitch -= inp.lookDY * k * (S.inv ? -1 : 1);
      me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch));
    }
    // fixed-ish sub-steps so a slow frame doesn't slow the match down
    const steps = Math.ceil(dt / 0.034), sdt = dt / steps;
    for (let i = 0; i < steps && game; i++) {
      game.update(sdt, i === 0 ? inp : { ...inp, firePressed: false, jumpPressed: false, reload: false, swap: false, scope: false, cast: null, lookDX: 0, lookDY: 0 });
    }
    if (game && game.mode === 'client' && performance.now() - game.lastHostMsg > ((game.ph === 'lobby' || game.ph === 'over') ? 25000 : 10000)) fatal('Lost connection to the host.');
    if (game) {
      if (game.ph !== lastPh) { lastPh = game.ph; onPhChange(); }
      showVM = updateCamera(dt, inp);
      syncWorld(dt);
      const me2 = game.me;
      if (me2) {
        const wid = game.weaponOf(me2);
        if (view.lastWeapon !== wid + me2.team) { view.lastWeapon = wid + me2.team; R.vmSetWeapon(wid, TEAMS[me2.team].color); }
        R.vmUpdate(dt, { speed: me2.onGround ? Math.hypot(me2.vel.x, me2.vel.z) : 0, lookDX: inp.lookDX, lookDY: inp.lookDY, reloading: me2.reloadT > 0 ? Math.sin(Math.min(1, 1 - me2.reloadT / WEAPONS[wid].reload) * Math.PI) : 0, visible: showVM, ghost: me2.phaseT > 0, scoped: me2.scoped });
        updateHud(game, dt, view);
        setListener(R.camera.position.x, R.camera.position.y, R.camera.position.z, me2.st === 0 ? me2.yaw : R.camera.rotation.y);
      }
      if (game.mode === 'client' && S.fps) { pingT -= dt; if (pingT <= 0) { pingT = 2; game.send({ t: 'ping', c: performance.now() }); } }
    }
  } else updateCamera(dt);
  R.frame(dt, showVM);
  // fps
  fpsN++; fpsT += dt;
  if (fpsT > 0.5) { fpsV = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  $('fps').textContent = S.fps ? `${fpsV} fps${game && game.ping != null ? ' · ' + game.ping + ' ms' : ''}${game && game.mode === 'host' ? ' · ' + (net ? net.conns.size : 0) + ' peers' : ''}` : '';
  zonesT -= dt;
  $('zones').classList.toggle('show', !!(game && !baseScreen() && !overlay && (S.zones || zonesT > 0)));
  // orientation hint
  const portrait = window.innerHeight > window.innerWidth;
  $('rotate').classList.toggle('hidden', !(portrait && game && !baseScreen() && !overlay && ('ontouchstart' in window)));
}
function onPhChange() {
  if (!game) return;
  if (game.ph === 'prep' || game.ph === 'live') requestWake();
  if (game.ph === 'prep' && game.roundNum === 1) flashZones(2.5);
  if (game.ph === 'over' && isRingOpen()) closeRing();
  if (overlay === 'sResults') overlay = null;
  refreshScreens();
}

// wake lock keeps the screen on during matches
let wake = null;
async function requestWake() { try { if (!wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* */ } }
function releaseWake() { try { if (wake) wake.release(); } catch (e) { /* */ } wake = null; }

// ---------------- how to play ----------------
function howHtml() {
  return `
  <h3>The world</h3>
  Since the Crash, reality runs like buggy software. Some people can feel the seams and use them: they <b>clip</b> through thin walls, switch off gravity, warp across a room, roll a fallen friend back. The corp that rebuilt the city, <b style="color:var(--a)">SYSOP</b>, patches those bugs and wants to sell them back. The <b style="color:var(--b)">GLITCH</b> crews want them free.
  <h3>Campaign</h3>
  Short missions with secrets, a par time and a medal at the end. Each mission hands you a new tool. Missions save checkpoints; if you go down you roll back to the last one.
  <h3>Root Run (with friends)</h3>
  One Root Key spawns in the middle. Carry it onto your own team's <b>uplink</b> and hold it there for 3 seconds, or take down every enemy. No respawning mid-round: a teammate with <b>Rollback</b> can bring you back before you desync for good.
  <h3>Controls (phone sideways)</h3>
  <b>Left thumb</b> in the left zone: move. <b>Right thumb</b> in the right zone: look (the fire button aims too). A thin dead strip between them ignores touches.<br>
  <b>Skill buttons</b> fire your active skills. Tap the <b>weapon panel</b> (top right) to swap weapons.<br>
  <b>Ring menu</b>: two fingers down together, swipe the same way. Up = Radio, down = Skills, left = Weapons, right = Loadout. In the ring, swipe sideways to spin, up/down to change ring, tap to use. The ring button at the top opens it too.<br>
  On a computer: WASD, mouse, click to fire, Space jump, R reload, Q swap, 1/2/3 skills, Tab ring, right-click scope.
  <h3>Exploits and hardware</h3>
  <b>Bandwidth</b> (purple bar) powers exploits and refills. <b>Hardware</b> is always ready but takes permanent overhead from your max bandwidth.<br>
  <b>Clip</b> — walk through thin walls and objects; bullets pass through you. Thick walls and doors stop you. Flickering walls are the obvious ones.<br>
  <b>Lowgrav</b> — float for 6s; hold Jump to rise. · <b>Warp</b> — skip 9m through walls.<br>
  <b>Rollback</b>, <b>Ragdoll</b>, <b>Checkpoint</b>, <b>Overclock</b> (dash), <b>Lock-On</b> (accuracy), <b>Debug View</b> (see enemies through walls), <b>Hotfix</b> (patches an area so exploits stop working).
  <h3>Red barrels</h3>
  Shoot one and it bursts a moment later: it hurts and launches everyone close by (you too) and sets off other barrels. Clip makes you immune. <b>Ragdoll</b> a barrel to throw it: it blows up when it hits a wall, the floor or an enemy. Walk into one to shove it into place.
  <h3>Builds</h3>
  Stock (4 skill slots) · Stretch (fast, heals quickly) · Squash (resists exploits) · Upscale (150 health, thick skin).`;
}

// ---------------- boot ----------------
function bindUI() {
  $('verLbl').textContent = 'v' + VERSION + ' · tech demo';
  for (const id of ['nameIn', 'nameIn2']) {
    $(id).value = profile.name;
    $(id).addEventListener('input', () => {
      profile.name = $(id).value.trim().slice(0, 14) || 'Ghost'; store.set('name', profile.name);
      const other = $(id === 'nameIn' ? 'nameIn2' : 'nameIn'); if (other.value !== $(id).value) other.value = $(id).value;
    });
  }
  $('mHost').onclick = () => hostMatch();
  $('mJoin').onclick = () => { menuScreen = 'sJoin'; $('joinErr').textContent = ''; refreshScreens(); setTimeout(() => $('codeIn').focus(), 50); };
  $('mSolo').onclick = () => practice();
  $('mCampaign').onclick = () => { sfx('click'); menuScreen = 'sBoard'; refreshScreens(); };
  $('diffSel').onchange = () => { S.diff = $('diffSel').value; store.set('settings', S); };
  $('briefGo').onclick = () => { if (briefMission) startCampaign(briefMission); };
  $('briefBack').onclick = () => { sfx('click'); menuScreen = 'sBoard'; refreshScreens(); };
  $('tallyBoardBtn').onclick = () => leaveMatch();
  $('tallyAgain').onclick = () => { const m = game && game.camp && game.camp.def; if (m) startCampaign(m); };
  $('pRestart').onclick = () => { const m = game && game.camp && game.camp.def; if (m) startCampaign(m); };
  $('mLoadout').onclick = () => openLoadout();
  $('mSettings').onclick = () => openSettings();
  $('mHow').onclick = () => { $('howBody').innerHTML = howHtml(); loReturn = overlay; openOverlay('sHow'); };
  $('codeIn').addEventListener('input', () => { const c = cleanCode($('codeIn').value); if ($('codeIn').value !== c) $('codeIn').value = c; $('joinErr').textContent = ''; });
  $('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') joinMatch($('codeIn').value); });
  $('jGo').onclick = () => joinMatch($('codeIn').value);
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => {
    sfx('click');
    if (overlay && overlay !== 'sBusy') { overlay = loReturn || null; loReturn = null; refreshScreens(); return; }
    menuScreen = menuScreen === 'sBrief' ? 'sBoard' : 'sTitle'; refreshScreens();
  });
  // lobby
  $('lText').innerHTML = icon('sms') + 'Text invite';
  $('lShare').innerHTML = icon('share') + 'Share';
  $('lCopy').innerHTML = icon('copy') + 'Copy';
  $('lText').onclick = () => { const { text } = inviteText(); location.href = 'sms:?&body=' + encodeURIComponent(text); };
  $('lShare').onclick = async () => {
    const { text, url } = inviteText();
    if (navigator.share) { try { await navigator.share({ title: 'Physics Break', text: `Join my Physics Break match! Code: ${net.code}`, url }); } catch (e) { /* */ } }
    else { try { await navigator.clipboard.writeText(text); hud.toast('Invite copied'); } catch (e) { /* */ } }
  };
  $('lCopy').onclick = async () => { try { await navigator.clipboard.writeText(inviteText().text); $('lCopy').innerHTML = icon('copy') + 'Copied!'; setTimeout(() => $('lCopy').innerHTML = icon('copy') + 'Copy', 1500); } catch (e) { /* */ } };
  $('lTeam').onclick = () => { sfx('click'); switchTeam(); };
  $('lLoadout').onclick = () => openLoadout();
  $('lStart').onclick = () => { if (game && game.isHost) { initAudio(); game.startMatch(); } };
  $('lLeave').onclick = () => leaveMatch();
  // loadout
  $('loSave').onclick = () => { saveLoadout(edit); sfx('click'); overlay = loReturn || null; loReturn = null; refreshScreens(); };
  // pause
  $('pResume').onclick = () => closeOverlay();
  $('pLoadout').onclick = () => openLoadout();
  $('pSettings').onclick = () => openSettings();
  $('pLeave').onclick = () => leaveMatch();
  // results
  $('rAgain').onclick = () => { if (game && game.isHost) game.startMatch(); };
  $('rLobby').onclick = () => {
    if (!game || !game.isHost) return;
    game.ph = 'lobby';
    for (const p of game.players.values()) p.st = 3;
    game.rebuildBots();
    lastPh = 'lobby'; refreshScreens();
  };
  $('rLeave').onclick = () => leaveMatch();
  $('fatalOk').onclick = () => { overlay = null; $('sFatal').querySelector('h2').textContent = 'Disconnected'; menuScreen = 'sTitle'; refreshScreens(); };
  // settings
  const setSync = () => {
    S.sens = +$('setSens').value; S.aim = $('setAim').checked; S.inv = $('setInv').checked; S.vol = +$('setVol').value; S.fps = $('setFps').checked;
    const q = +$('setQ').value; if (q !== S.q) { S.q = q; R.setQuality(q); }
    S.glow = $('setGlow').checked; R.setGlow(S.glow);
    S.zone = +$('setZone').value; S.btn = +$('setBtn').value; S.zones = $('setZones').checked;
    setZones(S.zone); relayout(); flashZones(2.5);
    setVolume(S.vol); store.set('settings', S);
  };
  ['setSens', 'setAim', 'setInv', 'setQ', 'setGlow', 'setVol', 'setFps', 'setZone', 'setBtn', 'setZones'].forEach(id => $(id).addEventListener('input', setSync));
  $('rotIco').innerHTML = icon('reload');
  window.addEventListener('resize', () => { R.resize(); relayout(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { R.resize(); relayout(); }, 300));
  document.addEventListener('visibilitychange', () => { if (document.hidden && game && (game.mode === 'solo' || game.mode === 'campaign') && !overlay && !baseScreen()) openOverlay('sPause'); });
  // first touch unlocks audio
  const unlock = () => { initAudio(); window.removeEventListener('touchend', unlock); window.removeEventListener('click', unlock); };
  window.addEventListener('touchend', unlock); window.addEventListener('click', unlock);
}
let zonesT = 0;
function flashZones(sec) { zonesT = Math.max(zonesT, sec); }
function relayout() { const sa = readSafeArea(); layoutButtons(S.btn, sa); layoutZones(); }
function openSettings() {
  $('setZone').value = S.zone; $('setBtn').value = S.btn; $('setZones').checked = S.zones;
  $('setSens').value = S.sens; $('setAim').checked = S.aim; $('setInv').checked = S.inv; $('setQ').value = S.q; $('setGlow').checked = S.glow; $('setVol').value = S.vol; $('setFps').checked = S.fps;
  loReturn = overlay; openOverlay('sSettings');
}

function boot() {
  setMap(S.map);
  R.initRender($('c'));
  R.setGlow(S.glow);
  R.setQuality(S.q);
  setVolume(S.vol);
  initInput($('layer'));
  initRing($('ring'));
  initHud();
  bindUI();
  setZones(S.zone); relayout();
  const q = new URLSearchParams(location.search).get('j');
  if (q) {
    $('codeIn').value = cleanCode(q);
    menuScreen = 'sJoin';
    history.replaceState(null, '', location.pathname);
  }
  refreshScreens();
  requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // look for a new version on every open; once it has installed, reload into it (right away on the
    // menus, or as soon as the current match ends) so nobody keeps playing an old copy
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const check = () => reg.update().catch(() => {});
      check();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || pendingReload) return;
      pendingReload = () => location.reload();
      if (!game) pendingReload();
    });
  }
  window.__sw = { get game() { return game; }, view, S, profile, R };
}
boot();
