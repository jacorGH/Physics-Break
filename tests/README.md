# Automated tests

These drive the real game in headless Chromium (software WebGL, no GPU needed). Every test prints a final line that starts with `PASS` or `FAIL`.

| Script | What it proves |
|---|---|
| `mission1_full_run.py` | Mission 1 can be finished: Clip out of the cell, red token, 3 secrets, red door, freight lift, medal. |
| `mission1_enemies.py` | All 9 Mission 1 enemies can be shot down with the Backup pistol. |
| `mission1_barrel.py` | Shooting a red barrel next to an enforcer kills it, credits the player and launches the body. |
| `mission2_full_run.py` | Mission 2: Lowgrav carries you over the barricade (real touch input), the SMG pickup works, drones patrol, all 11 enemies go down, 3 secrets (one on the roof), the rooftop exit, a medal. |
| `skills_and_ring.py` | A wall blocks you, Clip passes through it, Warp and Lowgrav work, the two-finger ring swipe opens, a wrong swipe does not. |
| `p2p_two_players.py` | Two browsers over P2P: guest hits count on the host, a barrel the guest shoots explodes for both, the Clip flag syncs, the guest notices when the host leaves. |
| `pvp_smoke.py 844 390` | A Root Run round on the plaza with bots starts and plays. |
| `screenshots_plaza.py` | No verdict: saves screenshots to `tests/out/` to compare with the key art. |

## Run them (computer with Python and Node)
1. `pip install playwright` then `playwright install chromium`
2. `cd tests && npm install && cd ..` (installs the local PeerJS server)
3. `sh tests/run_all.sh` from the repository root (starts a web server on port 8131 and the PeerJS server on 9000, runs everything, stops both).

To run one test by hand: start `python3 -m http.server 8131` in the repository root (and `node tests/peer-server.js` for the P2P test), then `python3 tests/<name>.py`.

## Notes
- Software WebGL runs at roughly 15–25 fps. `skills_and_ring.py` switches to Battery saver graphics first, because each injected touch waits for a rendered frame and slow frames push the two fingers outside the 150 ms "land together" window.
- Tests reach into the game through `window.__sw` (game, view, settings, profile and the renderer `R`), which `js/main.js` exposes for exactly this.
- The `tests/` folder is not in the offline cache (`sw.js`), so players never download it.
