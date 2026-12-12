// Deterministic screenshot scenes. Each one builds a real world and plays the real rules forward
// with an autopilot that walks the maze by BFS, so HUD numbers, oil, steps and the fog-of-war map
// are genuine consequences of the run. Same seed and scene always give the same frame.

import { CELL, FIELD, STEP } from './config.js';
import { Effects } from './particles.js';
import { makeWorld, seesPoint, worldStep } from './world.js';

const SCENES = {
  cover: { level: 2 },
  deep: { level: 5 },
  title: { level: 2 },
  win: { level: 1 },
};

function cellOf(world) {
  return {
    x: Math.floor(world.player.x / CELL),
    y: Math.floor(world.player.y / CELL),
  };
}

function mapPercent(world) {
  return (world.exploredCount / (world.maze.w * world.maze.h)) * 100;
}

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

/** The nearest cell the lantern has not drawn yet, by real corridor distance. */
function nearestUnexplored(world, from) {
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
    if (!world.explored[at] && dist[at] < bestD && dist[at] > 0) {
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
      const ni = ny * maze.w + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[at] + 1;
      queue[tail++] = ni;
    }
  }
  return best;
}

/** Every spike plate: the pilot steps around them, so its clock is honest and the traps stay armed. */
function trapCells(world) {
  const avoid = new Set();
  for (const trap of world.traps) avoid.add(`${trap.cx},${trap.cy}`);
  return avoid;
}

/**
 * Walks to one fixed goal and re-plans whenever it enters a new cell, so a route that crosses its
 * own tail never makes the pilot dither between two targets.
 */
function createNavigator() {
  let goal = null;
  let avoid = null;
  let path = [];
  let idx = 0;
  let lastCell = -1;

  const plan = (world, here) => {
    const cellKey = here.y * world.maze.w + here.x;
    if (cellKey === lastCell && path.length > 0) return;
    lastCell = cellKey;
    path = routeCells(world.maze, here, goal, avoid);
    if (path.length === 0) path = routeCells(world.maze, here, goal, null);
    idx = Math.min(1, Math.max(0, path.length - 1));
  };

  return {
    setGoal(cell, blocked = null) {
      goal = { x: cell.x, y: cell.y };
      avoid = blocked;
      path = [];
      lastCell = -1;
    },
    goal() {
      return goal;
    },
    pathLength() {
      return path.length;
    },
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
      return { x: (dx / d) * reach, y: (dy / d) * reach, dash: false, aimX: aim.x, aimY: aim.y };
    },
  };
}

function idleAim(world, x, y) {
  return { x: 0, y: 0, dash: false, aimX: x, aimY: y };
}

/** A slow turn of the lantern while the keeper waits: this is how the fog of war fills. */
function sweepAim(world, angle) {
  const p = world.player;
  return {
    x: 0,
    y: 0,
    dash: false,
    aimX: p.x + Math.cos(angle) * 260,
    aimY: p.y + Math.sin(angle) * 260,
  };
}

function onScreen(world, x, y, margin = 56) {
  const px = x - world.camera.x;
  const py = y - world.camera.y;
  return px > margin && px < FIELD.width - margin && py > 104 && py < FIELD.height - 56;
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

function untakenFlasks(world) {
  return world.flasks.filter((f) => !f.taken);
}

function visibleTrap(world) {
  for (const trap of world.traps) {
    if (trap.armed && onScreen(world, trap.x, trap.y, 44) && exploredAt(world, trap.x, trap.y)) return trap;
  }
  return null;
}

function visibleFlask(world) {
  for (const flask of untakenFlasks(world)) {
    if (onScreen(world, flask.x, flask.y, 44) && exploredAt(world, flask.x, flask.y)) return flask;
  }
  return null;
}

function exploredAt(world, x, y) {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  return Boolean(world.explored[cy * world.maze.w + cx]);
}

/* ----------------------------------------------------------------------------- cover ---- */

// Level 2: one key, one exit. Walk to the key, walk to the gate mouth, then hold there and turn
// the lantern until the clock and the oil sit in their bands and the map is over half drawn.
function stageCover(world, fx) {
  const nav = createNavigator();
  const key = world.keys[0];
  const exitCell = { x: world.exit.cx, y: world.exit.cy };
  let phase = 'key';
  let gateCell = null;
  let sweep = 0;
  nav.setGoal({ x: key.cx, y: key.cy }, trapCells(world));

  runPilot(world, fx, (w) => {
    const here = cellOf(w);
    if (phase === 'key') {
      if (w.keysHeld < w.keys.length) return nav.step(w);
      phase = 'gate';
      const full = routeCells(w.maze, here, exitCell, null);
      // Stand off the arch so the gate, the cone and the keeper all compose in the frame.
      gateCell = full[Math.max(0, full.length - 3)] || exitCell;
      for (let i = full.length - 2; i >= 0; i -= 1) {
        const c = full[i];
        const d = Math.hypot(w.exit.x - (c.x * CELL + CELL / 2), w.exit.y - (c.y * CELL + CELL / 2));
        if (d >= 280) {
          gateCell = c;
          break;
        }
      }
      nav.setGoal(gateCell, trapCells(w));
    }
    const atGate = here.x === gateCell.x && here.y === gateCell.y;
    const goal = nav.goal();
    const onGate = goal && goal.x === gateCell.x && goal.y === gateCell.y;
    // Half the chart is drawn by walking, not by waiting: detour to the nearest dark cell until
    // the map reads over 40%, then take the gate mouth and let the oil burn into its band.
    if (mapPercent(w) < 46) {
      const goalSpent = goal && !onGate && w.explored[goal.y * w.maze.w + goal.x];
      if (!goal || onGate || goalSpent) {
        const next = nearestUnexplored(w, here);
        if (next) nav.setGoal(next, trapCells(w));
        else nav.setGoal(gateCell, trapCells(w));
      }
    } else if (!onGate) {
      nav.setGoal(gateCell, trapCells(w));
    }
    if (atGate && mapPercent(w) >= 44) {
      if (mapPercent(w) < 45) {
        sweep += STEP * 1.15;
        return sweepAim(w, sweep);
      }
      return idleAim(w, w.exit.x, w.exit.y - 6);
    }
    return nav.step(w, Math.hypot(w.exit.x - w.player.x, w.exit.y - w.player.y) < 620
      ? { x: w.exit.x, y: w.exit.y - 4 }
      : null);
  }, 100, (w) => {
    if (w.status !== 'playing') return true;
    if (phase !== 'gate' || !gateCell) return false;
    const here = cellOf(w);
    if (here.x !== gateCell.x || here.y !== gateCell.y) return false;
    const d = Math.hypot(w.exit.x - w.player.x, w.exit.y - w.player.y);
    const pct = mapPercent(w);
    return (
      w.keysHeld >= w.keys.length
      && w.gateOpen
      && d > 200
      && d < 500
      && onScreen(w, w.exit.x, w.exit.y, 70)
      && w.exit.x - w.camera.x < 980
      && w.oil <= 70
      && w.oil >= 55
      && pct >= 45
      && pct <= 61
      && w.time < 88
    );
  });

  // Face the arch last, so the cone runs down the corridor toward it in the frame.
  for (let i = 0; i < 24; i += 1) {
    worldStep(world, STEP, idleAim(world, world.exit.x, world.exit.y - 6));
    fx.update(world, STEP);
    drainEvents(world, fx);
  }
}

/* ------------------------------------------------------------------------------ deep ---- */

// Level 5: take one key, then stand off a flask with a spike plate in the same pool of light and
// let the oil burn to a quarter, so the small radius and both hazards read in one frame.
function stageDeep(world, fx) {
  const nav = createNavigator();
  const starts = cellOf(world);
  const traps = trapCells(world);
  const keyIndex = world.keys
    .map((k, i) => ({ i, len: routeCells(world.maze, starts, { x: k.cx, y: k.cy }, traps).length || 9999 }))
    .sort((a, b) => a.len - b.len)[0].i;
  const key = world.keys[keyIndex];
  nav.setGoal({ x: key.cx, y: key.cy }, traps);
  let phase = 'key';
  let staging = null;
  let sweep = 0;

  // A staging cell with an untaken flask and an armed spike plate in one direction and one pool of
  // light, close enough that both sit inside the camera frame together.
  const chooseStaging = (w) => {
    const here = cellOf(w);
    let best = null;
    let bestScore = Infinity;
    for (let cy = 0; cy < w.maze.h; cy += 1) {
      for (let cx = 0; cx < w.maze.w; cx += 1) {
        if (`${cx},${cy}` === `${key.cx},${key.cy}`) continue;
        const px = cx * CELL + CELL / 2;
        const py = cy * CELL + CELL / 2;
        let flask = null;
        let fd = Infinity;
        for (const f of untakenFlasks(w)) {
          const d = Math.hypot(f.x - px, f.y - py);
          if (d < 300 && d > 80 && d < fd) {
            fd = d;
            flask = f;
          }
        }
        if (!flask || !seesPoint(w.maze, px, py, flask.x, flask.y)) continue;
        let trap = null;
        let td = Infinity;
        for (const t of w.traps) {
          if (!t.armed) continue;
          const d = Math.hypot(t.x - px, t.y - py);
          if (d < 400 && d > 45 && d < td) {
            td = d;
            trap = t;
          }
        }
        if (!trap) continue;
        const a = Math.atan2(flask.y - py, flask.x - px);
        const b = Math.atan2(trap.y - py, trap.x - px);
        let spread = Math.abs(a - b);
        if (spread > Math.PI) spread = Math.PI * 2 - spread;
        if (spread > 3.2) continue;
        const route = routeCells(w.maze, here, { x: cx, y: cy }, traps)
          .concat([]);
        const open = route.length > 0 ? route : routeCells(w.maze, here, { x: cx, y: cy }, null);
        if (open.length === 0 || open.length > 40) continue;
        // Keep the keeper away from the frame edges and the HUD corners.
        const edge = (cx < 9 || cx > w.maze.w - 10 ? 26 : 0) + (cy < 3 || cy > w.maze.h - 4 ? 8 : 0);
        const score = open.length + Math.max(fd, td) / 45 + spread * 4 + edge;
        if (score < bestScore) {
          bestScore = score;
          best = { cell: { x: cx, y: cy }, flask, trap };
        }
      }
    }
    return best;
  };

  runPilot(world, fx, (w) => {
    if (phase === 'key') {
      if (w.keysHeld >= 1) {
        phase = 'stage';
        staging = chooseStaging(w);
        nav.setGoal(staging ? staging.cell : { x: w.exit.cx, y: w.exit.cy }, traps);
      } else {
        return nav.step(w);
      }
    }
    const here = cellOf(w);
    const g = nav.goal();
    if (g && here.x === g.x && here.y === g.y) {
      if (mapPercent(w) < 36) {
        sweep += STEP * 1.25;
        return sweepAim(w, sweep);
      }
      const flask = staging ? staging.flask : visibleFlask(w);
      const trap = staging ? staging.trap : visibleTrap(w);
      if (flask && trap) {
        const fd = Math.hypot(flask.x - w.player.x, flask.y - w.player.y);
        const td = Math.hypot(trap.x - w.player.x, trap.y - w.player.y);
        return idleAim(w, flask.x, flask.y);
      }
      return idleAim(w, w.exit.x, w.exit.y);
    }
    return nav.step(w);
  }, 130, (w) => {
    if (w.status !== 'playing') return true;
    if (w.keysHeld < 1 || phase !== 'stage') return false;
    const here = cellOf(w);
    const g = nav.goal();
    if (!g || here.x !== g.x || here.y !== g.y) return false;
    const pct = mapPercent(w);
    return (
      w.oil <= 34
      && w.oil >= 25
      && visibleFlask(w)
      && visibleTrap(w)
      && pct >= 34
      && w.time < 150
    );
  });

  // Aim between the flask and the plate so both sit in the light.
  const flask = visibleFlask(world);
  const trap = visibleTrap(world);
  let aim = flask ? { x: flask.x, y: flask.y } : { x: world.exit.x, y: world.exit.y };
  if (trap && flask) aim = { x: (trap.x + flask.x) / 2, y: (trap.y + flask.y) / 2 };
  else if (trap) aim = { x: trap.x, y: trap.y };
  for (let i = 0; i < 20; i += 1) {
    worldStep(world, STEP, idleAim(world, aim.x, aim.y));
    fx.update(world, STEP);
    drainEvents(world, fx);
  }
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
    runPilot(world, fx, (w) => nav.step(w), 2, () => false);
    return {
      ...base,
      screen: 'title',
      unlocked: 4,
      bests: { 1: 31.4, 2: 58.2, 3: 71.6 },
      victory: null,
    };
  }

  if (name === 'win') {
    const nav = createNavigator();
    nav.setGoal({ x: world.exit.cx, y: world.exit.cy }, trapCells(world));
    runPilot(world, fx, (w) => nav.step(w, { x: w.exit.x, y: w.exit.y }), 90, (w) => w.status === 'complete');
    if (world.status === 'complete') {
      fx.burst(world.camera.x + FIELD.width / 2, world.camera.y + 330, 1.3);
      for (let i = 0; i < 46; i += 1) fx.update(world, STEP);
    }
    return { ...base, screen: world.status === 'complete' ? 'complete' : 'playing', victory: null };
  }

  if (name === 'deep') {
    stageDeep(world, fx);
  } else {
    stageCover(world, fx);
  }
  return { ...base, screen: 'playing', victory: null };
}

export function shotLevel(name) {
  return (SCENES[name] || SCENES.cover).level;
}
