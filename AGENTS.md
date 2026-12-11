# Physics Break — build guide

For anyone, person or AI, who continues building this game. Read **Golden rules** first, then use the recipe in **Recipes** that matches your task. Every fact here describes version **0.8.0** (December 2026). When code and this guide disagree, the code wins: fix the guide in the same change.

---

## 1. Golden rules

1. **The owner works only on an iPhone.** He pushes files to GitHub with GitMobile and edits in Textastic. Deliver changes as a **zip whose top folder is `physics-break`**, folders kept as they are. A zip of only the changed files is fine if you list them. Never ask him to run commands on a computer; explain steps in plain words, one tap at a time.
2. **Offline, no CDNs.** Every library, image and sound ships in the repo. Three.js r170 and PeerJS 1.5.4 live in `vendor/`. Never add a `<script src="https://…">`, a web font or a remote image.
3. **Every release:** raise `VERSION` in `js/data.js` **and** `VERSION` in `sw.js` (`physicsbreak-vX.Y.Z`), and add every new runtime file to `FILES` in `sw.js`. A file missing from that list breaks offline play. A version not raised leaves installed phones on the old copy.
4. **Stay legally clean.** Use the game's own words (SYSOP, GLITCH, Clip, Lowgrav, Warp, Rollback, Ragdoll, Root Key, bandwidth). No real brands, other games' names, characters or copied art. Copyright line: © 2026 Jacob Cooper. All rights reserved.
5. **Never rename saved or networked IDs**: skill, weapon and race IDs, storage keys, message names. Old phones and other players still send them. Storage keys start with `pb_`. The P2P peer prefix is `physicsbreak-v1-`; change it to `-v2-` only for a network change old versions cannot understand.
6. **Phone first.** Landscape, touch controls, smooth on a mid-range iPhone. Everything the player must read sits outside the bottom-right button cluster.
7. **Run the tests** in `tests/` before shipping if you have a computer. Each prints `PASS` or `FAIL`. Then push, and play the change on the phone.

---

## 2. The game in one minute

**Pitch:** since the Crash, the physical world runs like buggy software. Some people exploit the bugs: they **Clip** through thin walls, switch on **Lowgrav**, **Warp** across rooms and **Rollback** fallen friends. The corp **SYSOP** (hazard yellow) patches the bugs; the **GLITCH** crews (magenta) want them free. Tagline: *Reality has bugs. Use them.*

| Mode | What it is | Code |
|---|---|---|
| Campaign | Solo missions drawn as text grids: objectives, keys and doors, secrets, checkpoints, par time and a medal. Mission 1 *Hard Reset* (lab) and Mission 2 *Low Street* (night street) are playable; 3–11 show as "coming soon". | `js/campaign.js` |
| Root Run | Team play, 1–8 humans plus bots, over P2P with 4-character codes. Carry the Root Key to your uplink and hold it 3 s, or wipe the other team. Best of 5 (first to 3). | `js/game.js` (`hostRules`) |
| Practice | Root Run alone against bots. | `mode: 'solo'` |

Maps: **Shrine District** (`shrine`, the sunny plaza with the SYSOP spire) and **Hollow Deep** (`cave`). Campaign levels use the lab look (`lab`) or the night street look (`street`, set by the mission's `theme`).

---

## 3. Tech stack

- Plain ES modules, no build step, no npm at runtime. Open `index.html` from any static server.
- **Three.js r170** (`vendor/three.module.min.js`): rendering.
- **PeerJS 1.5.4** (`vendor/peerjs.min.js`, loaded as `window.Peer`): WebRTC P2P through the public PeerJS signalling server. Tests point it at a local server through `window.SW_PEER_OPTS`.
- **WebAudio synth** (`js/audio.js`): every sound is generated; there are no audio files.
- **PWA**: `manifest.webmanifest` + `sw.js` cache-first service worker, so it installs to the home screen and plays offline.
- Hosted on **GitHub Pages** (repository root, branch `main`).

---

## 4. File map

| File | Lines | What lives there |
|---|---|---|
| `index.html` | ~210 | All screens and HUD elements. Screens: `sTitle`, `sBoard` (mission board), `sBrief`, `sTally`, `sJoin`, `sLobby`, `sLoadout`, `sSettings`, `sHow`, `sPause`, `sResults`, `sBusy`, `sFatal`. HUD buttons: `bFire`, `bJump`, `bSk1`–`bSk3`, `bReload`, `bScope`, `bRing`, `bMenu`. |
| `style.css` | ~235 | All styling. Colours `--a` (SYSOP yellow), `--b` (GLITCH magenta), `--cy` (glitch cyan). `#tint.clip` is the first-person Clip overlay. |
| `js/data.js` | ~100 | **Every tuning number**: teams, races (builds), weapons, skills, presets, radio calls, movement, barrels, round rules, code alphabet, peer prefix, `sanitizeLoadout`. |
| `js/main.js` | ~700 | Boot, screens and menus, settings, lobby, loadout editor, ring contents (`buildRings`), camera, the main loop, the `ui` bridge the game calls into. Exposes `window.__sw` for tests. |
| `js/game.js` | ~1050 | `Game` class: players, match rules, shooting, skills, damage, networking messages, snapshots, FX playback. |
| `js/props.js` | ~200 | Explosive barrels: simulation, damage, explosions, Ragdoll throws, ray hits, snapshot sync. |
| `js/physics.js` | ~145 | Box collision (`moveBody`), Clip rules (`clippable`), `resolveStuck`, raycasts (`rayWorld`, `rayAABB`), line of sight (`hasLOS`), `groundAt`, `overlapsAny`. |
| `js/map.js` | ~240 | Map data as shared arrays: `BOXES`, `BOUNDS`, `PADS`, `SPAWNS`, `MAP`. Builders: `buildShrine`, `buildCave`, `setMap(id)`, `setMissionMap(def)`. |
| `js/campaign.js` | ~450 | Mission list (`MISSIONS`), Mission 1 data (`M1`), difficulties, enemy stats, the `Campaign` class (enemies, pickups, triggers, doors, secrets, checkpoints, medals), saved progress. |
| `js/render.js` | ~1930 | Everything drawn: textures, map meshes per theme, characters, drones, pickups, barrels, particles, explosions, the first-person gun, the glow pass. |
| `js/bots.js` | ~230 | Bot brain (`botThink`) and A* pathfinding on a 1 m grid (`initNav`, `findPath`). Campaign enemies reuse `findPath`. |
| `js/net.js` | ~120 | `Net` class around PeerJS: host, join, send, broadcast, close; `makeCode`, `cleanCode`. |
| `js/input.js` | ~220 | Touch and keyboard/mouse input: move/look zones, floating joystick, buttons, the two-finger ring gesture. |
| `js/ring.js` | ~120 | The radial ring menu (open, spin, choose). |
| `js/hud.js` | ~250 | HUD: health and bandwidth bars, ammo, skill buttons and cooldowns, markers, kill feed, radio log, toasts, banners, objective line, button layout (`ARC`). |
| `js/icons.js` | ~50 | Inline SVG icons keyed by id (`icon(name)`), `SKILL_ICON`. |
| `js/audio.js` | ~105 | The synth: `sfx(name, pos, vol)`, `SFX` table, listener position for stereo. |
| `sw.js` | ~20 | Offline cache: `VERSION` and `FILES`. |
| `art/` | | `keyart.jpg` (title screens), `tex/` (lab tiles), `city/` (street pack), `icons/` (pickup icons). |
| `icons/` | | App icons 180/192/512 px. |
| `tests/` | | Browser tests (see section 15). Not cached by `sw.js`. |
| `ART_DIRECTION.md` | | The visual rules from the key art. |

---

## 5. How a frame runs

`main.js` `loop(now)` every animation frame:

1. `dt` = time since last frame, capped at 0.1 s.
2. `consumeInput()` collects touches/keys into one input object (`mx`, `mz`, `lookDX`, `lookDY`, `fire`, `firePressed`, `jumpHeld`, `jumpPressed`, `reload`, `swap`, `scope`, `cast`).
3. Look input turns `me.yaw` / `me.pitch`.
4. `game.update(sdt, inp)` runs in sub-steps of at most 0.034 s, so a slow frame never slows the match:
   - local player: `stepActor` (timers, movement, `moveBody`, weapons, skills);
   - host only: bots (`botThink` → `stepActor`), match rules (`hostRules`) or the mission (`camp.update`), barrels (`stepProps`), timeouts, a snapshot every 1/15 s;
   - client only: own state to the host every 1/20 s; barrels smoothed (`smoothProps`);
   - everyone: `interpolate` remote players 100 ms in the past.
5. `updateCamera` (first person, downed view or spectator), with explosion shake and launch wobble.
6. `syncWorld`: character meshes, Root Key, uplink pads, beacons, fields, barrels.
7. `vmUpdate` (first-person gun), `updateHud`, audio listener.
8. `R.frame(dt, showVM)`: effects, animations, then draw: with Glow on, scene → sRGB target → bright pass → blur → composite; otherwise straight to the screen. The gun is drawn in a second pass over the world.

---

## 6. World conventions

- Units are **metres** and **seconds**. **y is up**; the floor is y = 0 (the cave floor is 0.5).
- **Yaw 0 faces −z.** Forward vector: `fwd(yaw, pitch) = (−sin yaw · cos pitch, sin pitch, −cos yaw · cos pitch)`. Right vector: `(cos yaw, 0, −sin yaw)`.
- **Boxes** are axis-aligned arrays `[x0, y0, z0, x1, y1, z1, material]` in `BOXES`. All collision is against these boxes.
- **Grid maps** (cave and missions) use **2 m cells**. Cell centre: `x = MAP.x0 + (i + 0.5) * 2`, `z = MAP.z0 + (j + 0.5) * 2` (column `i`, row `j`, row 0 at the north/−z edge).
- **Teams:** 0 = SYSOP, spawns west (−x); 1 = GLITCH, spawns east (+x). In the campaign the player is GLITCH (team 1) and enemies are team 0.
- Map arrays are **mutated in place** (`BOXES.length = 0` then push). Never reassign them: every module holds the same array.
- `MAP.version` increases on every map change; pathfinding rebuilds when it changes (`initNav(force)`).

---

## 7. Game state

### Player object (`game.addPlayer`)
| Field | Meaning |
|---|---|
| `id` | `'h'` host/solo player, `'p1'…` joined humans, `'b…'` bots, `'x…'` campaign enemies |
| `team`, `name`, `isBot`, `lo` | team 0/1, display name, bot flag, loadout `{race, primary, skills[]}` |
| `pos`, `vel`, `yaw`, `pitch`, `r`, `h`, `onGround` | simulation body (radius and height come from the race) |
| `rpos`, `ryaw`, `rpitch`, `rvel`, `buf` | drawn (interpolated) values and the snapshot buffer |
| `hp`, `maxHp`, `ess`, `essMax` | health and bandwidth (`ess` is bandwidth; the old name stayed in code) |
| `st` | **0** alive, **1** downed (bleeding out, can be Rolled back), **2** dead/spectating, **3** not spawned |
| `phaseT`, `levT`, `dashT`, `launchT` | Clip, Lowgrav, Overclock dash and "launched" timers |
| `slot`, `ammo`, `fireCd`, `reloadT`, `scoped`, `swapT` | weapon state (`slot` `'p'` primary or `'s'` Backup pistol) |
| `cds` | skill cooldowns by skill id |
| `carry` | holding the Root Key |
| `flags` | bit field sent over the network (below) |

### Flag bits (`computeFlags`)
| Bit | Meaning |
|---|---|
| 1 | Clip (phased: walks through thin walls, bullets pass through, can't shoot) |
| 2 | Lowgrav |
| 4 | carrying the Root Key |
| 8 | scoped |
| 16 | Overclock dash |
| 64 | reloading |
| 128 | launched: tumbling through the air after a barrel blast or Ragdoll |

### Match phases (`game.ph`)
`lobby` → `prep` (6 s, loadouts can change, a barrier holds each team at its base) → `live` (150 s) → `end` (5 s) → next round, or `over` when a team reaches 3 wins. The campaign is always `live`.

### Modes (`game.mode`)
`solo` (practice), `host`, `client`, `campaign`. `game.isHost` is true for everything except `client`.

---

## 8. Networking

**Authority.** The host runs the rules, bots, barrels and damage. Each client owns only its own movement and sends it to the host; the host trusts it. A shooter decides what its bullets hit and sends a **claim**; the host checks the target is alive, applies damage and tells everyone. Anything that changes the world goes through the host; anything only visual travels as an **fx event**.

**Rates:** host snapshot 15/s, client state 20/s, remote players drawn 100 ms behind. **Timeouts:** a client gives up after 10 s without host messages in a match (25 s in the lobby); the host drops a silent client after 15 s (30 s in the lobby). Leaving sends `bye`.

**Codes:** 4 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`; host peer id = `physicsbreak-v1-<CODE>`. Invite text links to `?j=<CODE>`. A match holds up to 10 players, at most 8 of them human.

### Client → host
| `t` | Payload | Host does |
|---|---|---|
| `hello` | `name`, `lo`, `v` (version) | adds the player, replies `welcome` + `roster` |
| `st` | `s` spawn seq, `p` [x,y,z], `v` velocity, `y` yaw, `pi` pitch, `f` flags, `w` slot, `e` bandwidth | stores position (ignored if `s` is stale) |
| `fire` | `w` weapon, `o` origin, `e` ends | relays a `shot` fx to everyone else |
| `hit` | `tg` target id, `d` damage, `hs` headshot, `w` weapon | `applyDamage` (damage capped at 200) |
| `hitp` | `id` barrel id, `d` damage, `dir` [x,z] | `damageProp` (capped at 120) |
| `cast` | `s` skill, `p` position, plus `q` / `d` / `tg` per skill | `hostCast` |
| `lo` | `lo` loadout | `changeLoadout` (now in prep/lobby, else next spawn) |
| `team` | — | switch team (lobby only) |
| `radio` | `m` call id, `at` optional position | relays a `radio` fx |
| `ping` / `bye` | `c` client clock / — | `pong` / removes the player |

### Host → client
| `t` | Meaning |
|---|---|
| `welcome` | your player id |
| `full` | match is full |
| `roster` | players, teams, loadouts, stats, settings, phase |
| `snap` | the snapshot (below) |
| `fx` | an fx event to play |
| `spawn` | you (re)spawned: seq, position, yaw, loadout |
| `imp` | impulse: `v` velocity, `cl` cancel Lowgrav, `l` launched |
| `hurt` | you took damage: `f` from [x,z], `d` amount |
| `hm` | your hit landed: `k` kill, `hs` headshot |
| `revived`, `deny`, `pong`, `bye` | rolled back / action refused / ping reply / host left |

### Snapshot `snap`
`ph` phase, `tl` phase time left, `sc` score, `rn` round, `a` Root Key `[state(0 home,1 carried,2 dropped), x, y, z, carrier, timer, upload progress]`, `ps` players `[[id, x, y, z, yaw, pitch, hp, st, flags, slot, maxHp], …]`, `tt` Checkpoint beacons `[[id, x, y, z, team, time]]`, `fl` Hotfix fields (same shape), `pr` barrels `[[id, x, y, z, st, tiltX, tiltZ, yaw]]`. Numbers are rounded to 2 decimals (`r2`).

### fx event kinds (`playFx`)
`shot` (tracers and sparks; each end is `[x, y, z, hit]` with hit 0 world, 1 player, 2 barrel), `cast`, `res` (Rollback), `down`, `dead`, `pickup`, `drop`, `return`, `extract`, `extracting`, `radio`, `rphase` (phase banners), `boom` (barrel explosion).

### Adding a message
1. Client sends with `game.send({ t: 'name', … })`.
2. Add a `case 'name':` in `hostMsg` that validates every field (clamp numbers, check ids exist).
3. If others must see it, the host calls `this.fx({ k: 'kind', … })` and you add the `case` in `playFx`.
4. Keep payloads short: arrays and 2-decimal numbers.

---

## 9. Physics

- `moveBody(body, dt, phased)` moves any object with `pos`, `vel`, `r`, `h`: axis by axis, split into small steps so fast things don't tunnel, steps up ledges up to 0.56 m, lands on box tops, stays inside `BOUNDS`.
- **Clip rule** (`clippable`): a phased body passes through boxes that are **thin** (thinnest side ≤ 0.9 m) or whose material is in `CLIP_MATS` (crate, container, boulder, crystalrock, pillar, rail, thinrock, glitchwall, console, labcrate, rune, base, tube). Thick walls, rock, doors and floors always stop it.
- A body that starts a move already inside a box is never pushed deeper: it is marked `stuck` and `resolveStuck` finds the nearest free spot. Call `resolveStuck(body)` after placing anything by hand (spawns, Warp, mission start).
- `rayWorld(o, d, maxT)` returns the distance to the nearest box or the floor. `hasLOS(a, b)` = nothing solid between two points.
- Bots and enemies use the 1 m nav grid in `bots.js`; after changing `BOXES` at runtime (a door opening) call `initNav(true)`.

---

## 10. Rendering (`js/render.js`)

- **One group per map.** `buildWorld()` throws away the old `WG` group (disposing geometry and materials) and builds: `buildBoxes()` (box meshes merged per texture), then the theme's decor (`buildShrineDecor`, `buildCaveDecor`, `buildLabDecor` or `buildStreetDecor`; the SYSOP spire comes from `buildSpire(x, z, night)`), pads and lanterns, then fog, sky colour and lights from `THEMES`.
- **Anything added straight to `scene`** (characters, barrels, particles) is not in `WG`: it must be removed by its owner (`removeCharacter`, `syncProps([], 0)`, particles time out).
- **Textures:** two sources.
  - Drawn in code: `TEX.*` in `makeTextures()` (glow, ring, blob, pixel, barrel, star, reticle, scorch, …).
  - Art files: `artTex(name, dir, ext)` loads and caches `art/<dir>/<name>.<ext>` (`tileTex(name)` picks `city` for `s_*`/`f_*`, else `tex`; `cityProp(name)` loads a cut-out PNG). `loadArt()` gives a fresh copy when one needs its own `repeat` or animation.
- **Materials:** Lambert for most things, Phong for the gun and barrels, Standard (with a captured environment map) for the wet plaza floor and lab floor. Plaza surfaces use `CITY_MATS` (texture, tint, metres per tile).
- **Clip walls** (`glitchBox` + `glitchWallMat`): the normal wall texture with blocks of glitch static breaking through, driven by one time uniform.
- **Lights:** a fixed set created at start plus **one shared flash light** (`fxLight`) for explosions and muzzle flashes. **Never add or remove lights during play**: every material would recompile and the game would stutter. Use `flashLight`/`muzzleLight`.
- **Glow (bloom):** `setGlow(on)`; active when the Glow setting is on and graphics are not Battery saver. Custom `ShaderMaterial`s must write linear colour and end with `#include <colorspace_fragment>` (see the sky) so they look the same with Glow on or off.
- **Characters** (`makeCharacter`/`updateCharacter`): boxy armoured soldiers, team-coloured plates and visor. Mid-Clip they swap to the cyan pixel hologram with colour streaks; inside a wall the hologram shows through that wall. Flag 128 makes them tumble.
- **First-person gun:** `buildViewmodels()` builds one model per weapon id; position and angle come from `VM_POS` / `VM_ROT`; `vmFire()` kicks it and shows the star-shaped muzzle flash.
- **Particles:** `spawnParticle(x, y, z, {color, vx, vy, vz, size, life, grow, g (gravity), blend:'normal', tex:'square', spin, drag, opacity})`, `burst(...)`, `tracer(...)`, `shockRing(...)`, `pillar(...)`, `explosion(x, y, z)`. Capped at 320 particles.

---

## 11. Input, HUD and menus

- **Zones:** left `zones.move` of the screen (default 38 %, a setting) is the floating joystick; a 10 % dead strip; the rest is look. The fire button also aims while held.
- **Ring gesture:** two fingers down within 150 ms (the first still within 18 px of where it landed), both drag the same way 40 px within 500 ms. Direction picks the ring: up Radio, down Skills, left Weapons, right Loadout. Times use the touch event's own timestamp (`evNow`), so a slow frame doesn't break it.
- **Rings** are built in `main.js` `buildRings()`: `{ id, title, items: [{ label, icon, sub, active, disabled, act }] }`. The campaign shows only Weapons and Skills.
- **Buttons** are placed on an arc by `layoutButtons(scale, safeArea)` using the `ARC` table in `hud.js` (`[id, right offset, bottom offset, size]`).
- **The `ui` bridge** (`main.js`) is how the game talks to the page: `toast`, `feed`, `hitmarker`, `hurt`, `radio`, `fired`, `shake`, `downed`, `banner`, `objective`, `phase`, `missionComplete`, `fatal`, `applyMap`…

---

## 12. Campaign

### Mission object (see `M1` in `campaign.js`)
| Field | Meaning |
|---|---|
| `id`, `ep`, `num`, `name`, `par` | `'m2'`, episode 1–3, number, title, par time in seconds |
| `brief`, `goals`, `tools` | briefing text, 2–4 goal lines, "new tools" line |
| `loadout` | `{race, primary (null = Backup pistol only), skills}` |
| `grid` | rows of characters, all the same length (legend below) |
| `startYaw` | facing at the start (`Math.PI` = facing south/+z) |
| `facing` | optional `{'i,j': yaw}` for enemies that start facing a direction |
| `lights` | `[[i, j, colour], …]` ceiling lights (keep it under ~8) |
| `floorLogos`, `envAt` | cells for big SYSOP floor logos; the cell the floor reflections are captured from |
| `intro` | `[[seconds, radio line], …]` |
| `objective0` | first objective line |
| `triggers` | `{T: {say: [...], obj, mark, alertRows: [j0, j1]}}` fired once when the player enters a cell with that letter |
| `onKey`, `onDoor` | lines, objective and marker after taking the key / opening the door |
| `secrets` | one line per secret, in order found |
| `outro` | last radio line |
| `ceil` | ceiling height (default 4.5 m lab, 8 m street: an invisible lid so Lowgrav can't leave the level) |
| `theme` | `'street'` for open-sky night streets (12 m building fronts, no ceiling mesh); default lab |
| `raised` | `{'i,j': height}` lifts a cell that also holds a letter (an exit or secret on a roof) |
| `patrols` | `{'i,j': [[i, j], …]}` route cells for the enemy that starts at `i,j` while it hasn't seen you |
| `weapon`, `onWeapon` | primary handed over by the `w` pickup; lines, objective and marker after taking it |
| `droneAlt` | drone hover height (default 2.5 m) |
| `leaveStart` | `{row, obj}`: objective shown once the player first reaches that row |

### Grid legend (2 m per character)
| Char | Meaning |
|---|---|
| `#` | wall |
| `.` | floor |
| `\|` `-` | thin glitch wall along z / along x (Clip through it) |
| `c` | console (cover) |
| `r` | crate (cover) |
| `o` | glowing stasis tube (solid, Clip-able) |
| `R` | red security door (opens with the red token) |
| `x` | explosive barrel (physics prop) |
| `1` `2` `3` `4` | raised block / rooftop 1.2, 2.4, 3.6, 4.8 m (a jump climbs 1.2 m; Lowgrav goes higher) |
| `m` | market stall (cover, Clip-able) |
| `w` | weapon pickup |
| `S` | player start · `E` exit lift · `C` checkpoint ring |
| `k` | red access token · `h` health · `a` ammo · `b` bandwidth · `$` secret |
| `d` | drone · `e` enforcer |
| `T` `U` `V` (any other letter) | radio/objective triggers set in `triggers` |

### Rules the code applies
- Medal: **Platinum** = at or under par, every secret, no rollbacks; **Gold** = under par; **Silver** = under 1.5 × par; **Bronze** otherwise. Best results save in `localStorage` `pb_campaign`.
- Going down rolls you back to the last checkpoint (`S` or the last `C` walked over); idle enemies forget you.
- Difficulties (`DIFFS`): Casual, Standard, Hardcore scale enemy damage, accuracy, reaction time and health.
- Enemies (`ENEMY`): **drone** 36 hp, hovers, 5 damage; **enforcer** 90 hp, 3-round bursts, 6 damage. Both see 26–30 m, hear gunfire within 20 m and barrel blasts within 26 m, and can't see a Clipped player farther than 3 m.

---

## 13. Explosive barrels (`js/props.js`, tuning in `data.js` `BARREL`)

- 30 hp. Bullets dent and nudge them; at 0 hp the fuse burns for 0.32 s, then the barrel explodes.
- Blast radius 6 m: up to 120 damage (falls to 30 % at the edge), launches everyone in range (flag 128), sets off nearby barrels. Walls block it. Clip makes you immune. Your own barrel can hurt you; teammates take no damage but still fly.
- Walking into a barrel shoves it. **Ragdoll** throws barrels in its cone at 16 m/s; a thrown barrel explodes when it hits a wall, the floor or an enemy.
- PvP barrels come back 30 s after exploding (not while someone stands on the spot). Campaign barrels stay gone.
- Placement: `MAP.barrels = [[x, z], …]` in a map builder, or `x` in a mission grid.

---

## 14. Recipes

Each recipe lists every file to touch. Finish every recipe with **section 16 (Releasing)**.

### Add a weapon
1. `js/data.js` → `WEAPONS`: add `id: { name, short, dmg, pellets, rate, mag, reserve, reload, spread, moveSpread, falloff: [fullDamageUpTo_m, minDamageFrom_m, minMultiplier], auto, recoil, sound }`. Optional `scope` (zoomed FOV) and `scopedSpread`; melee weapons use `melee: true, range`.
2. If it can be a primary, add the id to `PRIMARY_IDS`.
3. `js/audio.js` → `SFX`: add a function named like `sound`.
4. `js/icons.js` → `ICONS`: an SVG icon with the same id.
5. `js/render.js` → `buildViewmodels()`: add a branch in `make(id)` and the id to the list below it; set `muzzle` to the barrel tip's z.
6. Optional: give a preset in `PRESETS` the new weapon.
7. Test: shoot it in Practice; check damage at close and long range and the ring/loadout icon.

### Add a skill
1. `js/data.js` → `SKILLS`: `id: { short (≤ 8 letters, shown on the button), name, kind: 'magic' (costs bandwidth: cost, cd) or 'tech' (hardware: essCost, takes from max bandwidth), dur, desc }`; add the id to `SKILL_IDS`. `passive: true` = always on, no button.
2. `js/game.js`:
   - `canCast` for any extra rule;
   - `tryCast` → the local effect (what the caster's own body does now) and anything the host needs in `msg`;
   - `hostCast` → the authoritative effect (damage, impulses, beacons) and `this.fx({ k: 'cast', … })`;
   - `playFx` `case 'cast'` → visuals and `sfx(skillId)`.
3. `js/audio.js` → a sound named after the skill id. `js/icons.js` → an icon and an entry in `SKILL_ICON`.
4. Teach it: a line in `howHtml()` (`main.js`), and a mission that hands it out.
5. Test: cast it alone (Practice) and as a client in a P2P match (`tests/p2p_two_players.py` shows how).

### Add a radio call
`js/data.js` → `RADIO`: `{ id, text }`; `js/icons.js` → an icon with that id. Nothing else.

### Add a campaign mission
1. In `js/campaign.js`, copy `M1` to a new `const M2 = { … }` with a new `id` (`'m2'`), `num`, `name`, `par`, texts and `loadout`.
2. Draw the `grid`: every row the same length, a closed border of `#`, exactly one `S` and one `E`. Leave 2 cells of floor around cover so enemies can path. Put a `C` checkpoint every 60–90 seconds of play. Hide each `$` behind a `|` or `-` glitch wall.
3. Write `triggers` for the letters you placed, `onKey` / `onDoor` if there is a red door, one `secrets` line per `$`, `intro` and `outro`.
4. In `MISSIONS`, replace `COMING(2, …)` with `M2`.
5. Check it: start it from the mission board, walk it start to finish, find every secret, and make sure every enemy can reach you (no enemy stuck in a 1-cell pocket). `tests/mission1_full_run.py` shows how to drive a mission by teleporting to cells.
6. Ideas for missions 3–11 are in the design doc ("Campaign" table). Pick the look with `theme`: lab (default) or `'street'` (see `M2`). Before drawing, check the route with a quick reachability script (walk and jump 1.25 m up, Lowgrav any height, Clip through `|` `-`), as was done for Mission 2.

### Add an enemy type
1. `js/campaign.js` → `ENEMY`: `{ hp, r, h, speed, sight, dmg, rate, acc }`.
2. Pick a grid letter and add it next to `d`/`e` in the `Campaign` constructor (`spawnEnemy(type, cell)`), plus a line in the grid legend (here and in `README.md`).
3. Behaviour in `stepEnemy` (copy the drone or enforcer branch), shooting in `enemyShot`.
4. A mesh: `R.makeDrone()` or `R.makeCharacter(...)`, or a new `makeX`/`updateX` pair in `render.js`; remove it in `Campaign.destroy()`.

### Add a PvP map
1. `js/map.js`: write `buildX()` that pushes boxes with `box(...)`, then sets `PADS` (two uplinks), `ARTIFACT_HOME`, `BOUNDS`, `SPAWNS` (8 per team, inside each base), `PREP_LINE`, `LANTERNS`, `MAP.barrels`, and the grid fields if it is a grid map. Keep it mirror-symmetric so neither team has an edge.
2. Add it to `MAP_LIST` and to `setMap`.
3. `js/render.js`: a `THEMES` entry and a decor function called from `buildWorld()`.
4. Play it with bots (lobby map picker) and run `tests/pvp_smoke.py`.

### Add a prop kind (beyond barrels)
Stats next to `BARREL` in `data.js`; placement list in the map; branch on `b.kind` in `props.js` (`stepProps`, `explode`); a mesh in `render.js` (copy `makeBarrelMesh` and `syncProps`); snapshot fields only if clients need more than position, tilt and state.

### Add a sound
`js/audio.js` → `SFX.name(d, t)` built from `noise(...)` and `tone(...)`. Every `sfx('name')` call must match a key exactly; a wrong name is silent, not an error.

### Add or replace art
- Replace a tile: overwrite the file in `art/tex/` or `art/city/` with the same name and size (256 × 256 JPG for tiles). No code change.
- New file: put it in `art/…`, use it through `artTex`/`tileTex`/`cityProp`, and add its path to `FILES` in `sw.js`.
- Cut-out props: PNG with a transparent background, about 160 px tall.
- Follow `ART_DIRECTION.md`.

### Add a setting
`index.html` (`sSettings`) → an input with an id; `main.js` → a default in `S`, read it in `setSync`, add the id to the `addEventListener` list, show it in `openSettings`, apply it in `boot`. Settings save under `pb_settings`.

---

## 15. Testing

**Automated** (`tests/`, needs a computer with Python, Playwright and Node; details in `tests/README.md`):
```
sh tests/run_all.sh
```
Seven tests print `PASS`/`FAIL`: Mission 1 end to end, Mission 1 enemies, a Mission 1 barrel kill, Mission 2 end to end, skills and the ring gesture, two players over P2P (hits, barrels, Clip, host leaving), and a plaza match with bots. `tests/screenshots_plaza.py` saves screenshots to compare with the key art.

**On the phone** after every push (open the game twice so the new version loads):
1. The title screen shows the new version number.
2. Practice on both maps: move, look, shoot, Clip through a lane wall, blow up a barrel.
3. Campaign → Mission 1 to the first enforcer, and Mission 2 over the barricade with Lowgrav.
4. Host a match, join from a second phone with the code, shoot each other once.
5. Settings → Glow effects off and on; Battery saver graphics.

---

## 16. Releasing

1. Raise `VERSION` in `js/data.js` and `sw.js` (same number).
2. Add any new runtime files to `FILES` in `sw.js`.
3. Update this guide, `README.md` and, if the look changed, `ART_DIRECTION.md`.
4. Run the tests.
5. Zip the folder as `physics-break.zip` (top folder `physics-break`), leaving out `tests/node_modules`, `tests/out` and `__pycache__`.
6. The owner pushes it with GitMobile; GitHub Pages serves it at `https://<user>.github.io/physics-break/`.
7. Later, for the App Store and Google Play, the game moves into the owner's store pipeline (a private source repo made from his app-starter template, game files in `web/`, publishing to the JustForFun-Games organisation). Its app ID uses `com.jacobcooper.<name>` and must never change once a store has it.

---

## 17. Pitfalls that already bit this project

- **Silent sounds:** `sfx('totem')` played nothing for weeks because the synth only knows `checkpoint`. Search for every `sfx('…')` name when renaming.
- **Shader recompiles:** adding a light mid-game stalls every material. Reuse `fxLight`.
- **Colour mismatch with Glow:** a `ShaderMaterial` that writes display colours directly looks washed out through the glow pass. Write linear colour + `#include <colorspace_fragment>`.
- **Stuck spawns:** anything placed inside a box sticks. Call `resolveStuck`.
- **Thick cave rock vs Clip:** only thin rock (`|`, `-`) is Clip-able; don't mark big rock as `thinrock`.
- **Hidden world props:** a test or camera placed behind a lane wall sees nothing. Check sightlines before blaming the renderer.
- **Gesture timing:** compare event timestamps, not `performance.now()` at handling time.
- **Clients and barrels:** clients never simulate barrels; they send `hitp` claims. Don't call `damageProp` on a client.
- **Old IDs in tests:** tests must use current skill ids (`clip`, `lowgrav`, `warp`, …), not names from earlier builds.
- **Memory leaks:** dispose geometry and materials you create per event (tracers, scorch marks, barrels on round reset).
- **The street pack is painted for night:** plaza surfaces are lifted 1.45× in `buildBoxes` so they read as daylight.

---

## 18. What to build next (in order)

1. ~~Mission 2 *Low Street*~~ — done in 0.8.0 (`tests/mission2_full_run.py`).
2. **Mission 3 *Server Shrine*** on the plaza map: steal a Root Key against SYSOP troopers; new tool Overclock.
3. **Mission 4 *Firmware*** boss: the Auditor, a walker that drops Hotfix fields that switch your exploits off.
4. **Co-op campaign** over the same P2P code (the host runs `Campaign`; enemies join the snapshot).
5. **Store release** through the app-starter pipeline once Episode 1 (missions 1–4) is done.
