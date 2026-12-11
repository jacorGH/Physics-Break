# Physics Break

**Reality has bugs. Use them.**

A phone-first first-person shooter. Since the Crash, the physical world behaves like buggy software, and some people can exploit it: they clip through thin walls, switch off gravity, warp across rooms and roll fallen friends back. The corp SYSOP patches those bugs; the GLITCH crews want them free.

Two ways to play:
- **Campaign:** short missions with secrets, par times and medals. Missions 1, *Hard Reset* (the Sysop lab), and 2, *Low Street* (a night market and rooftops), are playable; the other nine are on the mission board as "coming in a later update". After a mission, **Next mission** goes straight to the next briefing.
- **Root Run:** team play with friends over P2P (4-character codes), bots filling empty spots. Two maps: Shrine District and Hollow Deep.

## Art direction
The key art (`art/keyart.jpg`, also the app icon) sets the look: a bright, solid, industrial world where the rules visibly break. See `ART_DIRECTION.md` for the palette, motifs and rules.

Mission levels are textured from your art sheets: wall, ceiling, floor, door, crate and glitch tiles live in `art/tex/` (256 px JPGs cut from the texture atlas, plus the SYSOP logo, the GLITCH graffiti and the city window from the prop sheets). Pickup icons live in `art/icons/`. To restyle a tile, replace the file with one of the same name.

The plaza map uses the street texture pack in `art/city/`: `s_*` surface tiles (walls, floor, markings), `f_*` building fronts, `p_*` street props (shown as cut-outs that turn to face you, no collision), `n_*` neon signs and `g*` glitch tiles.

Walls you can Clip through use the normal wall texture with glitch static breaking through in blocks and tears, so they blend in but still read as Clip-able.

## Physics toys (v0.7)
- **Red barrels** sit on every map. Shoot one: it lights, bursts a moment later, hurts and launches everyone nearby (you too), and sets off barrels close to it. Clip makes you immune.
- **Ragdoll** throws barrels in front of you; a thrown barrel bursts when it hits a wall, the floor or an enemy.
- **Launched** people tumble head over heels and the camera wobbles until they land.
- **Glow effects** (Settings) add the soft light bloom from the key art. Turn them off, or pick Battery saver graphics, if a phone runs hot.

## For developers (and AI helpers)
`AGENTS.md` is the full build guide: how the code is laid out, the rules that keep the game working offline and in sync over P2P, and step-by-step recipes for adding weapons, skills, maps, missions and props.

## Put it on GitHub Pages
1. Create a repository named `physics-break` and push this whole folder to it, keeping the folders as they are.
2. In the repository, open **Settings → Pages**, set **Source** to **Deploy from a branch**, choose **main** and **/ (root)**, and save.
3. Open `https://<your-username>.github.io/physics-break/` on your iPhone.
4. For full-screen play, tap **Share → Add to Home Screen** and launch it from the icon.

Every time you push an update, raise `VERSION` in `sw.js` (for example `physicsbreak-v0.7.1`), so installed copies refresh.

Saved settings, loadouts and campaign medals start fresh under the new name; that's expected.

## Campaign
- **Mission board:** Campaign → pick a mission → read the briefing → Start. Choose Casual, Standard or Hardcore on the board.
- **During a mission:** the objective sits top left, with a gold marker pointing to where you need to go. Your handler, PATCH-ME-NOT, talks over the radio.
- **Checkpoints:** walking over a cyan ring saves a checkpoint. If you go down, you roll back to it.
- **Secrets:** each mission hides some behind walls that flicker faintly. Clip through them.
- **Tally:** time against par, takedowns, secrets and rollbacks, then a medal (Bronze, Silver, Gold, or Platinum for par time, every secret and no rollbacks). Best times are saved on the phone.

Missions are drawn as text grids in `js/campaign.js` (2 m per character), so a level can be edited in Textastic:

| Char | Meaning |
|---|---|
| `#` | wall |
| `.` | floor |
| `\|` `-` | thin glitch wall (Clip through it) |
| `c` | console (cover) |
| `r` | crate (cover) |
| `R` | red security door |
| `o` | glowing stasis tube (solid, Clip-able) |
| `x` | explosive red barrel (a physics prop: shoot it, shove it, Ragdoll it) |
| `1` `2` `3` `4` | raised block or rooftop, 1.2 / 2.4 / 3.6 / 4.8 m high (street missions) |
| `m` | market stall (cover, Clip-able) |
| `w` | weapon pickup (the mission's `weapon`) |
| `S` | player start |
| `E` | exit lift |
| `C` | checkpoint |
| `k` | red access token |
| `d` | drone |
| `e` | enforcer |
| `h` | health |
| `a` | ammo |
| `b` | bandwidth |
| `$` | secret |
| `T` `U` `V` | radio and objective triggers, set in the mission's `triggers` |

## Controls (phone sideways)
| Action | Touch |
|---|---|
| Move | Left thumb in the move zone (left side, adjustable in Settings) |
| Look | Right thumb in the look zone; the fire button also aims while held. A thin dead strip between the zones ignores touches. |
| Fire / Jump / Reload | Right-side buttons, arranged around the fire button |
| Skills | The skill buttons (your active skills, in loadout order) |
| Swap weapon | Tap the weapon panel, top right |
| Ring menu | Two fingers down together, swipe the same way: ▲ Radio, ▼ Skills, ◀ Weapons, ▶ Loadout (the campaign shows Weapons and Skills only) |

## Loadouts
- **Builds:** Stock (4 skill slots), Stretch (fastest, quick regen), Squash (resists exploits, fast bandwidth), Upscale (150 health, thick skin).
- **Weapons:** Chatterbox SMG, Linebreaker rifle, Scatter shotgun, Longshot sniper, Edgecase blade, plus the Backup pistol.
- **Exploits** spend bandwidth: Clip, Lowgrav, Warp, Rollback, Ragdoll, Checkpoint.
- **Hardware** takes permanent overhead from max bandwidth: Overclock, Lock-On, Debug View, Hotfix.
- **What Clip can pass:** thin walls and objects. Thick walls and security doors stop you.

## Playing with friends
Host match → Text invite. Friends tap the link or type the code under Join with code. Everyone needs an internet connection to connect; after that, game traffic goes phone to phone. The host runs the match, so if the host leaves, the match ends.

## Files
| File | What it does |
|---|---|
| `js/data.js` | All tuning numbers: builds, weapons, skills, movement, round rules |
| `js/campaign.js` | Missions, enemies, pickups, doors, triggers, checkpoints, tally |
| `js/map.js` | PvP maps and the mission grid builder |
| `js/game.js` | Match simulation, damage, skills, network messages |
| `js/net.js` | PeerJS host/join, 4-character codes |
| `js/bots.js` | Bot AI and pathfinding (also used by campaign enemies) |
| `js/render.js` | Three.js scenes, characters, drones, effects |
| `js/input.js` · `js/ring.js` · `js/hud.js` · `js/main.js` | Controls, ring menu, HUD, menus and the main loop |
| `vendor/` | Three.js r170 and PeerJS 1.5.4, bundled locally (no CDN) |

## License
© 2026 Jacob Cooper. All rights reserved. See `LICENSE`. Third-party notices are in `vendor/LICENSES.txt`.
