// The lantern keeper: acceleration and friction rather than grid jumps, axis-separated collision
// that slides along walls, a short stamina dash, footstep bookkeeping and the chalk marks dropped
// into the maze. Light aiming lives here too; the renderer only reads it.

import { CHALK, PLAYER } from './config.js';

export function createPlayer(cx, cy, cell) {
  const x = cx * cell + cell / 2;
  const y = cy * cell + cell / 2;
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    radius: PLAYER.radius,
    aim: 0,
    facing: 1,
    bobPhase: 0,
    bob: 0,
    swing: 0,
    stamina: 100,
    dashTime: 0,
    dashX: 0,
    dashY: 0,
    stun: 0,
    stepAccum: 0,
    walkSpeed: 0,
    moving: false,
    lastDashAt: 0,
  };
}

function overlaps(px, py, half, rect) {
  return px + half > rect.x && px - half < rect.x + rect.w && py + half > rect.y && py - half < rect.y + rect.h;
}

/** Push the player out of every wall it overlaps along one axis; returns true when it hit one. */
function resolveAxis(player, axis, world) {
  const half = player.radius;
  const candidates = world.queryWalls(player.x, player.y, half + 2);
  let hit = false;
  for (const rect of candidates) {
    if (!overlaps(player.x, player.y, half, rect)) continue;
    hit = true;
    if (axis === 'x') {
      if (player.vx > 0) player.x = rect.x - half;
      else if (player.vx < 0) player.x = rect.x + rect.w + half;
      player.vx = 0;
    } else if (player.vy > 0) {
      player.y = rect.y - half;
    } else if (player.vy < 0) {
      player.y = rect.y + rect.h + half;
    }
    if (axis === 'y') player.vy = 0;
  }
  return hit;
}

export function placeChalk(world, wx, wy) {
  const now = world.time;
  world.chalk.push({ x: wx, y: wy, born: now });
  while (world.chalk.length > CHALK.max) world.chalk.shift();
  world.emit('chalk', { x: wx, y: wy });
}

/** One fixed-step update. `input` is {x, y, dash, aimX, aimY}. */
export function updatePlayer(player, world, input, dt) {
  const p = player;
  const px = p.x;
  const py = p.y;
  p.aim = Math.atan2(input.aimY - p.y, input.aimX - p.x);

  if (p.stun > 0) {
    p.stun = Math.max(0, p.stun - dt);
    p.vx *= Math.max(0, 1 - 5 * dt);
    p.vy *= Math.max(0, 1 - 5 * dt);
  } else {
    let ix = input.x;
    let iy = input.y;
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    if (input.dash && p.stamina >= PLAYER.dashCost && p.dashTime <= 0) {
      const useX = len > 0.1 ? ix : Math.cos(p.aim);
      const useY = len > 0.1 ? iy : Math.sin(p.aim);
      const dl = Math.hypot(useX, useY) || 1;
      p.dashX = useX / dl;
      p.dashY = useY / dl;
      p.dashTime = PLAYER.dashTime;
      p.stamina = Math.max(0, p.stamina - PLAYER.dashCost);
      world.oil = Math.max(0, world.oil - 0.35);
      world.emit('dash', { x: p.x, y: p.y, aim: p.aim });
    }

    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vx = p.dashX * PLAYER.dashSpeed;
      p.vy = p.dashY * PLAYER.dashSpeed;
      if (p.dashTime <= 0) {
        p.vx *= 0.55;
        p.vy *= 0.55;
      }
    } else if (len > 0.01) {
      p.vx += ix * PLAYER.accel * dt;
      p.vy += iy * PLAYER.accel * dt;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > PLAYER.maxSpeed) {
        p.vx = (p.vx / speed) * PLAYER.maxSpeed;
        p.vy = (p.vy / speed) * PLAYER.maxSpeed;
      }
    } else {
      const damp = Math.max(0, 1 - PLAYER.friction * dt);
      p.vx *= damp;
      p.vy *= damp;
      if (Math.abs(p.vx) < 3) p.vx = 0;
      if (Math.abs(p.vy) < 3) p.vy = 0;
    }
    if (p.dashTime <= 0) p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
  }

  p.x += p.vx * dt;
  resolveAxis(p, 'x', world);
  p.y += p.vy * dt;
  resolveAxis(p, 'y', world);

  const speed = Math.hypot(p.vx, p.vy);
  p.walkSpeed = speed;
  p.moving = speed > 24;
  if (speed > 40) {
    p.bobPhase += dt * (6.2 + speed / PLAYER.maxSpeed * 4.4) * (p.dashTime > 0 ? 1.8 : 1);
  }
  p.bob = Math.sin(p.bobPhase) * PLAYER.bobbing * Math.min(1, speed / 90);
  p.swing = Math.sin(p.bobPhase * 0.5) * 0.09 + Math.sin(world.time * 1.7) * 0.03;
  if (p.vx > 12) p.facing = 1;
  else if (p.vx < -12) p.facing = -1;

  const travelled = Math.hypot(p.x - px, p.y - py);
  p.stepAccum += travelled;
  while (p.stepAccum >= PLAYER.stepDistance) {
    p.stepAccum -= PLAYER.stepDistance;
    world.steps += 1;
    world.emit('step', { x: p.x, y: p.y, speed });
  }
  return travelled;
}
