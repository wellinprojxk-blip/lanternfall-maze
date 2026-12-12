// Maze generation and placement. A recursive backtracker carves the maze, braiding then opens some
// dead ends into loops so there are real route choices. BFS distances put the start, the exit (the
// farthest dead end) and the deep dead ends that hold keys; the rest hold oil, traps and chalk luck.

import { CELL, WALL } from './config.js';

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

const DIRS = [
  { bit: N, dx: 0, dy: -1, opposite: S },
  { bit: E, dx: 1, dy: 0, opposite: W },
  { bit: S, dx: 0, dy: 1, opposite: N },
  { bit: W, dx: -1, dy: 0, opposite: E },
];

export function cellIndex(maze, x, y) {
  return y * maze.w + x;
}

export function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.w && y < maze.h;
}

export function wallAt(maze, x, y, bit) {
  return (maze.cells[cellIndex(maze, x, y)] & bit) !== 0;
}

export function openSides(maze, x, y) {
  const mask = maze.cells[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    if ((mask & dir.bit) === 0) out.push(dir);
  }
  return out;
}

export function neighbors(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inside(maze, nx, ny)) continue;
    if ((maze.cells[cellIndex(maze, x, y)] & dir.bit) !== 0) continue;
    out.push({ x: nx, y: ny, dir });
  }
  return out;
}

function openPassage(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!inside(maze, nx, ny)) return;
  maze.cells[cellIndex(maze, x, y)] &= ~dir.bit;
  maze.cells[cellIndex(maze, nx, ny)] &= ~dir.opposite;
}

export function makeMaze(w, h, rng, braid = 0.26) {
  const cells = new Uint8Array(w * h).fill(N | E | S | W);
  const maze = { w, h, cells };
  const visited = new Uint8Array(w * h);
  const total = w * h;
  const start = rng.int(total);
  const stack = [start];
  visited[start] = 1;
  let seen = 1;
  while (seen < total) {
    const at = stack[stack.length - 1];
    const x = at % w;
    const y = (at - x) / w;
    const options = [];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (!visited[ny * w + nx]) options.push(dir);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[rng.int(options.length)];
    openPassage(maze, x, y, dir);
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    visited[ny * w + nx] = 1;
    seen += 1;
    stack.push(ny * w + nx);
  }
  // Braiding: every dead end has a chance to open onto a neighbour, which makes loops. A few are
  // held back so the maze still has secret pockets for keys.
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sides = openSides(maze, x, y);
      if (sides.length !== 1 || !rng.chance(braid)) continue;
      const choices = DIRS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return nx >= 0 && ny >= 0 && nx < w && ny < h && (maze.cells[cellIndex(maze, x, y)] & dir.bit) !== 0;
      });
      if (choices.length === 0) continue;
      openPassage(maze, x, y, choices[rng.int(choices.length)]);
    }
  }
  return maze;
}

export function bfsFrom(maze, sx, sy) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = new Int32Array(maze.w * maze.h);
  let head = 0;
  let tail = 0;
  const start = sy * maze.w + sx;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const at = queue[head++];
    const x = at % maze.w;
    const y = (at - x) / maze.w;
    for (const dir of DIRS) {
      if ((maze.cells[at] & dir.bit) !== 0) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
      const ni = ny * maze.w + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[at] + 1;
      queue[tail++] = ni;
    }
  }
  return dist;
}

/** Cells from `from` to `to` inclusive, by BFS, or [] when unreachable. */
export function pathCells(maze, from, to) {
  const total = maze.w * maze.h;
  const prev = new Int32Array(total).fill(-1);
  const seen = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const start = from.y * maze.w + from.x;
  const goal = to.y * maze.w + to.x;
  seen[start] = 1;
  queue[tail++] = start;
  let found = false;
  while (head < tail) {
    const at = queue[head++];
    if (at === goal) {
      found = true;
      break;
    }
    const x = at % maze.w;
    const y = (at - x) / maze.w;
    for (const dir of DIRS) {
      if ((maze.cells[at] & dir.bit) !== 0) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
      const ni = ny * maze.w + nx;
      if (seen[ni]) continue;
      seen[ni] = 1;
      prev[ni] = at;
      queue[tail++] = ni;
    }
  }
  if (!found) return [];
  const out = [];
  let at = goal;
  for (;;) {
    const x = at % maze.w;
    out.push({ x, y: (at - x) / maze.w });
    if (at === start) break;
    at = prev[at];
    if (at < 0) break;
  }
  out.reverse();
  return out;
}

export function distanceTo(maze, dist, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= maze.w || cy >= maze.h) return -1;
  return dist[cy * maze.w + cx];
}

/** Cells with exactly one open side. */
export function deadEndList(maze) {
  const out = [];
  for (let y = 0; y < maze.h; y += 1) {
    for (let x = 0; x < maze.w; x += 1) {
      if (openSides(maze, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}

/**
 * Choose the start, the exit, keys, flasks and traps. The exit is the farthest dead end reachable
 * from the start, so reaching it means crossing the maze.
 */
export function placeContent(maze, rng, rules) {
  const key = (x, y) => `${x},${y}`;
  const used = new Set();
  const pickStart = () => {
    const pool = [];
    for (let y = 1; y < Math.min(maze.h - 1, 4); y += 1) {
      for (let x = 1; x < Math.min(maze.w - 1, 5); x += 1) pool.push({ x, y });
    }
    return pool.length > 0 ? pool[rng.int(pool.length)] : { x: 0, y: 0 };
  };
  let start = pickStart();
  let dist = bfsFrom(maze, start.x, start.y);
  const reachable = [];
  for (let i = 0; i < dist.length; i += 1) if (dist[i] >= 0) reachable.push(i);
  if (reachable.length < maze.w * maze.h * 0.9) {
    // A rare carve can strand cells; move the start to the biggest component instead.
    let best = 0;
    let bestScore = -1;
    for (let i = 0; i < dist.length; i += 1) {
      let score = 0;
      const d2 = bfsFrom(maze, i % maze.w, Math.floor(i / maze.w));
      for (let j = 0; j < d2.length; j += 1) if (d2[j] >= 0) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    start = { x: best % maze.w, y: Math.floor(best / maze.w) };
    dist = bfsFrom(maze, start.x, start.y);
  }
  used.add(key(start.x, start.y));

  const deadEnds = deadEndList(maze)
    .filter((c) => key(c.x, c.y) !== key(start.x, start.y))
    .sort((a, b) => dist[b.y * maze.w + b.x] - dist[a.y * maze.w + a.x]);

  // The farthest dead end, preferring one off the outer ring so the arch has room to read.
  const inner = deadEnds.filter((c) => c.x > 1 && c.y > 1 && c.x < maze.w - 2 && c.y < maze.h - 2);
  const exitPool = inner.length >= 2 ? inner : deadEnds;
  const exit = exitPool.length > 0 ? exitPool[0] : { x: start.x, y: start.y };
  used.add(key(exit.x, exit.y));

  const keySpots = [];
  for (const cell of deadEnds) {
    if (cell.x === exit.x && cell.y === exit.y) continue;
    if (keySpots.length >= rules.keys) break;
    if (used.has(key(cell.x, cell.y))) continue;
    keySpots.push(cell);
    used.add(key(cell.x, cell.y));
  }
  // Deep corridors can stand in when a braided maze has too few dead ends.
  if (keySpots.length < rules.keys) {
    const rest = [];
    for (let y = 0; y < maze.h; y += 1) {
      for (let x = 0; x < maze.w; x += 1) {
        if (!used.has(key(x, y)) && dist[y * maze.w + x] > 4) rest.push({ x, y });
      }
    }
    rest.sort((a, b) => dist[b.y * maze.w + b.x] - dist[a.y * maze.w + a.x]);
    for (const cell of rest) {
      if (keySpots.length >= rules.keys) break;
      keySpots.push(cell);
      used.add(key(cell.x, cell.y));
    }
  }

  const flasks = [];
  const flaskPool = deadEnds.filter((c) => !used.has(key(c.x, c.y)) && !(c.x === exit.x && c.y === exit.y));
  for (const cell of flaskPool) {
    if (flasks.length >= rules.flasks) break;
    flasks.push(cell);
    used.add(key(cell.x, cell.y));
  }
  for (const cell of deadEnds) {
    if (flasks.length >= rules.flasks) break;
    if (!used.has(key(cell.x, cell.y))) {
      flasks.push(cell);
      used.add(key(cell.x, cell.y));
    }
  }

  const farFrom = (list, cell, gap) => list.some((o) => Math.abs(o.x - cell.x) + Math.abs(o.y - cell.y) < gap);
  const traps = [];
  const trapPool = [];
  for (let y = 1; y < maze.h - 1; y += 1) {
    for (let x = 1; x < maze.w - 1; x += 1) {
      if (used.has(key(x, y)) || dist[y * maze.w + x] < 5) continue;
      if (openSides(maze, x, y).length !== 2) continue;
      trapPool.push({ x, y });
    }
  }
  const spaced = [];
  for (const cell of rng.shuffle(trapPool)) {
    if (traps.length >= rules.traps) break;
    if (farFrom(spaced, cell, 3)) continue;
    spaced.push(cell);
    traps.push({ x: cell.x, y: cell.y });
  }

  const walkable = [];
  for (let y = 0; y < maze.h; y += 1) {
    for (let x = 0; x < maze.w; x += 1) {
      if (!used.has(key(x, y)) && dist[y * maze.w + x] >= 0) walkable.push({ x, y });
    }
  }

  // Wall torches: sconces on corridor walls, warm pools of light that also feed the lantern.
  const torches = [];
  const torchCells = [];
  const torchPool = walkable.filter((c) => openSides(maze, c.x, c.y).length >= 2 && openSides(maze, c.x, c.y).length <= 3);
  const addTorch = (cell) => {
    const sides = DIRS.filter((d) => wallAt(maze, cell.x, cell.y, d.bit));
    if (sides.length === 0) return;
    const d = sides[(cell.x * 3 + cell.y * 5) % sides.length];
    torches.push({
      x: cell.x * CELL + CELL / 2 + d.dx * (CELL / 2 - WALL * 0.35),
      y: cell.y * CELL + CELL / 2 + d.dy * (CELL / 2 - WALL * 0.35),
      cx: cell.x, cy: cell.y, dx: d.dx, dy: d.dy,
    });
    torchCells.push(cell);
  };
  // One sconce near the gate makes the exit corridor read.
  const nearExit = walkable
    .filter((c) => Math.abs(c.x - exit.x) + Math.abs(c.y - exit.y) <= 4 && !(c.x === exit.x && c.y === exit.y))
    .sort((a, b) => Math.abs(a.x - exit.x) + Math.abs(a.y - exit.y) - Math.abs(b.x - exit.x) - Math.abs(b.y - exit.y));
  if (nearExit.length) addTorch(nearExit[0]);
  for (const cell of rng.shuffle(torchPool)) {
    if (torches.length >= rules.torches) break;
    if (farFrom(torchCells, cell, 4)) continue;
    addTorch(cell);
  }

  // Gems scattered down the corridors and into the pockets.
  const gems = [];
  const gemPool = walkable.filter((c) => dist[c.y * maze.w + c.x] > 2);
  for (const cell of rng.shuffle(gemPool)) {
    if (gems.length >= rules.gems) break;
    if (farFrom(gems, cell, 2)) continue;
    gems.push(cell);
  }
  if (gems.length < rules.gems) {
    for (const cell of gemPool) {
      if (gems.length >= rules.gems) break;
      if (!gems.some((g) => g.x === cell.x && g.y === cell.y)) gems.push(cell);
    }
  }

  // Chests sit in the dead ends the keys did not claim.
  const chests = [];
  const chestPool = deadEnds.filter((c) => !used.has(key(c.x, c.y)));
  for (const cell of chestPool) {
    if (chests.length >= rules.chests) break;
    chests.push(cell);
    used.add(key(cell.x, cell.y));
  }
  if (chests.length < rules.chests) {
    const pool = walkable.filter((c) => !used.has(key(c.x, c.y)) && !gems.some((g) => g.x === c.x && g.y === c.y));
    for (const cell of rng.shuffle(pool)) {
      if (chests.length >= rules.chests) break;
      chests.push(cell);
      used.add(key(cell.x, cell.y));
    }
  }

  // Shortcuts: a pressure plate in one corridor raises a portcullis into another far-away one.
  const shortcuts = [];
  const pairs = [];
  for (let y = 0; y < maze.h; y += 1) {
    for (let x = 0; x < maze.w; x += 1) {
      if (dist[y * maze.w + x] < 3) continue;
      for (const d of [{ bit: E, dx: 1, dy: 0 }, { bit: S, dx: 0, dy: 1 }]) {
        const nx = x + d.dx;
        const ny = y + d.dy;
        if (!inside(maze, nx, ny) || !(maze.cells[y * maze.w + x] & d.bit)) continue;
        if (!(maze.cells[ny * maze.w + nx] & (d.bit === E ? W : N))) continue;
        const gap = Math.abs(dist[y * maze.w + x] - dist[ny * maze.w + nx]);
        if (gap < 7) continue;
        if (x < 2 || y < 2 || nx > maze.w - 3 || ny > maze.h - 3) continue;
        if ((x === exit.x && y === exit.y) || (nx === exit.x && ny === exit.y)) continue;
        if (openSides(maze, x, y).length < 2 || openSides(maze, nx, ny).length < 2) continue;
        pairs.push({ a: { x, y }, b: { x: nx, y: ny }, bit: d.bit, gap });
      }
    }
  }
  pairs.sort((p, q) => q.gap - p.gap);
  for (const pair of pairs) {
    if (shortcuts.length >= rules.plates) break;
    if (shortcuts.some((s) => Math.abs(s.ax - pair.a.x) + Math.abs(s.ay - pair.a.y) < 5)) continue;
    shortcuts.push({ ax: pair.a.x, ay: pair.a.y, bx: pair.b.x, by: pair.b.y, bit: pair.bit, open: false });
  }

  // Ghost wardens patrol corridors. The first one walks near the gate on purpose.
  const wardens = [];
  const routeFrom = (cell) => {
    const options = walkable.filter((c) => !used.has(key(c.x, c.y)) && dist[c.y * maze.w + c.x] > 1);
    let best = null;
    let bestLen = 0;
    for (const end of rng.shuffle(options).slice(0, 28)) {
      const path = pathCells(maze, cell, end);
      if (path.length >= 5 && path.length <= 11 && path.length > bestLen) {
        best = path;
        bestLen = path.length;
      }
    }
    return best || [{ x: cell.x, y: cell.y }];
  };
  const guardPool = walkable
    .filter((c) => dist[c.y * maze.w + c.x] > 5 && !(c.x === exit.x && c.y === exit.y))
    .sort((a, b) => Math.abs(a.x - exit.x) + Math.abs(a.y - exit.y) - Math.abs(b.x - exit.x) - Math.abs(b.y - exit.y));
  for (let i = 0; i < rules.wardens; i += 1) {
    let seedCell = i === 0 && guardPool.length ? guardPool[Math.min(guardPool.length - 1, 3)] : null;
    if (i === 1 && shortcuts.length) {
      const s = shortcuts[0];
      seedCell = walkable.find((c) => Math.abs(c.x - s.ax) + Math.abs(c.y - s.ay) <= 4
        && !(c.x === s.ax && c.y === s.ay)) || seedCell;
    }
    if (!seedCell) {
      const pool = walkable.filter((c) => dist[c.y * maze.w + c.x] > 6);
      seedCell = pool.length ? pool[rng.int(pool.length)] : walkable[0] || start;
    }
    const route = routeFrom(seedCell);
    wardens.push({ route, phase: rng.int(Math.max(1, route.length - 1)) });
  }

  // Composition bias: a gem near the gate and a guarded shortcut read well in every frame.
  const nearCell = (list, cell, gap) => list.find((c) => Math.abs((c.x ?? c.cx) - cell.x) + Math.abs((c.y ?? c.cy) - cell.y) <= gap);
  if (gems.length && !nearCell(gems, exit, 3)) {
    const spot = walkable.find((c) => Math.abs(c.x - exit.x) + Math.abs(c.y - exit.y) <= 3
      && c.x !== exit.x && c.y !== exit.y && !gems.some((g) => g.x === c.x && g.y === c.y));
    if (spot) gems[0] = spot;
  }
  if (shortcuts.length) {
    const s = shortcuts[0];
    const plate = { x: s.ax, y: s.ay };
    if (!traps.some((t) => Math.abs(t.x - plate.x) + Math.abs(t.y - plate.y) <= 4)) {
      const spot = walkable.find((c) => Math.abs(c.x - plate.x) + Math.abs(c.y - plate.y) <= 3
        && !(c.x === plate.x && c.y === plate.y));
      if (spot) traps.push({ x: spot.x, y: spot.y });
    }
    if (!flasks.some((f) => Math.abs(f.x - plate.x) + Math.abs(f.y - plate.y) <= 4)) {
      const spot = walkable.find((c) => Math.abs(c.x - plate.x) + Math.abs(c.y - plate.y) <= 4
        && !(c.x === plate.x && c.y === plate.y));
      if (spot) flasks.push(spot);
    }
  }

  return {
    start, exit, keys: keySpots, flasks, traps, gems, chests, torches, shortcuts, wardens, dist,
  };
}

export function cellCenter(cx, cy) {
  return { x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 };
}

export function cellAtPoint(px, py) {
  return { x: Math.floor(px / CELL), y: Math.floor(py / CELL) };
}

/** The barrier rect across the exit chamber's single doorway. */
export function gateRectFor(exit, maze) {
  const sides = openSides(maze, exit.x, exit.y);
  const side = sides.length > 0 ? sides[0] : { dx: 1, dy: 0 };
  const gx = exit.x * CELL;
  const gy = exit.y * CELL;
  const span = CELL - WALL * 2;
  const thick = 14;
  const half = thick / 2;
  if (side.dx === 0) {
    return {
      x: gx + WALL / 2 + 1,
      y: side.dy < 0 ? gy - half : gy + CELL - half,
      w: CELL - WALL - 2,
      h: thick,
      horizontal: true,
      side,
    };
  }
  return {
    x: side.dx < 0 ? gx - half : gx + CELL - half,
    y: gy + WALL / 2 + 1,
    w: thick,
    h: CELL - WALL - 2,
    horizontal: false,
    side,
  };
}

export { DIRS };
