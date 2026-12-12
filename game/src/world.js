// One run of the maze: the built level, the keeper, and every rule that changes the state. The
// clock runs up, the oil runs down, keys open the gate, flasks refill the lantern, spikes cost
// seconds. This module knows nothing about drawing or sound: it emits events for those.

import { BANDS, CELL, FIELD, HUD, LIGHT, OIL, WALL, bandIndexForLevel } from './config.js';

import { Rng, levelSeed } from './rng.js';
import { cellCenter, gateRectFor, makeMaze, placeContent } from './maze-gen.js';
import { levelRules, starsFor } from './levels.js';
import { createPlayer, placeChalk, updatePlayer } from './player.js';

export function makeWorld(level, seed) {
  const rules = levelRules(level);
  const mazeSeed = levelSeed(seed, rules.level);
  const rng = new Rng(mazeSeed);
  const maze = makeMaze(rules.w, rules.h, rng, rules.level <= 2 ? 0.30 : 0.24);
  const content = placeContent(maze, rng, rules);
  const band = BANDS[bandIndexForLevel(rules.level)];
  const player = createPlayer(content.start.x, content.start.y, CELL);
  const world = {
    level: rules.level,
    seed,
    rules,
    maze,
    band,
    bandIndex: bandIndexForLevel(rules.level),
    content,
    player,
    keys: content.keys.map((c) => ({ ...cellCenter(c.x, c.y), cx: c.x, cy: c.y, taken: false })),
    flasks: content.flasks.map((c) => ({ ...cellCenter(c.x, c.y), cx: c.x, cy: c.y, taken: false })),
    traps: content.traps.map((c) => {
      const pos = cellCenter(c.x, c.y);
      return { x: pos.x, y: pos.y, cx: c.x, cy: c.y, armed: true, rearmAt: 0, pulse: 0 };
    }),
    exit: {
      ...cellCenter(content.exit.x, content.exit.y),
      cx: content.exit.x,
      cy: content.exit.y,
    },
    gateRect: gateRectFor(content.exit, maze),
    gateOpen: false,
    gateAnim: 0,
    keysHeld: 0,
    chalk: [],
    explored: new Uint8Array(maze.w * maze.h),
    exploredCount: 0,
    seenExit: false,
    seenKeys: content.keys.map(() => false),
    time: 0,
    steps: 0,
    oil: OIL.max,
    stunFlash: 0,
    hazardFlash: 0,
    shake: 0,
    status: 'playing',
    stars: 0,
    completeTime: 0,
    result: null,
    events: [],
    camera: { x: 0, y: 0, shakeX: 0, shakeY: 0 },
    currentCell: { x: content.start.x, y: content.start.y },
    cueCooldown: 0,
    lightR: 0,
    coneR: 0,
    anim: 0,
    autoExplored: false,
  };
  world.events = [];
  world.emit = (type, data) => {
    world.events.push({ type, data });
  };
  world.queryWalls = (x, y, radius) => queryWalls(world, x, y, radius);
  buildColliders(world);
  world.gateOpen = world.keys.every((k) => k.taken);
  world.gateAnim = world.gateOpen ? 1 : 0;
  snapCamera(world);
  reveal(world);
  world.lightR = lightRadius(world);
  world.coneR = coneLength(world);
  return world;
}

/** Drop a chalk mark at a world point (the player may only mark what they stand near). */
export function chalkAt(world, x, y) {
  if (world.status !== 'playing') return false;
  const d = Math.hypot(x - world.player.x, y - world.player.y);
  if (d > 640) return false;
  placeChalk(world, x, y);
  return true;
}

/* ---------------------------------------------------------------- walls and collision ---- */

function buildColliders(world) {
  const maze = world.maze;
  const rects = [];
  const grid = new Map();
  const add = (x, y, w, h, gate = false) => {
    const rect = { x, y, w, h, gate, stamp: 0 };
    rects.push(rect);
    const g0 = Math.floor(x / CELL);
    const g1 = Math.floor((x + w) / CELL);
    const h0 = Math.floor(y / CELL);
    const h1 = Math.floor((y + h) / CELL);
    for (let gy = h0; gy <= h1; gy += 1) {
      for (let gx = g0; gx <= g1; gx += 1) {
        const key = `${gx},${gy}`;
        let list = grid.get(key);
        if (!list) {
          list = [];
          grid.set(key, list);
        }
        list.push(rect);
      }
    }
    return rect;
  };
  for (let cy = 0; cy < maze.h; cy += 1) {
    for (let cx = 0; cx < maze.w; cx += 1) {
      const mask = maze.cells[cy * maze.w + cx];
      const x = cx * CELL;
      const y = cy * CELL;
      if (mask & 1) add(x, y, CELL, WALL);
      if (mask & 8) add(x, y, WALL, CELL);
      if (cy === maze.h - 1 && mask & 4) add(x, y + CELL - WALL, CELL, WALL);
      if (cx === maze.w - 1 && mask & 2) add(x + CELL - WALL, y, WALL, CELL);
    }
  }
  const gate = world.gateRect;
  add(gate.x, gate.y, gate.w, gate.h, true);
  world.wallRects = rects;
  world.wallGrid = grid;
  world.queryId = 1;
}

function queryWalls(world, x, y, radius) {
  const grid = world.wallGrid;
  const g0 = Math.floor((x - radius) / CELL);
  const g1 = Math.floor((x + radius) / CELL);
  const h0 = Math.floor((y - radius) / CELL);
  const h1 = Math.floor((y + radius) / CELL);
  world.queryId += 1;
  const stamp = world.queryId;
  const out = [];
  for (let gy = h0; gy <= h1; gy += 1) {
    for (let gx = g0; gx <= g1; gx += 1) {
      const list = world.wallGrid.get(`${gx},${gy}`);
      if (!list) continue;
      for (let i = 0; i < list.length; i += 1) {
        const rect = list[i];
        if (rect.stamp === stamp) continue;
        rect.stamp = stamp;
        if (rect.gate && world.gateOpen) continue;
        out.push(rect);
      }
    }
  }
  return out;
}

/* ---------------------------------------------------------------------------- light ---- */

export function oilFraction(world) {
  return Math.max(0, Math.min(1, world.oil / OIL.max));
}

export function lightRadius(world) {
  const f = oilFraction(world);
  return LIGHT.radialMin + (LIGHT.radialMax - LIGHT.radialMin) * f;
}

export function coneLength(world) {
  const f = oilFraction(world);
  return LIGHT.coneMin + (LIGHT.coneMax - LIGHT.coneMin) * f;
}

export const MAX_LIGHT_RADIUS = LIGHT.radialMax;

/** True when a world point sits inside a wall block of the maze. */
function blockedAt(maze, x, y) {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  if (cx < 0 || cy < 0 || cx >= maze.w || cy >= maze.h) return true;
  const mask = maze.cells[cy * maze.w + cx];
  const lx = x - cx * CELL;
  const ly = y - cy * CELL;
  if ((mask & 1) !== 0 && ly < WALL) return true;
  if ((mask & 4) !== 0 && ly > CELL - WALL) return true;
  if ((mask & 8) !== 0 && lx < WALL) return true;
  if ((mask & 2) !== 0 && lx > CELL - WALL) return true;
  return false;
}

/** Does the lantern see through this line, or does a wall stop it? */
function lineOfSight(maze, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 7));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (blockedAt(maze, x0 + dx * t, y0 + dy * t)) return false;
  }
  return true;
}

/** Does the lantern see this point through open corridors? Used by the scene staging too. */
export function seesPoint(maze, x0, y0, x1, y1) {
  return lineOfSight(maze, x0, y0, x1, y1);
}

/** Reveal every cell the lantern can reach, and remember the exit and keys once seen. */
function reveal(world) {
  const player = world.player;
  const radial = lightRadius(world) + 22;
  const cone = coneLength(world) * 1.02;
  const cx = Math.floor(player.x / CELL);
  const cy = Math.floor(player.y / CELL);
  const span = Math.ceil(Math.max(radial, cone) / CELL) + 1;
  const oilF = oilFraction(world) * 0.5 + 0.5;
  for (let y = Math.max(0, cy - span); y <= Math.min(world.maze.h - 1, cy + span); y += 1) {
    for (let x = Math.max(0, cx - span); x <= Math.min(world.maze.w - 1, cx + span); x += 1) {
      const idx = y * world.maze.w + x;
      if (world.explored[idx]) continue;
      const center = cellCenter(x, y);
      const dx = center.x - player.x;
      const dy = center.y - player.y;
      const d = Math.hypot(dx, dy);
      let seen = d <= radial;
      if (!seen && d <= cone) {
        const delta = Math.abs(angleDiff(Math.atan2(dy, dx), player.aim));
        seen = delta <= LIGHT.coneHalf * (0.7 + 0.42 * oilF) && d <= cone;
      }
      if (!seen) continue;
      if (d > 30 && !lineOfSight(world.maze, player.x, player.y, center.x, center.y)) continue;
      world.explored[idx] = 1;
      world.exploredCount += 1;
    }
  }
  if (world.explored[world.exit.cy * world.maze.w + world.exit.cx]) world.seenExit = true;
  for (let i = 0; i < world.keys.length; i += 1) {
    const key = world.keys[i];
    if (world.explored[key.cy * world.maze.w + key.cx]) world.seenKeys[i] = true;
  }
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* ---------------------------------------------------------------------------- camera ---- */

function cameraTarget(world) {
  const mazeW = world.maze.w * CELL;
  const mazeH = world.maze.h * CELL;
  const p = world.player;
  const aimX = world.aimTarget ? world.aimTarget.x : p.x + Math.cos(p.aim) * 200;
  const aimY = world.aimTarget ? world.aimTarget.y : p.y + Math.sin(p.aim) * 200;
  let lx = (aimX - p.x) * 0.14;
  let ly = (aimY - p.y) * 0.14;
  const mag = Math.hypot(lx, ly);
  if (mag > 88) {
    lx = (lx / mag) * 88;
    ly = (ly / mag) * 88;
  }
  // The top bar is drawn over the field: the camera centres the keeper in the space below it and
  // stops the top row of the maze from sliding under the HUD.
  const top = HUD.barHeight;
  const viewH = FIELD.height - top;
  let tx = p.x - FIELD.width / 2 + lx;
  let ty = p.y - top - viewH / 2 + ly;
  if (mazeW < FIELD.width) tx = (mazeW - FIELD.width) / 2;
  else tx = Math.max(0, Math.min(mazeW - FIELD.width, tx));
  if (mazeH < viewH) ty = -top - (viewH - mazeH) / 2;
  else ty = Math.max(-top, Math.min(mazeH - FIELD.height, ty));
  return { x: tx, y: ty };
}

function snapCamera(world) {
  const target = cameraTarget(world);
  world.camera.x = target.x;
  world.camera.y = target.y;
}

function updateCamera(world, dt) {
  const target = cameraTarget(world);
  const k = 1 - Math.exp(-6.5 * dt);
  world.camera.x += (target.x - world.camera.x) * k;
  world.camera.y += (target.y - world.camera.y) * k;
  world.shake = Math.max(0, world.shake - dt * 26);
  const s = world.shake;
  if (s > 0.3) {
    world.camera.shakeX = Math.sin(world.anim * 71) * s;
    world.camera.shakeY = Math.cos(world.anim * 63) * s;
  } else {
    world.camera.shakeX = 0;
    world.camera.shakeY = 0;
  }
}

/* ------------------------------------------------------------------------------ step ---- */

export function worldStep(world, dt, input) {
  world.anim += dt;
  if (world.status !== 'playing') {
    updateCamera(world, dt);
    world.stunFlash = Math.max(0, world.stunFlash - dt);
    world.hazardFlash = Math.max(0, world.hazardFlash - dt * 2.2);
    world.lightR = lightRadius(world);
    world.coneR = coneLength(world);
    return;
  }

  world.time += dt;
  world.oil = Math.max(0, world.oil - world.rules.drain * dt);
  world.stunFlash = Math.max(0, world.stunFlash - dt * 1.6);
  world.hazardFlash = Math.max(0, world.hazardFlash - dt * 2.4);
  if (world.cueCooldown > 0) world.cueCooldown -= dt;

  world.aimTarget = { x: input.aimX, y: input.aimY };
  updatePlayer(world.player, world, input, dt);
  updateCamera(world, dt);
  world.lightR = lightRadius(world);
  world.coneR = coneLength(world);

  const p = world.player;
  const cellX = Math.floor(p.x / CELL);
  const cellY = Math.floor(p.y / CELL);
  world.currentCell = { x: cellX, y: cellY };

  // Pickups.
  for (let i = 0; i < world.keys.length; i += 1) {
    const key = world.keys[i];
    if (key.taken) continue;
    if (Math.hypot(p.x - key.x, p.y - key.y) < 27) {
      key.taken = true;
      world.keysHeld += 1;
      world.emit('key', { x: key.x, y: key.y, count: world.keysHeld });
    }
  }
  for (const flask of world.flasks) {
    if (flask.taken) continue;
    if (Math.hypot(p.x - flask.x, p.y - flask.y) < 26) {
      flask.taken = true;
      world.oil = Math.min(OIL.max, world.oil + OIL.flask);
      world.emit('flask', { x: flask.x, y: flask.y, oil: world.oil });
    }
  }

  // The gate opens when the last key turns.
  if (!world.gateOpen && world.keysHeld >= world.keys.length) {
    world.gateOpen = true;
    world.gateAnim = 0.001;
    world.shake = 9;
    world.emit('gate', { x: world.exit.x, y: world.exit.y });
  }
  if (world.gateOpen && world.gateAnim < 1) {
    world.gateAnim = Math.min(1, world.gateAnim + dt * 1.5);
  }

  // Spikes re-arm on a timer, so doubling back keeps costing.
  for (const trap of world.traps) {
    if (!trap.armed) {
      // Re-arms only once the keeper has stepped off the plate, never under their feet.
      if (world.time >= trap.rearmAt && Math.hypot(p.x - trap.x, p.y - trap.y) > 46) trap.armed = true;
      continue;
    }
    if (Math.hypot(p.x - trap.x, p.y - trap.y) < 19) {
      const dx = p.x - trap.x;
      const dy = p.y - trap.y;
      const d = Math.hypot(dx, dy) || 1;
      trap.armed = false;
      trap.pulse = 1;
      world.time += OIL.spikePenalty;
      // Re-arm only after the penalty has landed, so the keeper can cross the plate on the way back.
      trap.rearmAt = world.time + 2.5;
      p.stun = 0.42;
      p.vx = (dx / d) * 330;
      p.vy = (dy / d) * 330;
      world.stunFlash = 1;
      world.hazardFlash = 1;
      world.shake = 13;
      world.emit('trap', { x: trap.x, y: trap.y });
    }
  }
  for (const trap of world.traps) trap.pulse = Math.max(0, trap.pulse - dt * 1.8);

  reveal(world);

  // A cold draft from a dead end with nothing in it: a cue you can feel before you see it.
  if (world.cueCooldown <= 0) {
    const ends = world.maze.cells[cellY * world.maze.w + cellX];
    const isDeadEnd = countOpen(ends) === 1;
    if (isDeadEnd && !isExitCell(world, cellX, cellY) && !itemInCell(world, cellX, cellY)) {
      world.cueCooldown = 7;
      world.emit('deadend', { x: p.x, y: p.y });
    }
  }

  // The win: through the open gate, into the arch.
  if (world.gateOpen && cellX === world.exit.cx && cellY === world.exit.cy) {
    if (Math.hypot(p.x - world.exit.x, p.y - world.exit.y) < 30) complete(world);
  }
}

function countOpen(mask) {
  let n = 0;
  if ((mask & 1) === 0) n += 1;
  if ((mask & 2) === 0) n += 1;
  if ((mask & 4) === 0) n += 1;
  if ((mask & 8) === 0) n += 1;
  return n;
}

function isExitCell(world, x, y) {
  return world.exit.cx === x && world.exit.cy === y;
}

function itemInCell(world, x, y) {
  for (const key of world.keys) if (!key.taken && key.cx === x && key.cy === y) return true;
  for (const flask of world.flasks) if (!flask.taken && flask.cx === x && flask.cy === y) return true;
  return false;
}

function complete(world) {
  if (world.status !== 'playing') return;
  world.status = 'complete';
  world.completeTime = world.time;
  world.stars = starsFor(world.time, world.rules.par);
  world.result = {
    time: world.time,
    steps: world.steps,
    oil: world.oil,
    stars: world.stars,
    level: world.level,
  };
  world.shake = 5;
  world.emit('win', { level: world.level, time: world.time, stars: world.stars });
}

export function emit(world, type, data) {
  world.emit(type, data);
}
