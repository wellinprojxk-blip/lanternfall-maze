// One run of the maze: the built level, the keeper, and every rule that changes state. The clock
// runs up, oil runs down, gems score, torches refill, chests pay out, plates lift portcullises,
// ghost wardens hunt the corridors. No drawing or sound lives here: it emits events instead.

import { BANDS, CELL, FIELD, HUD, LIGHT, OIL, SCORE, SENTRY, TORCH, GEM_PICK, WALL, bandIndexForLevel } from './config.js';
import { Rng, levelSeed } from './rng.js';
import { cellCenter, gateRectFor, makeMaze, placeContent } from './maze-gen.js';
import { levelRules, starsFor } from './levels.js';
import { createPlayer, placeChalk, updatePlayer } from './player.js';

export function makeWorld(level, seed) {
  const rules = levelRules(level);
  const rng = new Rng(levelSeed(seed, rules.level));
  const maze = makeMaze(rules.w, rules.h, rng, rules.level <= 2 ? 0.30 : 0.24);
  const content = placeContent(maze, rng, rules);
  const player = createPlayer(content.start.x, content.start.y, CELL);
  const world = {
    level: rules.level, seed, rules, maze, band: BANDS[bandIndexForLevel(rules.level)],
    bandIndex: bandIndexForLevel(rules.level), content, player,
    keys: content.keys.map((c) => ({ ...cellCenter(c.x, c.y), cx: c.x, cy: c.y, taken: false })),
    flasks: content.flasks.map((c) => ({ ...cellCenter(c.x, c.y), cx: c.x, cy: c.y, taken: false })),
    gems: content.gems.map((c, i) => ({ ...cellCenter(c.x, c.y), cx: c.x, cy: c.y, taken: false, phase: i * 1.7 })),
    chests: content.chests.map((c, i) => ({ ...cellCenter(c.x, c.y), cx: c.x, cy: c.y, opened: false, phase: i })),
    torches: content.torches.map((t, i) => ({ ...t, phase: i * 2.3 })),
    traps: content.traps.map((c) => {
      const pos = cellCenter(c.x, c.y);
      return { x: pos.x, y: pos.y, cx: c.x, cy: c.y, armed: true, rearmAt: 0, pulse: 0 };
    }),
    shortcuts: content.shortcuts.map((s) => ({ ...s })),
    sentries: content.wardens.map((w, i) => {
      const route = w.route && w.route.length ? w.route : [{ x: content.start.x, y: content.start.y }];
      const at = route[Math.min(route.length - 1, w.phase || 0)];
      const pos = cellCenter(at.x, at.y);
      return { x: pos.x, y: pos.y, route, seg: 0, dir: 1, vx: 0, vy: 0, trail: [], cool: 0, bob: i * 1.9 };
    }),
    exit: { ...cellCenter(content.exit.x, content.exit.y), cx: content.exit.x, cy: content.exit.y },
    gateRect: gateRectFor(content.exit, maze),
    gateOpen: false, gateAnim: 0, keysHeld: 0, chalk: [],
    explored: new Uint8Array(maze.w * maze.h), exploredCount: 0,
    seenExit: false, seenKeys: content.keys.map(() => false),
    time: 0, steps: 0, oil: OIL.max, stunFlash: 0, hazardFlash: 0, shake: 0,
    status: 'playing', stars: 0, completeTime: 0, result: null,
    score: 0, gemsTaken: 0, chestsOpened: 0, damageTaken: 0, combo: 0, comboTimer: 0,
    plateFlash: 0, layerVersion: 0,
    events: [], camera: { x: 0, y: 0, shakeX: 0, shakeY: 0 },
    currentCell: { x: content.start.x, y: content.start.y },
    cueCooldown: 0, lightR: 0, coneR: 0, anim: 0, autoExplored: false,
  };
  world.emit = (type, data) => world.events.push({ type, data });
  world.queryWalls = (x, y, radius) => queryWalls(world, x, y, radius);
  world.objective = objectiveFor(world);
  buildColliders(world);
  world.gateOpen = world.keys.every((k) => k.taken);
  world.gateAnim = world.gateOpen ? 1 : 0;
  snapCamera(world);
  reveal(world);
  world.lightR = lightRadius(world);
  world.coneR = coneLength(world);
  return world;
}

export function chalkAt(world, x, y) {
  if (world.status !== 'playing') return false;
  if (Math.hypot(x - world.player.x, y - world.player.y) > 640) return false;
  placeChalk(world, x, y);
  return true;
}

export function objectiveFor(world) {
  const left = world.keys.length - world.keysHeld;
  if (left > 0) return `Find ${left} keylight${left > 1 ? 's' : ''}`;
  if (!world.gateOpen) return 'Lift the mint gate';
  return 'Reach the mint arch';
}

export function objectiveNote(world) {
  if (world.keysHeld < world.keys.length) {
    return `gems ${world.gemsTaken}/${world.gems.length} · chests ${world.chestsOpened}/${world.chests.length}`;
  }
  return world.gateOpen ? 'The gate is open — run' : 'The gate lifts';
}

/* ---------------------------------------------------------------- walls and collision ---- */

function buildColliders(world) {
  const maze = world.maze;
  const rects = [];
  const grid = new Map();
  const add = (x, y, w, h, extra = {}) => {
    const rect = { x, y, w, h, stamp: 0, ...extra };
    rects.push(rect);
    for (let gy = Math.floor(y / CELL); gy <= Math.floor((y + h) / CELL); gy += 1) {
      for (let gx = Math.floor(x / CELL); gx <= Math.floor((x + w) / CELL); gx += 1) {
        const key = `${gx},${gy}`;
        let list = grid.get(key);
        if (!list) grid.set(key, (list = []));
        list.push(rect);
      }
    }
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
  add(gate.x, gate.y, gate.w, gate.h, { gate: true });
  for (const s of world.shortcuts) {
    if (s.bit === 2) add((s.ax + 1) * CELL - 6, s.ay * CELL + WALL, 12, CELL - WALL * 2, { port: s });
    else add(s.ax * CELL + WALL, (s.ay + 1) * CELL - 6, CELL - WALL * 2, 12, { port: s });
  }
  world.wallRects = rects;
  world.wallGrid = grid;
  world.queryId = 1;
}

function queryWalls(world, x, y, radius) {
  const grid = world.wallGrid;
  world.queryId += 1;
  const stamp = world.queryId;
  const out = [];
  for (let gy = Math.floor((y - radius) / CELL); gy <= Math.floor((y + radius) / CELL); gy += 1) {
    for (let gx = Math.floor((x - radius) / CELL); gx <= Math.floor((x + radius) / CELL); gx += 1) {
      const list = grid.get(`${gx},${gy}`);
      if (!list) continue;
      for (const rect of list) {
        if (rect.stamp === stamp) continue;
        rect.stamp = stamp;
        if (rect.gate && world.gateOpen) continue;
        if (rect.port && rect.port.open) continue;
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

function blockedAt(maze, x, y) {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  if (cx < 0 || cy < 0 || cx >= maze.w || cy >= maze.h) return true;
  const mask = maze.cells[cy * maze.w + cx];
  const lx = x - cx * CELL;
  const ly = y - cy * CELL;
  return ((mask & 1) && ly < WALL) || ((mask & 4) && ly > CELL - WALL)
    || ((mask & 8) && lx < WALL) || ((mask & 2) && lx > CELL - WALL);
}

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

export function seesPoint(maze, x0, y0, x1, y1) {
  return lineOfSight(maze, x0, y0, x1, y1);
}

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
  world.keys.forEach((key, i) => {
    if (world.explored[key.cy * world.maze.w + key.cx]) world.seenKeys[i] = true;
  });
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
  world.camera.shakeX = s > 0.3 ? Math.sin(world.anim * 71) * s : 0;
  world.camera.shakeY = s > 0.3 ? Math.cos(world.anim * 63) * s : 0;
}

/* ------------------------------------------------------------------------------ step ---- */

function carveShortcut(world, s) {
  const maze = world.maze;
  const a = s.ay * maze.w + s.ax;
  const opposite = s.bit === 2 ? 8 : 1;
  maze.cells[a] &= ~s.bit;
  maze.cells[(s.ay + (s.bit === 4 ? 1 : 0)) * maze.w + s.ax + (s.bit === 2 ? 1 : 0)] &= ~opposite;
  s.open = true;
  world.layerVersion += 1;
  buildColliders(world);
}

function moveSentries(world, dt) {
  for (const s of world.sentries) {
    if (s.cool > 0) s.cool -= dt;
    const route = s.route;
    if (route.length > 1) {
      let target = route[s.seg + s.dir];
      if (!target) {
        s.dir *= -1;
        s.seg += s.dir;
        target = route[s.seg] || route[0];
      }
      const tx = target.x * CELL + CELL / 2;
      const ty = target.y * CELL + CELL / 2;
      const dx = tx - s.x;
      const dy = ty - s.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = SENTRY.speed * dt;
      s.vx = (dx / d) * SENTRY.speed;
      s.vy = (dy / d) * SENTRY.speed;
      if (d <= step + 0.5) {
        s.x = tx;
        s.y = ty;
        s.seg += s.dir;
        if (s.seg <= 0) {
          s.seg = 0;
          s.dir = 1;
        } else if (s.seg >= route.length - 1) {
          s.seg = route.length - 1;
          s.dir = -1;
        }
      } else {
        s.x += Math.cos(Math.atan2(dy, dx)) * step;
        s.y += Math.sin(Math.atan2(dy, dx)) * step;
      }
    }
    s.bob += dt * 2.2;
    if (s.trail.length === 0 || Math.hypot(s.x - s.trail[0].x, s.y - s.trail[0].y) > 7) {
      s.trail.unshift({ x: s.x, y: s.y, a: 1 });
      if (s.trail.length > 14) s.trail.pop();
    }
    for (const t of s.trail) t.a *= 1 - dt * 1.6;
  }
}

export function worldStep(world, dt, input) {
  world.anim += dt;
  if (world.status !== 'playing') {
    updateCamera(world, dt);
    world.stunFlash = Math.max(0, world.stunFlash - dt);
    world.hazardFlash = Math.max(0, world.hazardFlash - dt * 2.2);
    world.lightR = lightRadius(world);
    world.coneR = coneLength(world);
    world.plateFlash = Math.max(0, world.plateFlash - dt);
    return;
  }
  world.time += dt;
  world.oil = Math.max(0, world.oil - world.rules.drain * dt);
  world.stunFlash = Math.max(0, world.stunFlash - dt * 1.6);
  world.hazardFlash = Math.max(0, world.hazardFlash - dt * 2.4);
  world.plateFlash = Math.max(0, world.plateFlash - dt);
  if (world.cueCooldown > 0) world.cueCooldown -= dt;
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }

  world.aimTarget = { x: input.aimX, y: input.aimY };
  updatePlayer(world.player, world, input, dt);
  updateCamera(world, dt);
  world.lightR = lightRadius(world);
  world.coneR = coneLength(world);
  const p = world.player;
  const cellX = Math.floor(p.x / CELL);
  const cellY = Math.floor(p.y / CELL);
  world.currentCell = { x: cellX, y: cellY };

  // Torch sconces slowly feed the lantern: standing in the warm pool buys time.
  for (const torch of world.torches) {
    if (world.oil >= OIL.max) break;
    if (Math.hypot(p.x - torch.x, p.y - torch.y) < TORCH.reach) {
      world.oil = Math.min(OIL.max, world.oil + TORCH.refill * dt);
    }
  }

  // Keys.
  for (const key of world.keys) {
    if (key.taken || Math.hypot(p.x - key.x, p.y - key.y) >= 28) continue;
    key.taken = true;
    world.keysHeld += 1;
    world.score += SCORE.key;
    world.emit('key', { x: key.x, y: key.y, count: world.keysHeld });
  }
  // Flasks.
  for (const flask of world.flasks) {
    if (flask.taken || Math.hypot(p.x - flask.x, p.y - flask.y) >= 26) continue;
    flask.taken = true;
    world.oil = Math.min(OIL.max, world.oil + OIL.flask);
    world.emit('flask', { x: flask.x, y: flask.y, oil: world.oil });
  }
  // Gems: a quick chain of pickups builds a combo multiplier.
  for (const gem of world.gems) {
    if (gem.taken || Math.hypot(p.x - gem.x, p.y - gem.y) >= GEM_PICK) continue;
    gem.taken = true;
    world.gemsTaken += 1;
    world.combo = world.comboTimer > 0 ? Math.min(SCORE.comboMax, world.combo + 1) : 1;
    world.comboTimer = SCORE.comboWindow;
    world.score += SCORE.gem * Math.max(1, world.combo);
    world.emit('gem', { x: gem.x, y: gem.y, combo: world.combo });
  }
  // Chests: score and a splash of oil.
  for (const chest of world.chests) {
    if (chest.opened || Math.hypot(p.x - chest.x, p.y - chest.y) >= 32) continue;
    chest.opened = true;
    world.chestsOpened += 1;
    world.oil = Math.min(OIL.max, world.oil + 16);
    world.score += SCORE.chest;
    world.emit('chest', { x: chest.x, y: chest.y, count: world.chestsOpened });
  }
  // Pressure plates raise their portcullis for good.
  for (const s of world.shortcuts) {
    if (s.open) continue;
    const px = s.ax * CELL + CELL / 2;
    const py = s.ay * CELL + CELL / 2;
    if (Math.hypot(p.x - px, p.y - py) >= 27) continue;
    carveShortcut(world, s);
    world.score += SCORE.plate;
    world.plateFlash = 1;
    world.shake = 6;
    world.emit('plate', { x: px, y: py });
  }

  moveSentries(world, dt);
  for (const s of world.sentries) {
    if (s.cool > 0) continue;
    if (Math.hypot(p.x - s.x, p.y - s.y) >= SENTRY.radius) continue;
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    s.cool = SENTRY.cool;
    world.time += SENTRY.penalty;
    world.damageTaken += 1;
    p.stun = 0.5;
    p.vx = (dx / d) * SENTRY.knock;
    p.vy = (dy / d) * SENTRY.knock;
    world.stunFlash = 1;
    world.hazardFlash = 1;
    world.shake = 14;
    world.emit('warden', { x: s.x, y: s.y });
  }

  if (!world.gateOpen && world.keysHeld >= world.keys.length) {
    world.gateOpen = true;
    world.gateAnim = 0.001;
    world.shake = 9;
    world.emit('gate', { x: world.exit.x, y: world.exit.y });
  }
  if (world.gateOpen && world.gateAnim < 1) world.gateAnim = Math.min(1, world.gateAnim + dt * 1.5);

  for (const trap of world.traps) {
    if (!trap.armed) {
      if (world.time >= trap.rearmAt && Math.hypot(p.x - trap.x, p.y - trap.y) > 46) trap.armed = true;
      continue;
    }
    if (Math.hypot(p.x - trap.x, p.y - trap.y) >= 19) continue;
    const dx = p.x - trap.x;
    const dy = p.y - trap.y;
    const d = Math.hypot(dx, dy) || 1;
    trap.armed = false;
    trap.pulse = 1;
    world.time += OIL.spikePenalty;
    trap.rearmAt = world.time + 2.5;
    p.stun = 0.42;
    p.vx = (dx / d) * 330;
    p.vy = (dy / d) * 330;
    world.stunFlash = 1;
    world.hazardFlash = 1;
    world.damageTaken += 1;
    world.shake = 13;
    world.emit('trap', { x: trap.x, y: trap.y });
  }
  for (const trap of world.traps) trap.pulse = Math.max(0, trap.pulse - dt * 1.8);

  reveal(world);
  world.objective = objectiveFor(world);

  if (world.cueCooldown <= 0) {
    const mask = world.maze.cells[cellY * world.maze.w + cellX];
    if (countOpen(mask) === 1 && !isExitCell(world, cellX, cellY) && !itemInCell(world, cellX, cellY)) {
      world.cueCooldown = 7;
      world.emit('deadend', { x: p.x, y: p.y });
    }
  }

  if (world.gateOpen && cellX === world.exit.cx && cellY === world.exit.cy) {
    if (Math.hypot(p.x - world.exit.x, p.y - world.exit.y) < 30) complete(world);
  }
}

function countOpen(mask) {
  return 4 - ((mask & 1 ? 1 : 0) + (mask & 2 ? 1 : 0) + (mask & 4 ? 1 : 0) + (mask & 8 ? 1 : 0));
}

function isExitCell(world, x, y) {
  return world.exit.cx === x && world.exit.cy === y;
}

function itemInCell(world, x, y) {
  return world.keys.some((k) => !k.taken && k.cx === x && k.cy === y)
    || world.flasks.some((f) => !f.taken && f.cx === x && f.cy === y)
    || world.gems.some((g) => !g.taken && g.cx === x && g.cy === y)
    || world.chests.some((c) => !c.opened && c.cx === x && c.cy === y);
}

function complete(world) {
  if (world.status !== 'playing') return;
  const timeBonus = Math.max(0, Math.round(world.rules.par * 1.6 - world.time)) * SCORE.timePerSec;
  const noDamage = world.damageTaken === 0 ? SCORE.noDamage : 0;
  const oilBonus = Math.round(world.oil) * SCORE.oilPerPct;
  world.score += timeBonus + noDamage + oilBonus;
  world.status = 'complete';
  world.completeTime = world.time;
  world.stars = starsFor(world.time, world.rules.par);
  world.result = {
    time: world.time, steps: world.steps, oil: world.oil, stars: world.stars, level: world.level,
    score: world.score, gems: world.gemsTaken, gemTotal: world.gems.length,
    chests: world.chestsOpened, chestTotal: world.chests.length, noDamage, oilBonus, timeBonus,
  };
  world.shake = 5;
  world.emit('win', { level: world.level, time: world.time, stars: world.stars });
}

export function emit(world, type, data) {
  world.emit(type, data);
}
