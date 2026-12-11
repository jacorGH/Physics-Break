// Maps. Each builds into the shared arrays below (mutated in place so every module sees the switch).
// Boxes: [x0,y0,z0,x1,y1,z1,material]
export const BOXES = [];
export const BOUNDS = { x0: -34, x1: 34, z0: -22, z1: 22, ceil: 14 };
export const PADS = [];
export const ARTIFACT_HOME = { x: 0, y: 1, z: 0 };
export const SPAWNS = [[], []];
export const SPAWN_YAW = [-Math.PI / 2, Math.PI / 2];
export const PREP_LINE = [-22.6, 22.6];
export const LANTERNS = [];
export const MAP = { id: 'shrine', name: '', grid: null, theme: 'shrine', cells: [], doors: [] };
export const MAP_LIST = [
  { id: 'shrine', name: 'Shrine District', desc: 'Neon temple courtyard under an open sky' },
  { id: 'cave', name: 'Hollow Deep', desc: 'Crystal caves, low tunnels and an underground river' },
];

let B = BOXES;
function box(x0, y0, z0, x1, y1, z1, m = 'stone') {
  B.push([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), m]);
}
function mirrorX(fn) { fn(1); fn(-1); }
function mirrorZ(fn) { fn(1); fn(-1); }
function setArr(a, v) { a.length = 0; a.push(...v); }

// ---------------- Shrine District ----------------
function buildShrine() {
  // Outer walls
  box(-35, 0, -23, 35, 9, -22, 'wall');
  box(-35, 0, 22, 35, 9, 23, 'wall');
  box(-35, 0, -23, -34, 9, 23, 'wall');
  box(34, 0, -23, 35, 9, 23, 'wall');

  // Central shrine: dais, pillars and roof
  box(-3.6, 0, -3.6, 3.6, 0.5, 3.6, 'stone');
  box(-2.1, 0.5, -2.1, 2.1, 1.0, 2.1, 'stone');
  mirrorX(sx => mirrorZ(sz => box(sx * 4.4 - 0.5, 0, sz * 4.4 - 0.5, sx * 4.4 + 0.5, 5.2, sz * 4.4 + 0.5, 'pillar')));
  box(-5.4, 5.2, -5.4, 5.4, 5.7, 5.4, 'roof');

  // Lane walls (thin — made for Phase)
  mirrorX(sx => mirrorZ(sz => box(sx * 7, 0, sz * 7 - 0.2, sx * 15, 4, sz * 7 + 0.2, 'rune')));

  // Low cover
  mirrorX(sx => box(sx * 12 - 0.3, 0, -1.6, sx * 12 + 0.3, 1.15, 1.6, 'stone'));
  box(-10, 0, -2.4, -8.6, 1.3, -1.0, 'crate');
  box(8.6, 0, 1.0, 10, 1.3, 2.4, 'crate');
  box(-5.5, 0, 9.0, -4.1, 1.3, 10.4, 'crate');
  box(4.1, 0, -10.4, 5.5, 1.3, -9.0, 'crate');
  box(-18, 0, -9.5, -16.6, 1.3, -8.1, 'crate');
  box(16.6, 0, 8.1, 18, 1.3, 9.5, 'crate');

  // Shipping containers (corp)
  box(-14, 0, 9.4, -8, 2.6, 11.8, 'container');
  box(8, 0, -11.8, 14, 2.6, -9.4, 'container');
  box(-7.6, 0, 10.0, -6.4, 1.25, 11.2, 'crate');
  box(6.4, 0, -11.2, 7.6, 1.25, -10.0, 'crate');

  // North + south walkways with stairs at both ends (great for Levitate fights too)
  mirrorZ(sz => {
    const zn = sz > 0 ? 16 : -22, zf = sz > 0 ? 22 : -16;
    box(-16, 3.1, zn, 16, 3.5, zf, 'walk');
    // front railing with a gap in the middle
    const rz = sz > 0 ? 16 : -16.2;
    box(-16, 3.5, rz, -2, 4.5, rz + 0.2, 'rail');
    box(2, 3.5, rz, 16, 4.5, rz + 0.2, 'rail');
    // supports
    for (const x of [-12, -4, 4, 12]) box(x - 0.3, 0, (sz > 0 ? 16.1 : -16.7), x + 0.3, 3.1, (sz > 0 ? 16.7 : -16.1), 'pillar');
    // stairs (west end goes up eastward, east end goes up westward)
    const sz0 = sz > 0 ? 16 : -18.5, sz1 = sz > 0 ? 18.5 : -16;
    for (let i = 1; i <= 7; i++) {
      box(-16 - 0.8 * (8 - i), 0, sz0, -16, i * 0.5, sz1, 'step');
      box(16, 0, sz0, 16 + 0.8 * (8 - i), i * 0.5, sz1, 'step');
    }
  });

  // Bases (west = SYSOP, east = GLITCH)
  mirrorX(sx => {
    const fx = sx * 22.2; // front wall line
    box(fx - 0.2, 0, -12, fx + 0.2, 4.5, -3.5, 'base');
    box(fx - 0.2, 0, 3.5, fx + 0.2, 4.5, 12, 'base');
    box(fx - 0.5, 4.0, -4, fx + 0.5, 5.0, 4, 'base'); // gate lintel
    // side walls seal the compound (Phase through them to flank)
    box(sx * 34, 0, 11.8, fx, 4.5, 12.2, 'base');
    box(sx * 34, 0, -12.2, fx, 4.5, -11.8, 'base');
    // inner cover
    box(sx * 25.8 - 0.2, 0, -5, sx * 25.8 + 0.2, 1.2, -2, 'stone');
    box(sx * 25.8 - 0.2, 0, 2, sx * 25.8 + 0.2, 1.2, 5, 'stone');
    // rune gate in front of the entrance
    box(sx * 18.5 - 0.2, 0, -2.6, sx * 18.5 + 0.2, 3, 2.6, 'rune');
    // corner towers in the outer alleys
    box(sx * 27 - 1, 0, 15, sx * 27 + 1, 6, 17, 'pillar');
    box(sx * 27 - 1, 0, -17, sx * 27 + 1, 6, -15, 'pillar');
  });

  setArr(PADS, [{ x: -29, z: 0, y: 0 }, { x: 29, z: 0, y: 0 }]);
  Object.assign(ARTIFACT_HOME, { x: 0, y: 1.0, z: 0 });
  Object.assign(BOUNDS, { x0: -34, x1: 34, z0: -22, z1: 22, ceil: 14 });
  SPAWNS[0] = [[-32, -6], [-32, -2], [-32, 2], [-32, 6], [-29, -8], [-29, 8], [-26.5, -8.5], [-26.5, 8.5]];
  SPAWNS[1] = [[32, 6], [32, 2], [32, -2], [32, -6], [29, 8], [29, -8], [26.5, 8.5], [26.5, -8.5]];
  PREP_LINE[0] = -22.6; PREP_LINE[1] = 22.6;
  setArr(LANTERNS, [
    [-6, 3.2, 0], [6, 3.2, 0], [0, 4.6, 0], [-20, 2.5, 14], [20, 2.5, -14], [-20, 2.5, -14], [20, 2.5, 14],
    [-10, 5.2, 18.5], [10, 5.2, 18.5], [-10, 5.2, -18.5], [10, 5.2, -18.5], [-29, 5.5, 0], [29, 5.5, 0],
  ]);
  // explosive barrels (js/props.js), point-mirrored so both teams get the same toys
  const half = [[-12.9, 2.6], [-9.3, -3.4], [-15.0, 10.6], [-22.8, 14.4], [-6.2, 14.2], [-2.0, -7.5]];
  MAP.barrels = [...half, ...half.map(([x, z]) => [-x, -z])];
  MAP.grid = null;
}

// ---------------- Hollow Deep (caves) ----------------
// 2m cells, left half mirrored to the right so both teams get the same layout.
// #  rock          .  floor (0.5)      ~  river (0, wade through)
// 1  ledge 1.0     2  ledge 1.5        L  high ledge 2.0
// n  low tunnel (ceiling at 3.3)       r  boulder (cover)     c  crystal cluster (cover)
// |  thin rock wall along z (Phase through it)   -  thin rock wall along x
const CAVE_HALF = [
  '#################',
  '#######....######',
  '####...1LL1...###',
  '###..c.1LL1....##',
  '###.....11...r..~',
  '####.#####-####.~',
  '###...###nn##1..~',
  '#.....|.nnnn.12.~',
  '#..r..#.nnnn..L..',
  '#.....#........c1',
  '#.....nnn..r....1',
  '#.....nnn..r....1',
  '#.....#........c1',
  '#..r..#.nnnn..L..',
  '#.....|.nnnn.12.~',
  '###...###nn##1..~',
  '####.#####-####.~',
  '###.....rr...c..~',
  '###..c...........',
  '####....#####..##',
  '#######....######',
  '#################',
];
const CELL = 2, CEIL = 7.5, FLOOR = 0.5, LOWCEIL = 3.3;
function flipChar(c) { return c; }
function buildCave() {
  const grid = CAVE_HALF.map(r => r + r.split('').reverse().map(flipChar).join(''));
  const NZ = grid.length, NX = grid[0].length;
  const x0 = -NX * CELL / 2, z0 = -NZ * CELL / 2;
  const cx = (i) => x0 + i * CELL, cz = (j) => z0 + j * CELL;
  // greedy-merge same-type full cells into rectangles
  const merge = (pred, make) => {
    const used = grid.map(r => r.split('').map(() => false));
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      if (used[j][i] || !pred(grid[j][i])) continue;
      let w = 1; while (i + w < NX && !used[j][i + w] && pred(grid[j][i + w])) w++;
      let h = 1;
      outer: while (j + h < NZ) { for (let k = 0; k < w; k++) if (used[j + h][i + k] || !pred(grid[j + h][i + k])) break outer; h++; }
      for (let a = 0; a < h; a++) for (let k = 0; k < w; k++) used[j + a][i + k] = true;
      make(cx(i), cz(j), cx(i + w), cz(j + h));
    }
  };
  merge(c => c === '#', (a, b, c, d) => box(a, 0, b, c, CEIL + 0.5, d, 'rock'));
  merge(c => '.nrc|-'.includes(c), (a, b, c, d) => box(a, 0, b, c, FLOOR, d, 'floor'));
  merge(c => c === '1', (a, b, c, d) => box(a, 0, b, c, 1.0, d, 'ledge'));
  merge(c => c === '2', (a, b, c, d) => box(a, 0, b, c, 1.5, d, 'ledge'));
  merge(c => c === 'L', (a, b, c, d) => box(a, 0, b, c, 2.0, d, 'ledge'));
  merge(c => c === 'n', (a, b, c, d) => box(a, LOWCEIL, b, c, CEIL + 0.5, d, 'rock'));
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = grid[j][i], mx = cx(i) + CELL / 2, mz = cz(j) + CELL / 2;
    if (ch === 'r') box(mx - 0.75, FLOOR, mz - 0.75, mx + 0.75, 1.45, mz + 0.75, 'boulder');
    if (ch === 'c') box(mx - 0.5, FLOOR, mz - 0.5, mx + 0.5, 1.7, mz + 0.5, 'crystalrock');
    if (ch === '|') box(mx - 0.3, FLOOR, mz - CELL / 2, mx + 0.3, CEIL + 0.5, mz + CELL / 2, 'thinrock');
    if (ch === '-') box(mx - CELL / 2, FLOOR, mz - 0.3, mx + CELL / 2, CEIL + 0.5, mz + 0.3, 'thinrock');
  }
  // the ceiling
  box(x0, CEIL, z0, -x0, CEIL + 1, -z0, 'ceil');
  Object.assign(BOUNDS, { x0, x1: -x0, z0, z1: -z0, ceil: CEIL - 0.1 });
  setArr(PADS, [{ x: -29, z: 0, y: FLOOR }, { x: 29, z: 0, y: FLOOR }]);
  Object.assign(ARTIFACT_HOME, { x: 0, y: 1.0, z: 0 });
  SPAWNS[0] = [[-30.8, -6], [-30.8, -2], [-30.8, 2], [-30.8, 6], [-29, -7.4], [-29, 7.4], [-23.4, -3], [-23.4, 3]];
  SPAWNS[1] = SPAWNS[0].map(([x, z]) => [-x, -z]);
  PREP_LINE[0] = -22.6; PREP_LINE[1] = 22.6;
  setArr(LANTERNS, []);
  MAP.grid = grid; MAP.cell = CELL; MAP.x0 = x0; MAP.z0 = z0; MAP.floor = FLOOR; MAP.ceil = CEIL; MAP.lowCeil = LOWCEIL;
  // explosive barrels on open floor cells of the left half, mirrored left-right
  const cellXZ = (i, j) => [x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL];
  const half = [[10, 10], [12, 3], [6, 17], [13, 13], [15, 4]].map(([i, j]) => cellXZ(i, j));
  MAP.barrels = [...half, ...half.map(([x, z]) => [-x, z])];
}

export function setMap(id) {
  if (!MAP_LIST.find(m => m.id === id)) id = 'shrine';
  BOXES.length = 0; B = BOXES;
  MAP.cells = []; MAP.doors = []; MAP.barrels = [];
  if (id === 'cave') buildCave(); else buildShrine();
  MAP.id = id; MAP.theme = id; MAP.name = MAP_LIST.find(m => m.id === id).name;
  MAP.version = (MAP.version || 0) + 1;
}

// ---------------- Campaign missions: lab-style text grids (2m cells, floor at 0) ----------------
// #  wall          .  floor          |  -  thin glitch wall (Clip through it)
// c  console (cover)                 r  crate (cover)
// R  red security door (needs the red access token)     o  glowing stasis tube (solid)
// x  explosive barrel (a physics prop, not a wall: it can be pushed, shot and thrown)
// Street missions (def.theme = 'street'): open night sky, '#' = 12 m building fronts, plus
// 1 2 3 4  raised block / rooftop 1.2, 2.4, 3.6, 4.8 m high (jump 1.2 m; Lowgrav for more)
// m  market stall (cover, Clip-able)          w  weapon pickup (def.weapon)
// def.raised = {'i,j': height} lifts any other cell (an exit or a secret on a rooftop)
// Every other character is floor with something on it; the mission script decides what.
const MISSION_STRUCT = new Set(['#', '|', '-', 'c', 'r', 'R', 'o', '1', '2', '3', '4', 'm']);
export function setMissionMap(def) {
  BOXES.length = 0; B = BOXES;
  const street = def.theme === 'street';
  const grid = def.grid, NZ = grid.length, NX = grid[0].length, C = 2, CEIL = def.ceil || (street ? 8 : 4.5);
  const WALL = street ? 12 : CEIL + 0.5;
  const x0 = -NX * C / 2, z0 = -NZ * C / 2;
  const cx = (i) => x0 + i * C, cz = (j) => z0 + j * C;
  const used = grid.map(r => r.split('').map(() => false));
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (used[j][i] || grid[j][i] !== '#') continue;
    let w = 1; while (i + w < NX && !used[j][i + w] && grid[j][i + w] === '#') w++;
    let h = 1;
    outer: while (j + h < NZ) { for (let k = 0; k < w; k++) if (used[j + h][i + k] || grid[j + h][i + k] !== '#') break outer; h++; }
    for (let a = 0; a < h; a++) for (let k = 0; k < w; k++) used[j + a][i + k] = true;
    box(cx(i), 0, cz(j), cx(i + w), WALL, cz(j + h), street ? 'bldg' : 'labwall');
  }
  MAP.cells = []; MAP.doors = []; MAP.barrels = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = grid[j][i], mx = cx(i) + C / 2, mz = cz(j) + C / 2;
    if (ch === 'x') { MAP.barrels.push([mx, mz]); continue; }
    if (ch === '|') box(mx - 0.25, 0, mz - C / 2, mx + 0.25, CEIL + 0.5, mz + C / 2, 'glitchwall');
    else if (ch === '-') box(mx - C / 2, 0, mz - 0.25, mx + C / 2, CEIL + 0.5, mz + 0.25, 'glitchwall');
    else if (ch === 'c') box(mx - 0.6, 0, mz - 0.45, mx + 0.6, 1.1, mz + 0.45, 'console');
    else if (ch === 'r') box(mx - 0.7, 0, mz - 0.7, mx + 0.7, 1.4, mz + 0.7, 'crate');
    else if (ch === 'o') box(mx - 0.75, 0, mz - 0.75, mx + 0.75, CEIL + 0.5, mz + 0.75, 'tube');
    else if (ch >= '1' && ch <= '4') box(cx(i), 0, cz(j), cx(i) + C, 1.2 * (+ch), cz(j) + C, 'ledge');
    else if (ch === 'm') box(mx - 0.8, 0, mz - 0.6, mx + 0.8, 1.1, mz + 0.6, 'stall');
    else if (ch === 'R') { box(cx(i), 0, cz(j), cx(i) + C, CEIL + 0.5, cz(j) + C, 'door_red'); MAP.doors.push({ key: 'red', box: B[B.length - 1], x: mx, z: mz, open: false }); }
    if (ch !== '#' && !MISSION_STRUCT.has(ch) && ch !== '.') MAP.cells.push({ ch, i, j, x: mx, z: mz });
  }
  for (const k in def.raised || {}) { const [i, j] = k.split(',').map(Number); box(cx(i), 0, cz(j), cx(i) + C, def.raised[k], cz(j) + C, 'ledge'); }
  if (!street) box(x0, CEIL, z0, -x0, CEIL + 1, -z0, 'labceil');
  Object.assign(BOUNDS, { x0, x1: -x0, z0, z1: -z0, ceil: CEIL - 0.05 });
  setArr(PADS, []); setArr(LANTERNS, []);
  SPAWNS[0] = []; SPAWNS[1] = [];
  MAP.grid = grid; MAP.cell = C; MAP.x0 = x0; MAP.z0 = z0; MAP.floor = 0; MAP.ceil = CEIL; MAP.lowCeil = CEIL;
  MAP.id = def.id; MAP.theme = street ? 'street' : 'lab'; MAP.name = def.name; MAP.lights = def.lights || [];
  MAP.floorLogos = def.floorLogos || []; MAP.envAt = def.envAt || null;
  MAP.version = (MAP.version || 0) + 1;
}
setMap('shrine');
