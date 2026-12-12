// Deterministic screenshot scenes. Each builds a real world and plays the real rules forward with a
// BFS autopilot, so HUD numbers, oil, gems, score and the fog-of-war map are genuine consequences.

import { CELL, FIELD, STEP } from './config.js';
import { Effects } from './particles.js';
import { makeWorld, seesPoint, worldStep, chalkAt } from './world.js';

const SCENES = { cover: { level: 2 }, deep: { level: 5 }, title: { level: 2 }, win: { level: 1 } };

const cellOf = (world) => ({ x: Math.floor(world.player.x / CELL), y: Math.floor(world.player.y / CELL) });
const mapPercent = (world) => (world.exploredCount / (world.maze.w * world.maze.h)) * 100;

/** Shortest cell route from `from` to `to`, skipping cells in `avoid` ("x,y"). [] if unreachable. */
function routeCells(maze, from, to, avoid) {
  const total = maze.w * maze.h;
  const start = from.y * maze.w + from.x;
  const goal = to.y * maze.w + to.x;
  if (start === goal) return [{ x: to.x, y: to.y }];
  const prev = new Int32Array(total).fill(-1);
  const seen = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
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
    const mask = maze.cells[at];
    for (let bit = 1; bit <= 8; bit <<= 1) {
      if (mask & bit) continue;
      const nx = x + (bit === 2 ? 1 : bit === 8 ? -1 : 0);
      const ny = y + (bit === 4 ? 1 : bit === 1 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
      const ni = ny * maze.w + nx;
      if (seen[ni]) continue;
      if (avoid && ni !== goal && avoid.has(`${nx},${ny}`)) continue;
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
    if (at < 0) return [];
  }
  out.reverse();
  return out;
}

function nearestUnexplored(world, from, skip = null) {
  const maze = world.maze;
  const total = maze.w * maze.h;
  const dist = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  const start = from.y * maze.w + from.x;
  let head = 0;
  let tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  let best = null;
  let bestD = Infinity;
  while (head < tail) {
    const at = queue[head++];
    const x = at % maze.w;
    const y = (at - x) / maze.w;
    if (!world.explored[at] && dist[at] < bestD && dist[at] > 0 && !(skip && skip.has(`${x},${y}`))) {
      bestD = dist[at];
      best = { x, y };
    }
    if (dist[at] >= bestD) continue;
    const mask = maze.cells[at];
    for (let bit = 1; bit <= 8; bit <<= 1) {
      if (mask & bit) continue;
      const nx = x + (bit === 2 ? 1 : bit === 8 ? -1 : 0);
      const ny = y + (bit === 4 ? 1 : bit === 1 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
      if (skip && skip.has(`${nx},${ny}`)) continue;
      const ni = ny * maze.w + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[at] + 1;
      queue[tail++] = ni;
    }
  }
  return best;
}

function trapCells(world) {
  const avoid = new Set();
  for (const trap of world.traps) avoid.add(`${trap.cx},${trap.cy}`);
  return avoid;
}

function openCount(maze, x, y) {
  const m = maze.cells[y * maze.w + x];
  return 4 - ((m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0) + (m & 8 ? 1 : 0));
}

/** Walk to one goal, re-planning whenever a new cell is entered. */
function createNavigator() {
  let goal = null;
  let avoid = null;
  let strict = false;
  let path = [];
  let idx = 0;
  let lastCell = -1;
  const plan = (world, here) => {
    const cellKey = here.y * world.maze.w + here.x;
    if (cellKey === lastCell && path.length > 0) return;
    lastCell = cellKey;
    path = routeCells(world.maze, here, goal, avoid);
    if (path.length === 0 && !strict) path = routeCells(world.maze, here, goal, null);
    idx = Math.min(1, Math.max(0, path.length - 1));
  };
  return {
    setGoal(cell, blocked = null, keepOut = false) {
      goal = { x: cell.x, y: cell.y };
      avoid = blocked;
      strict = keepOut;
      path = [];
      lastCell = -1;
    },
    goal() { return goal; },
    atGoal(world) {
      if (!goal) return true;
      const here = cellOf(world);
      return here.x === goal.x && here.y === goal.y;
    },
    step(world, aimAt = null) {
      const p = world.player;
      plan(world, cellOf(world));
      const here = cellOf(world);
      while (idx < path.length - 1) {
        const c = path[idx];
        if (c.x === here.x && c.y === here.y) idx += 1;
        else break;
      }
      const t = path[idx] || here;
      const wx = t.x * CELL + CELL / 2;
      const wy = t.y * CELL + CELL / 2;
      const dx = wx - p.x;
      const dy = wy - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, d / 20);
      const aim = aimAt || { x: p.x + dx * 9, y: p.y + dy * 9 };
      // Sprint down clear legs of the route; the stamina bar and a sip of oil pay for it.
      const dash = d > 90 && p.stamina >= 36 && p.dashTime <= 0;
      return { x: (dx / d) * reach, y: (dy / d) * reach, dash, aimX: aim.x, aimY: aim.y };
    },
  };
}

const idleAim = (world, x, y) => ({ x: 0, y: 0, dash: false, aimX: x, aimY: y });

function onScreen(world, x, y, margin = 56) {
  const px = x - world.camera.x;
  const py = y - world.camera.y;
  return px > margin && px < FIELD.width - margin && py > 116 && py < FIELD.height - 56;
}

/** Camera target for a candidate player spot, without lookahead lag. */
function cameraAt(world, px, py) {
  const mazeW = world.maze.w * CELL;
  const mazeH = world.maze.h * CELL;
  const top = 84;
  const viewH = FIELD.height - top;
  let x = px - FIELD.width / 2;
  let y = py - top - viewH / 2;
  if (mazeW < FIELD.width) x = (mazeW - FIELD.width) / 2;
  else x = Math.max(0, Math.min(mazeW - FIELD.width, x));
  if (mazeH < viewH) y = -top - (viewH - mazeH) / 2;
  else y = Math.max(-top, Math.min(mazeH - FIELD.height, y));
  return { x, y };
}

function framed(cam, x, y, m = 40) {
  const sx = x - cam.x;
  const sy = y - cam.y;
  return sx > m && sx < FIELD.width - m && sy > 126 && sy < FIELD.height - m;
}

function nearestTorch(world, maxD = 900) {
  let best = null;
  let bd = maxD;
  for (const t of world.torches) {
    const d = Math.hypot(t.x - world.player.x, t.y - world.player.y);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}

function flaskCells(world) {
  const avoid = new Set();
  for (const f of untakenFlasks(world)) avoid.add(`${f.cx},${f.cy}`);
  return avoid;
}

/** Traps and untaken flasks: the pilot walks around them so the oil can fall into band. */
function dryAvoid(world) {
  const avoid = trapCells(world);
  for (const cell of flaskCells(world)) avoid.add(cell);
  return avoid;
}

function near(world, x, y, d) {
  return Math.hypot(world.player.x - x, world.player.y - y) <= d;
}

function drainEvents(world, fx) {
  for (const event of world.events) fx.onEvent(event.type, event.data, world);
  world.events.length = 0;
}

function runPilot(world, fx, pilot, maxSeconds, stopWhen) {
  const maxSteps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    worldStep(world, STEP, pilot(world, i * STEP));
    fx.update(world, STEP);
    drainEvents(world, fx);
    if (stopWhen(world, i * STEP)) break;
  }
  world.events.length = 0;
}

const untakenFlasks = (world) => world.flasks.filter((f) => !f.taken);

function exploredAt(world, x, y) {
  return Boolean(world.explored[Math.floor(y / CELL) * world.maze.w + Math.floor(x / CELL)]);
}

function visibleTrap(world) {
  return world.traps.find((t) => t.armed && onScreen(world, t.x, t.y, 40) && exploredAt(world, t.x, t.y)) || null;
}
function visibleFlask(world) {
  return untakenFlasks(world).find((f) => onScreen(world, f.x, f.y, 40) && exploredAt(world, f.x, f.y)) || null;
}
function visibleGem(world) {
  return world.gems.find((g) => !g.taken && onScreen(world, g.x, g.y, 30)) || null;
}
function visibleTorch(world) {
  return world.torches.find((t) => onScreen(world, t.x, t.y, 20)) || null;
}
function visibleSentry(world) {
  return world.sentries.find((s) => onScreen(world, s.x, s.y, 20) && Math.hypot(s.x - world.player.x, s.y - world.player.y) > 70) || null;
}

/** Drop chalk on junctions while the pilot roams, so the cover frame shows its marks. */
function makeChalker() {
  let last = -1;
  let count = 0;
  return (world, here) => {
    if (count >= 5) return;
    const idx = here.y * world.maze.w + here.x;
    if (idx === last) return;
    if (openCount(world.maze, here.x, here.y) < 3) return;
    if (world.chalk.length > 0) {
      const m = world.chalk[world.chalk.length - 1];
      if (Math.hypot(m.x - (here.x * CELL + 32), m.y - (here.y * CELL + 32)) < 120) return;
    }
    last = idx;
    count += 1;
    chalkAt(world, here.x * CELL + CELL / 2, here.y * CELL + CELL / 2);
  };
}

/* ----------------------------------------------------------------------------- cover ---- */

function stepOnce(world, fx, input) {
  worldStep(world, STEP, input);
  fx.update(world, STEP);
  drainEvents(world, fx);
}

function torchDistance(world, x, y) {
  let best = Infinity;
  for (const t of world.torches) best = Math.min(best, Math.hypot(t.x - x, t.y - y));
  return best;
}

function nearestTorchTo(world, x, y, maxD) {
  let best = null;
  let bd = maxD;
  for (const t of world.torches) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}

/** Walk to one cell with the navigator, re-planning as the pilot enters new cells. */
function walkTo(world, fx, nav, cell, maxSeconds, aimAt = null, avoid = null, keepOut = false) {
  nav.setGoal(cell, avoid || trapCells(world), keepOut);
  const maxSteps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    const here = cellOf(world);
    if (here.x === cell.x && here.y === cell.y) return true;
    if (world.status !== 'playing') return false;
    stepOnce(world, fx, nav.step(world, aimAt));
  }
  return false;
}

/** Stand in a sconce pool until the lantern holds `target` oil, then walk back home. */
function topUpAtTorch(world, fx, nav, home, torch, target, aimAt) {
  if (!torch) return;
  nav.setGoal({ x: torch.cx, y: torch.cy }, trapCells(world));
  const maxSteps = Math.round(16 / STEP);
  for (let i = 0; i < maxSteps && world.oil < target && world.status === 'playing'; i += 1) {
    const inPool = Math.hypot(torch.x - world.player.x, torch.y - world.player.y) < 62;
    stepOnce(world, fx, inPool ? idleAim(world, aimAt.x, aimAt.y) : nav.step(world, aimAt));
  }
  if (home) walkTo(world, fx, nav, home, 16, aimAt);
}

/** Hold still with the lantern on `aim` until the oil sits inside [lo, hi], or time runs out. */
function holdOil(world, fx, aim, lo, hi, maxSeconds) {
  const maxSteps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    if (world.status !== 'playing') return;
    if (world.oil <= hi && world.oil >= lo) return;
    stepOnce(world, fx, idleAim(world, aim.x, aim.y));
  }
}

// Level 2: take the key, draw half the chart, then stand two cells short of the gate where a
// sconce, gems, chalk and the patrolling warden all sit inside the frame.
function stageCover(world, fx) {
  const nav = createNavigator();
  const chalker = makeChalker();
  const aimExit = { x: world.exit.x, y: world.exit.y };
  let staging = null;

  // A cell whose straight sight line reaches the open gate, framed with it, two to four cells off.
  const chooseStaging = (w, near0, far0, wantSight) => {
    let best = null;
    let bestScore = Infinity;
    for (let cy = 1; cy < w.maze.h - 1; cy += 1) {
      for (let cx = 1; cx < w.maze.w - 1; cx += 1) {
        const px = cx * CELL + CELL / 2;
        const py = cy * CELL + CELL / 2;
        if (openCount(w.maze, cx, cy) < 1) continue;
        const dExit = Math.hypot(w.exit.x - px, w.exit.y - py);
        if (dExit < near0 || dExit > far0) continue;
        if (torchDistance(w, px, py) < 105) continue;
        if (wantSight && !seesPoint(w.maze, px, py, w.exit.x, w.exit.y)) continue;
        const cam = cameraAt(w, px, py);
        if (!framed(cam, px, py, 168)) continue;
        if (!framed(cam, w.exit.x, w.exit.y, 86)) continue;
        const path = routeCells(w.maze, cellOf(w), { x: cx, y: cy }, trapCells(w));
        const len = path.length;
        if (len === 0 || len > 36) continue;
        const gem = w.gems.find((g) => !g.taken && framed(cam, g.x, g.y, 40));
        const torch = w.torches.find((t) => framed(cam, t.x, t.y, 30) && Math.hypot(t.x - px, t.y - py) > 120);
        const warden = w.sentries.some((s) => s.route.some((c) => framed(cam, c.x * CELL + 32, c.y * CELL + 32, 54)));
        const score = len * 4 + Math.abs(dExit - 250) * 0.5 + (gem ? 0 : 110) + (torch ? 0 : 70) + (warden ? 0 : 55)
          + (wantSight ? 0 : 400);
        if (score < bestScore) {
          bestScore = score;
          best = { cell: { x: cx, y: cy }, torch };
        }
      }
    }
    return best;
  };

  // 1. The keylight.
  nav.setGoal({ x: world.keys[0].cx, y: world.keys[0].cy }, dryAvoid(world));
  runPilot(world, fx, (w) => {
    chalker(w, cellOf(w));
    return nav.step(w);
  }, 40, (w) => w.keysHeld >= w.keys.length);

  const keyT = world.time;

  // 2. Roam unexplored ground until the chart is half drawn, cone cast down the corridor ahead.
  runPilot(world, fx, (w) => {
    const here = cellOf(w);
    chalker(w, here);
    const goal = nav.goal();
    if (!goal || w.explored[goal.y * w.maze.w + goal.x]) {
      const next = nearestUnexplored(w, here, dryAvoid(w));
      if (next) nav.setGoal(next, dryAvoid(w));
    }
    return nav.step(w);
  }, 60, (w) => mapPercent(w) >= 45.5);
  const roamT = world.time;

  // 3. Take the mark a few cells short of the gate.
  staging = chooseStaging(world, 180, 360, true) || chooseStaging(world, 150, 460, true)
    || chooseStaging(world, 140, 480, false);
  const home = staging ? staging.cell : cellOf(world);
  if (staging) walkTo(world, fx, nav, home, 26, aimExit, dryAvoid(world));

  // 4. Settle the oil into its band; top up at a sconce only when it ran low.
  const stageT = world.time;
  const torch = (staging && staging.torch) || nearestTorchTo(world, world.player.x, world.player.y, 620);
  const oilAtStage = world.oil;
  if (world.oil < 56) topUpAtTorch(world, fx, nav, home, torch, 59, aimExit);
  const oilAfterTop = world.oil;
  holdOil(world, fx, aimExit, 57, 67, 20);

  world.shotDebug = { staging: home, keyT: +keyT.toFixed(1), roamT: +roamT.toFixed(1), stageT: +stageT.toFixed(1), oilAtStage: Math.round(oilAtStage), oilAfterTop: Math.round(oilAfterTop), oil: Math.round(world.oil), time: +world.time.toFixed(1), map: Math.round(mapPercent(world)), dExit: Math.round(Math.hypot(world.exit.x - world.player.x, world.exit.y - world.player.y)) };
  for (let i = 0; i < 16; i += 1) stepOnce(world, fx, idleAim(world, aimExit.x, aimExit.y));
}

/* ------------------------------------------------------------------------------ deep ---- */

// Level 5: one key in hand, then a staged corridor where the plate, its portcullis, an armed spike
// plate, a flask and the warden share the lantern pool while the oil falls to a quarter.
function stageDeep(world, fx) {
  const nav = createNavigator();
  const starts = cellOf(world);
  const traps = trapCells(world);
  for (const s of world.shortcuts) traps.add(`${s.ax},${s.ay}`);
  const chalker = makeChalker();
  const aimGate = { x: world.exit.x, y: world.exit.y };
  let staging = null;

  // A cell looking at an unopened portcullis, with a spike plate, a flask and a sconce in frame.
  const chooseStaging = (w, strict) => {
    let best = null;
    let bestScore = Infinity;
    for (const s of w.shortcuts) {
      if (s.open) continue;
      const px = s.ax * CELL + CELL / 2;
      const py = s.ay * CELL + CELL / 2;
      const pxB = s.bx * CELL + CELL / 2;
      const pyB = s.by * CELL + CELL / 2;
      for (let cy = 1; cy < w.maze.h - 1; cy += 1) {
        for (let cx = 1; cx < w.maze.w - 1; cx += 1) {
          const x = cx * CELL + CELL / 2;
          const y = cy * CELL + CELL / 2;
          if (Math.hypot(px - x, py - y) < 90 || Math.hypot(pxB - x, pyB - y) < 90) continue;
          if (torchDistance(w, x, y) < 105) continue;
          if (openCount(w.maze, cx, cy) < 1) continue;
          const cam = cameraAt(w, x, y);
          if (!framed(cam, x, y, 165)) continue;
          if (!framed(cam, px, py, 62) || !framed(cam, pxB, pyB, 62)) continue;
          const trap = w.traps.find((t) => t.armed && framed(cam, t.x, t.y, 48));
          const flask = untakenFlasks(w).find((f) => framed(cam, f.x, f.y, 48));
          const warden = w.sentries.some((se) => se.route.some((c) => framed(cam, c.x * CELL + 32, c.y * CELL + 32, 52)));
          if (strict && (!trap || !flask)) continue;
          if (!strict && !trap && !flask) continue;
          const path = routeCells(w.maze, cellOf(w), { x: cx, y: cy }, traps);
          if (path.length === 0 || path.length > 42) continue;
          const torch = nearestTorchTo(w, x, y, 260);
          const score = path.length * 4 + Math.hypot(px - x, py - y) * 0.2 + (warden ? 0 : 40) + (torch ? 0 : 60);
          if (score < bestScore) {
            bestScore = score;
            best = { cell: { x: cx, y: cy }, plate: { x: px, y: py }, torch };
          }
        }
      }
    }
    return best;
  };

  const key = world.keys
    .map((k, i) => ({ i, len: routeCells(world.maze, starts, { x: k.cx, y: k.cy }, traps).length || 9999 }))
    .sort((a, b) => a.len - b.len)[0];
  const keyObj = world.keys[key.i];

  // 1. Nearest keylight only, so one of the two stays on the chart.
  nav.setGoal({ x: keyObj.cx, y: keyObj.cy }, dryAvoid(world));
  runPilot(world, fx, (w) => {
    chalker(w, cellOf(w));
    return nav.step(w);
  }, 65, (w) => w.keysHeld >= 1);

  // 2. Roam a third of the vault, cone cast ahead so the chart fills fast.
  runPilot(world, fx, (w) => {
    const here = cellOf(w);
    chalker(w, here);
    const goal = nav.goal();
    if (!goal || w.explored[goal.y * w.maze.w + goal.x]) {
      const next = nearestUnexplored(w, here, dryAvoid(w));
      if (next) nav.setGoal(next, dryAvoid(w));
    }
    return nav.step(w);
  }, 70, (w) => mapPercent(w) >= 39);

  const roamT = world.time;

  // 3. Take the mark by the sealed portcullis.
  staging = chooseStaging(world, true) || chooseStaging(world, false);
  const home = staging ? staging.cell : cellOf(world);
  const plate = staging ? staging.plate : aimGate;
  if (staging) walkTo(world, fx, nav, home, 28, plate, dryAvoid(world));

  // 4. Oil into the quarter band, topping up at a sconce only when it ran low.
  const stageT = world.time;
  const torch = (staging && staging.torch) || nearestTorchTo(world, world.player.x, world.player.y, 700);
  const oilAtStage = world.oil;
  if (world.oil < 28) topUpAtTorch(world, fx, nav, home, torch, 32, plate);
  const oilAfterTop = world.oil;
  holdOil(world, fx, plate, 26, 32, 45);

  world.shotDebug = { staging: home, plate, roamT: +roamT.toFixed(1), stageT: +stageT.toFixed(1), oilAtStage: Math.round(oilAtStage), oilAfterTop: Math.round(oilAfterTop), oil: Math.round(world.oil), time: +world.time.toFixed(1), map: Math.round(mapPercent(world)) };
  for (let i = 0; i < 16; i += 1) stepOnce(world, fx, idleAim(world, plate.x, plate.y));
}

/* ------------------------------------------------------------------------------ stage ---- */

export function stageShot(name, seed = 7) {
  const scene = SCENES[name] || SCENES.cover;
  const world = makeWorld(scene.level, seed);
  const fx = new Effects(seed * 37 + scene.level * 11);
  const base = { world, fx, seed, scene: name };

  if (name === 'title') {
    const nav = createNavigator();
    nav.setGoal({ x: world.exit.cx, y: world.exit.cy }, trapCells(world));
    runPilot(world, fx, () => nav.step(world), 2, () => false);
    return {
      ...base, screen: 'title', unlocked: 5,
      bests: { 1: 31.4, 2: 58.2, 3: 71.6, 4: 92.8 },
      victory: null, toasts: [],
    };
  }

  if (name === 'win') {
    const nav = createNavigator();
    nav.setGoal({ x: world.exit.cx, y: world.exit.cy }, trapCells(world));
    runPilot(world, fx, (w) => nav.step(w, { x: w.exit.x, y: w.exit.y }), 120, (w) => w.status === 'complete');
    if (world.status === 'complete') {
      fx.burst(world.camera.x + FIELD.width / 2, world.camera.y + 330, 1.3);
      for (let i = 0; i < 46; i += 1) fx.update(world, STEP);
    }
    return { ...base, screen: world.status === 'complete' ? 'complete' : 'playing', victory: null, toasts: [] };
  }

  if (name === 'deep') stageDeep(world, fx);
  else stageCover(world, fx);
  return { ...base, screen: 'playing', victory: null, toasts: [] };
}

export function shotLevel(name) {
  return (SCENES[name] || SCENES.cover).level;
}
