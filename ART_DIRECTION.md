# Physics Break — art direction

The key art (`art/keyart.jpg`, also the app icon) is the reference for every visual. When in doubt, match it.

## The one-line rule
**A bright, solid, industrial world where the rules visibly break:** concrete and steel under a clear sky, with cyan pixel static where reality glitches, and loose objects floating in the air.

## Palette
| Role | Color | Where it shows |
|---|---|---|
| SYSOP (corp) | Hazard yellow `#ffc23a` + black stripes, red visors `#ff3a3a` | Team color, hazard trim, drones, enemy visors |
| GLITCH (crews) | Graffiti magenta `#ff3d9a` on black cloth | Team color, banners, tags |
| Glitch / exploit effect | Cyan `#3ad8ff` with magenta fringes | Clip hologram, glitch walls, Root Key, weapon glow, holo sights |
| Concrete / steel | Warm greys `#8e9298`–`#b4b2ae` | Walls, plaza, towers |
| Sky | Blue `#2a6ed8` → pale horizon `#dcecff` | Daytime maps |
| Accents | Crate orange `#d27a2c`, barrel red `#c8402a` | Props, floating debris |

## Motifs
- **Floating debris:** concrete cubes, rocks, crates and red barrels hang and turn slowly in the air. This is the game's visual signature; put some in every map.
- **Glitch = cyan pixel static.** Anything you can Clip through flickers with cyan pixel blocks and the odd magenta streak. Players mid-Clip become the same cyan pixel hologram.
- **SYSOP cube logo:** an isometric cube outline over "SYSOP", stenciled on concrete.
- **GLITCH tag:** a cracked cube with a lightning-style slash and drippy magenta lettering, sprayed on black banners.
- **The SYSOP spire:** a white tower with slowly turning rings, visible on the skyline. It's the Episode 3 destination.
- **Cube = Root Key:** the objective is a glowing cyan cube inside a wireframe cube.

## Characters
- Armored soldiers: gunmetal armor, team-colored plates and knee bands, full helmets with a glowing visor strip.
- SYSOP troopers have red visors. GLITCH players have cyan visors.
- Body types differ by silhouette (Stock, Stretch, Squash, Upscale), never by fantasy features.

## Weapons
- Chunky gunmetal bodies with cyan glow strips and a glowing side slot, and a hexagonal holographic sight with a cyan reticle.
- Muzzle flashes are bright orange-white stars, and they light the walls around the shooter.

## Explosions and physics toys
- Red barrels with a yellow hazard label. Blasts are a white flash, an orange fireball, dark smoke, sparks, flying debris and a scorch mark.
- People caught in a blast tumble head over heels through the air, like the leaping soldier in the key art.

## Surfaces and light
- Floors read as slightly wet (a soft highlight), with yellow hazard lines near doors and gates.
- Daytime maps use a strong warm sun and blue sky light. Interiors (labs) use cool panel lights. Caves use colored crystal light.
- Keep the shapes low-poly and readable. Textures come from code (`makeTextures` in `js/render.js`) and from the art sheets in `art/` (`tex/` lab tiles, `city/` street pack, `icons/` pickups). Everything ships in the repo, nothing is downloaded.
- Bright things glow softly (the Glow setting): neon, cyan strips, flashes, fire.

## Avoid
- Purple-only neon night scenes as the default look. Night maps are fine, but they should still use the palette above.
- Real-world brand marks, other games' logos, and real political symbols. Our tags and logos are our own shapes.
