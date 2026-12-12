// Everything you see in the maze: the baked stone-and-floor texture, the lantern darkness with its
// radial glow and aimed cone, explored-memory dimness, the exit arch, gate, keys, flasks, spikes,
// the keeper and the light effects. Drawing only; no rule changes live here.

import { CELL, COLORS, FIELD, LIGHT, WALL } from './config.js';
import { hash2d } from './rng.js';
import { angleDiff } from './world.js';

const layerCache = new WeakMap();
let darkCanvas = null;
let darkCtx = null;

/* ------------------------------------------------------------------------ colour tools ---- */

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export function rgba(hex, a) {
  const c = hexToRgb(hex);
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

export function shade(hex, amount) {
  const c = hexToRgb(hex);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amount * 255)));
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
}

export function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const f = (x, y) => Math.round(x + (y - x) * t);
  return `rgb(${f(ca.r, cb.r)},${f(ca.g, cb.g)},${f(ca.b, cb.b)})`;
}

/* ------------------------------------------------------------------------- maze texture ---- */

function drawWallBlock(ctx, x, y, w, h, band, salt, rngLike) {
  const tone = hash2d(Math.round(x), Math.round(y), salt) - 0.5;
  ctx.fillStyle = band.wallInk;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = shade(band.wallSide, tone * 0.05 - 0.02);
  ctx.fillRect(x, y, w, h);
  const faceH = h > w ? w * 0.52 : h * 0.52;
  if (h > w) {
    ctx.fillStyle = shade(band.wallTop, tone * 0.06);
    ctx.fillRect(x, y, w * 0.55, h);
  } else {
    ctx.fillStyle = shade(band.wallTop, tone * 0.06);
    ctx.fillRect(x, y, w, faceH);
    ctx.fillStyle = shade(band.wallSide, -0.1);
    ctx.fillRect(x, y + faceH, w, h - faceH);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fillRect(x + 1, y + 1, w - 2, 1);
  }
  // Block seams: two stone blocks per cell edge.
  ctx.strokeStyle = 'rgba(6,10,12,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (h > w) {
    ctx.moveTo(x + w * 0.45, y + h * 0.5);
    ctx.lineTo(x + w + 1, y + h * 0.5);
  } else {
    ctx.moveTo(x + w * 0.5, y + 1);
    ctx.lineTo(x + w * 0.5, y + h + 1);
  }
  ctx.stroke();

  const detail = rngLike;
  if (band.detail === 'moss') {
    ctx.fillStyle = rgba(band.detailColor, 0.14 + detail * 0.2);
    const mx = x + 3 + detail * (w - 12);
    const my = y + h - 5;
    ctx.beginPath();
    ctx.ellipse(mx, my, 4 + detail * 4, 2 + detail * 2, 0.4, 0, Math.PI * 2);
    ctx.fill();
    if (detail > 0.55) {
      ctx.beginPath();
      ctx.ellipse(x + w - 6, y + 3 + detail * 4, 3, 1.6, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (band.detail === 'ember') {
    if (detail > 0.42) {
      const cx = x + w * (0.25 + detail * 0.5);
      const cy = y + h * 0.45;
      ctx.strokeStyle = rgba(band.detailColor, 0.5 + detail * 0.35);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 3);
      ctx.lineTo(cx - 1, cy);
      ctx.lineTo(cx + 2, cy - 2);
      ctx.lineTo(cx + 5, cy + 2);
      ctx.stroke();
      ctx.fillStyle = rgba(band.detailColor, 0.16);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8, 4, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (band.detail === 'ice') {
    ctx.strokeStyle = rgba(band.detailColor, 0.18 + detail * 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const ix = x + w * (0.2 + detail * 0.6);
    ctx.moveTo(ix, y + 2);
    ctx.lineTo(ix + 3, y + h * 0.5);
    ctx.lineTo(ix - 2, y + h - 2);
    ctx.stroke();
    if (detail > 0.7) {
      ctx.fillStyle = rgba(band.detailColor, 0.5);
      ctx.fillRect(ix + 5, y + 4, 2, 2);
    }
  } else if (band.detail === 'crystal') {
    if (detail > 0.5) {
      ctx.fillStyle = rgba(band.detailColor, 0.2 + detail * 0.25);
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx + 3, cy);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx - 3, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(band.detailColor, 0.4);
      ctx.stroke();
    }
  }
}

function buildLayer(world) {
  const maze = world.maze;
  const band = world.band;
  const canvas = document.createElement('canvas');
  canvas.width = maze.w * CELL;
  canvas.height = maze.h * CELL;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = band.fog;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Floors: four subtiles per cell with grout, speckle and band stains.
  const half = CELL / 2;
  for (let cy = 0; cy < maze.h; cy += 1) {
    for (let cx = 0; cx < maze.w; cx += 1) {
      for (let sy = 0; sy < 2; sy += 1) {
        for (let sx = 0; sx < 2; sx += 1) {
          const tx = cx * CELL + sx * half;
          const ty = cy * CELL + sy * half;
          const h = hash2d(cx * 2 + sx, cy * 2 + sy, 11);
          ctx.fillStyle = shade(h > 0.5 ? band.floorAlt : band.floor, (h - 0.5) * 0.055);
          ctx.fillRect(tx + 1, ty + 1, half - 2, half - 2);
          ctx.strokeStyle = rgba(band.grout, 0.85);
          ctx.lineWidth = 1;
          ctx.strokeRect(tx + 0.5, ty + 0.5, half - 1, half - 1);
          // Speckle.
          for (let i = 0; i < 5; i += 1) {
            const s = hash2d(tx + i * 13, ty + i * 17, 23);
            const s2 = hash2d(tx + i * 29, ty + i * 7, 31);
            ctx.fillStyle = rgba(band.speck, 0.18 + s2 * 0.3);
            ctx.fillRect(tx + 4 + s * (half - 10), ty + 4 + s2 * (half - 10), 1.4, 1.4);
          }
        }
      }
      const stain = hash2d(cx, cy, 41);
      if (stain > 0.62) {
        ctx.fillStyle = rgba(band.detailColor, band.detail === 'moss' ? 0.07 : 0.045);
        ctx.beginPath();
        ctx.ellipse(cx * CELL + half, cy * CELL + half, 13 + stain * 12, 8 + stain * 9, stain * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (band.detail === 'ember' && stain > 0.8) {
        ctx.strokeStyle = rgba(band.detailColor, 0.22);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const gx = cx * CELL + 12 + stain * 20;
        const gy = cy * CELL + 20;
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 8, gy + 10);
        ctx.lineTo(gx + 3, gy + 20);
        ctx.lineTo(gx + 12, gy + 30);
        ctx.stroke();
      }
    }
  }

  // Walls, built from the north and west bits (plus the far edges).
  for (let cy = 0; cy < maze.h; cy += 1) {
    for (let cx = 0; cx < maze.w; cx += 1) {
      const mask = maze.cells[cy * maze.w + cx];
      const x = cx * CELL;
      const y = cy * CELL;
      if (mask & 1) {
        drawWallBlock(ctx, x, y, CELL / 2, WALL, band, 3, hash2d(cx * 2, cy, 5));
        drawWallBlock(ctx, x + CELL / 2, y, CELL / 2, WALL, band, 3, hash2d(cx * 2 + 1, cy, 5));
      }
      if (mask & 8) {
        drawWallBlock(ctx, x, y, WALL, CELL / 2, band, 7, hash2d(cx, cy * 2, 9));
        drawWallBlock(ctx, x, y + CELL / 2, WALL, CELL / 2, band, 7, hash2d(cx, cy * 2 + 1, 9));
      }
      if (cy === maze.h - 1 && mask & 4) {
        drawWallBlock(ctx, x, y + CELL - WALL, CELL / 2, WALL, band, 11, hash2d(cx, cy, 13));
        drawWallBlock(ctx, x + CELL / 2, y + CELL - WALL, CELL / 2, WALL, band, 11, hash2d(cx + 1, cy, 13));
      }
      if (cx === maze.w - 1 && mask & 2) {
        drawWallBlock(ctx, x + CELL - WALL, y, WALL, CELL / 2, band, 17, hash2d(cx, cy, 19));
        drawWallBlock(ctx, x + CELL - WALL, y + CELL / 2, WALL, CELL / 2, band, 17, hash2d(cx, cy + 1, 19));
      }
    }
  }

  // The exit chamber gets its own inlaid floor.
  const exit = world.exit;
  const ex = exit.cx * CELL;
  const ey = exit.cy * CELL;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ex + 2, ey + 2, CELL - 4, CELL - 4);
  ctx.clip();
  const glow = ctx.createRadialGradient(ex + CELL / 2, ey + CELL / 2, 2, ex + CELL / 2, ey + CELL / 2, CELL / 2);
  glow.addColorStop(0, 'rgba(120,255,196,0.3)');
  glow.addColorStop(0.6, 'rgba(80,180,150,0.12)');
  glow.addColorStop(1, 'rgba(20,60,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ex, ey, CELL, CELL);
  ctx.strokeStyle = 'rgba(168,245,207,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ex + CELL / 2, ey + CELL / 2, CELL * 0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  return canvas;
}

export function mazeLayer(world) {
  let layer = layerCache.get(world);
  if (!layer) {
    layer = buildLayer(world);
    layerCache.set(world, layer);
  }
  return layer;
}

/* ---------------------------------------------------------------------------- entities ---- */

function drawChalk(ctx, world) {
  const chalk = world.chalk;
  for (let i = 0; i < chalk.length; i += 1) {
    const mark = chalk[i];
    const age = i / Math.max(1, chalk.length);
    const life = Math.min(1, (world.time - mark.born) / 40);
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.globalAlpha = (1 - life * 0.65) * (0.42 + age * 0.58) * (0.72 + Math.sin(world.anim * 3 + i) * 0.1);
    ctx.strokeStyle = COLORS.chalk;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 4; k += 1) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.moveTo(Math.cos(a) * 6.2, Math.sin(a) * 6.2);
      ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
    }
    ctx.stroke();
    ctx.fillStyle = COLORS.chalk;
    ctx.globalAlpha *= 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawKey(ctx, x, y, t) {
  const bob = Math.sin(t * 2.2) * 2.4;
  ctx.save();
  ctx.translate(x, y + bob);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
  glow.addColorStop(0, 'rgba(255,209,102,0.5)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5a12';
  ctx.lineWidth = 3.4;
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(0, -3, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(-1.7, -1, 3.4, 13);
  ctx.fillRect(1.4, 8, 5, 2.6);
  ctx.fillRect(1.4, 3.6, 4, 2.4);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(-1, -1.6, 1.2, 4);
  ctx.restore();
}

function drawFlask(ctx, x, y, t) {
  const bob = Math.sin(t * 1.9 + 1) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  const glow = ctx.createRadialGradient(0, 2, 1, 0, 2, 24);
  glow.addColorStop(0, 'rgba(255,170,80,0.42)');
  glow.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 2, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(60,34,18,0.9)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 7.4, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc46b';
  ctx.beginPath();
  ctx.ellipse(0, 7.4, 5.6, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffdf9d';
  ctx.beginPath();
  ctx.ellipse(-1.8, 5.4, 1.8, 2.4, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8cfa2';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-2.6, -2);
  ctx.lineTo(-2.6, -7);
  ctx.lineTo(2.6, -7);
  ctx.lineTo(2.6, -2);
  ctx.stroke();
  ctx.fillStyle = '#7a5a2c';
  ctx.fillRect(-3.4, -9, 6.8, 2.4);
  ctx.restore();
}

function drawTraps(ctx, world) {
  for (const trap of world.traps) {
    const x = trap.x;
    const y = trap.y;
    ctx.save();
    ctx.translate(x, y);
    if (trap.armed) {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
      glow.addColorStop(0, 'rgba(255,120,90,0.13)');
      glow.addColorStop(1, 'rgba(255,120,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(20,14,16,0.75)';
      ctx.beginPath();
      ctx.ellipse(0, 3, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? COLORS.bone : '#cfc7b2';
        ctx.beginPath();
        ctx.moveTo(i * 5.6 - 2.4, 6);
        ctx.lineTo(i * 5.6, -9 + Math.abs(i) * 1.6);
        ctx.lineTo(i * 5.6 + 2.4, 6);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(16,12,14,0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 14, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      if (trap.pulse > 0) {
        ctx.strokeStyle = `rgba(255,110,90,${trap.pulse * 0.8})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 16 + (1 - trap.pulse) * 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawGate(ctx, world) {
  const gate = world.gateRect;
  const open = world.gateAnim;
  const cx = gate.x + gate.w / 2;
  const cy = gate.y + gate.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  if (!gate.horizontal) ctx.rotate(Math.PI / 2);
  const len = gate.horizontal ? gate.w : gate.h;
  const barsUp = open * (len * 0.92);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 48);
  glow.addColorStop(0, `rgba(168,245,207,${0.16 + open * 0.2})`);
  glow.addColorStop(1, 'rgba(168,245,207,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = open > 0.9 ? 'rgba(168,245,207,0.35)' : '#2a3340';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-len / 2, -9);
  ctx.lineTo(-len / 2, 9);
  ctx.moveTo(len / 2, -9);
  ctx.lineTo(len / 2, 9);
  ctx.stroke();
  ctx.strokeStyle = '#ffd894';
  ctx.lineWidth = 3;
  const count = 4;
  for (let i = 0; i < count; i += 1) {
    const bx = -len / 2 + 6 + (i / (count - 1)) * (len - 12);
    const top = -14 - barsUp;
    ctx.beginPath();
    ctx.moveTo(bx, top);
    ctx.lineTo(bx, 10 - barsUp);
    ctx.stroke();
    ctx.fillStyle = '#fff1c9';
    ctx.beginPath();
    ctx.moveTo(bx, 10 - barsUp);
    ctx.lineTo(bx - 2.2, 6 - barsUp);
    ctx.lineTo(bx + 2.2, 6 - barsUp);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#8f6b2c';
  ctx.fillRect(-len / 2, 10 - barsUp, len, 3);
  ctx.restore();
}

function drawExit(ctx, world) {
  const x = world.exit.x;
  const y = world.exit.y;
  const t = world.anim;
  const seen = world.seenExit;
  const open = world.gateOpen ? 1 : 0.25;
  ctx.save();
  ctx.translate(x, y);

  const halo = ctx.createRadialGradient(0, -4, 4, 0, -4, 62);
  halo.addColorStop(0, `rgba(190,255,224,${(seen ? 0.4 : 0.18) * (0.85 + Math.sin(t * 2) * 0.15) * open + 0.1})`);
  halo.addColorStop(0.45, 'rgba(120,235,190,0.12)');
  halo.addColorStop(1, 'rgba(80,200,160,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -4, 62, 0, Math.PI * 2);
  ctx.fill();

  // Arch pillars.
  const archW = 34;
  const archH = 46;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b4a42';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-archW / 2, archH / 2 - 4);
  ctx.lineTo(-archW / 2, -archH / 2 + 12);
  ctx.quadraticCurveTo(0, -archH / 2 - 14, archW / 2, -archH / 2 + 12);
  ctx.lineTo(archW / 2, archH / 2 - 4);
  ctx.stroke();
  ctx.strokeStyle = '#a8f5cf';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-archW / 2, archH / 2 - 4);
  ctx.lineTo(-archW / 2, -archH / 2 + 12);
  ctx.quadraticCurveTo(0, -archH / 2 - 14, archW / 2, -archH / 2 + 12);
  ctx.lineTo(archW / 2, archH / 2 - 4);
  ctx.stroke();

  // The light inside the doorway.
  const inner = ctx.createLinearGradient(0, 16, 0, -22);
  inner.addColorStop(0, 'rgba(168,245,207,0.1)');
  inner.addColorStop(0.6, `rgba(210,255,232,${0.22 + open * 0.34})`);
  inner.addColorStop(1, 'rgba(255,246,210,0.9)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.moveTo(-12, 18);
  ctx.lineTo(-12, -10);
  ctx.quadraticCurveTo(0, -30, 12, -10);
  ctx.lineTo(12, 18);
  ctx.closePath();
  ctx.fill();

  // Rungs of the doorway, gold studs, and a lock while the gate is shut.
  ctx.fillStyle = 'rgba(255,240,190,0.55)';
  for (let i = 0; i < 3; i += 1) ctx.fillRect(-10, 8 - i * 9, 20, 1.6);
  ctx.fillStyle = '#a8f5cf';
  ctx.beginPath();
  ctx.arc(0, -34, 2.6, 0, Math.PI * 2);
  ctx.fill();
  if (!world.gateOpen) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-6, 0, 12, 10, 2) : ctx.rect(-6, 0, 12, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 4, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#1a1a12';
    ctx.fillRect(-1.2, 4, 2.4, 3.4);
  }
  ctx.restore();
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const t = world.anim;
  const bob = p.bob;
  const speed = Math.min(1, p.walkSpeed / 236);
  ctx.save();
  ctx.translate(p.x, p.y + bob);

  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 11, 12.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lantern arm points where the mouse aims.
  const lampA = p.aim;
  const lampX = Math.cos(lampA) * 15;
  const lampY = Math.sin(lampA) * 15 + Math.sin(p.swing * 3) * 2 - 2;

  // Cloak.
  const sway = Math.sin(p.bobPhase) * 1.6 * speed;
  ctx.fillStyle = '#1d2f2b';
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.quadraticCurveTo(-11.5, -4, -10 + sway * 0.4, 11);
  ctx.quadraticCurveTo(-4, 13.5, 0, 12.5);
  ctx.quadraticCurveTo(4, 13.5, 10 + sway * 0.4, 11);
  ctx.quadraticCurveTo(11.5, -4, 0, -11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,14,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Cloak edge highlight.
  ctx.strokeStyle = 'rgba(150,210,180,0.32)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-7, -2);
  ctx.quadraticCurveTo(-8.5, 4, -7, 10);
  ctx.stroke();

  // Hood.
  ctx.fillStyle = '#2a423a';
  ctx.beginPath();
  ctx.arc(0, -7, 8.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,14,0.85)';
  ctx.stroke();
  // Face shadow inside the hood, turned toward the lantern.
  const faceDir = p.facing;
  ctx.fillStyle = '#0a1211';
  ctx.beginPath();
  ctx.arc(faceDir * 2.2, -6.4, 5.4, 0, Math.PI * 2);
  ctx.fill();
  // Two faint eye glints.
  ctx.fillStyle = 'rgba(255,214,140,0.85)';
  ctx.fillRect(faceDir * 1.4 - 1.8, -8.2, 1.5, 1.5);
  ctx.fillRect(faceDir * 1.4 + 1.2, -8.2, 1.5, 1.5);

  // Arm + lantern.
  ctx.strokeStyle = '#33514a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(faceDir * 4, 0);
  ctx.lineTo(lampX * 0.8, lampY * 0.8);
  ctx.stroke();
  ctx.save();
  ctx.translate(lampX, lampY);
  const lg = ctx.createRadialGradient(0, 0, 1, 0, 0, 30);
  lg.addColorStop(0, 'rgba(255,220,150,0.75)');
  lg.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a30';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(0, -6);
  ctx.stroke();
  ctx.fillStyle = '#ffd98f';
  ctx.fillRect(-3.4, -6, 6.8, 8);
  ctx.strokeStyle = '#5a4318';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-3.4, -6, 6.8, 8);
  ctx.fillStyle = '#fff3cd';
  ctx.fillRect(-1.6, -4.6, 2.6, 5.4);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(-0.4, -2, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Dash after-image.
  if (p.dashTime > 0) {
    ctx.strokeStyle = 'rgba(255,225,170,0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-p.vx * 0.03, -p.vy * 0.03);
    ctx.lineTo(-p.vx * 0.06, -p.vy * 0.06);
    ctx.stroke();
  }
  ctx.restore();
}

/* --------------------------------------------------------------------------- darkness ---- */

function ensureDark() {
  if (darkCanvas) return;
  darkCanvas = document.createElement('canvas');
  darkCanvas.width = FIELD.width;
  darkCanvas.height = FIELD.height;
  darkCtx = darkCanvas.getContext('2d');
}

function conePath(ctx, x, y, len, half) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, len, -half, half);
  ctx.closePath();
}

function drawDarkness(ctx, world) {
  ensureDark();
  const dctx = darkCtx;
  const camX = world.camera.x + world.camera.shakeX;
  const camY = world.camera.y + world.camera.shakeY;
  const p = world.player;
  const px = p.x - camX;
  const py = p.y - camY;
  const flicker = 1 + Math.sin(world.anim * 13.3) * 0.016 + Math.sin(world.anim * 7.1) * 0.022;
  const radial = world.lightR * flicker;
  const cone = world.coneR * flicker;
  const half = LIGHT.coneHalf;

  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, FIELD.width, FIELD.height);
  dctx.fillStyle = '#02040a';
  dctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // Memory: explored cells stay a hair visible, unexplored cells are solid black.
  dctx.globalCompositeOperation = 'destination-out';
  const c0x = Math.max(0, Math.floor(camX / CELL) - 1);
  const c0y = Math.max(0, Math.floor(camY / CELL) - 1);
  const c1x = Math.min(world.maze.w - 1, Math.floor((camX + FIELD.width) / CELL) + 1);
  const c1y = Math.min(world.maze.h - 1, Math.floor((camY + FIELD.height) / CELL) + 1);
  dctx.fillStyle = `rgba(0,0,0,${(1 - LIGHT.memory).toFixed(3)})`;
  for (let cy = c0y; cy <= c1y; cy += 1) {
    for (let cx = c0x; cx <= c1x; cx += 1) {
      if (!world.explored[cy * world.maze.w + cx]) continue;
      dctx.fillRect(cx * CELL - camX, cy * CELL - camY, CELL + 1, CELL + 1);
    }
  }

  // The lantern's soft halo.
  let grad = dctx.createRadialGradient(px, py, 2, px, py, radial);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.95)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  dctx.fillStyle = grad;
  dctx.beginPath();
  dctx.arc(px, py, radial, 0, Math.PI * 2);
  dctx.fill();

  // The aimed cone, feathered by drawing three wedges of falling strength.
  const wedges = [
    { w: 1.5, a: 0.3 },
    { w: 1.18, a: 0.4 },
    { w: 0.86, a: 0.55 },
    { w: 0.5, a: 0.9 },
  ];
  for (const wedge of wedges) {
    dctx.save();
    dctx.translate(px, py);
    dctx.rotate(p.aim);
    grad = dctx.createRadialGradient(0, 0, 8, 0, 0, cone);
    grad.addColorStop(0, `rgba(0,0,0,${wedge.a})`);
    grad.addColorStop(0.55, `rgba(0,0,0,${wedge.a * 0.85})`);
    grad.addColorStop(0.85, `rgba(0,0,0,${wedge.a * 0.45})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = grad;
    conePath(dctx, 0, 0, cone, half * wedge.w);
    dctx.fill();
    dctx.restore();
  }

  // The exit is its own small beacon once you have seen it.
  if (world.seenExit) {
    const ex = world.exit.x - camX;
    const ey = world.exit.y - camY;
    const strength = world.gateOpen ? 0.95 : 0.6;
    grad = dctx.createRadialGradient(ex, ey - 4, 2, ex, ey - 4, 74);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(0.5, `rgba(0,0,0,${strength * 0.6})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = grad;
    dctx.beginPath();
    dctx.arc(ex, ey - 4, 74, 0, Math.PI * 2);
    dctx.fill();
  }
  dctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darkCanvas, 0, 0);

  // A faint ambient wash over the explored memory, so the maze structure reads in the dark.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(70,120,130,0.055)';
  for (let cy = c0y; cy <= c1y; cy += 1) {
    for (let cx = c0x; cx <= c1x; cx += 1) {
      if (!world.explored[cy * world.maze.w + cx]) continue;
      ctx.fillRect(cx * CELL - camX, cy * CELL - camY, CELL + 1, CELL + 1);
    }
  }
  ctx.restore();

  // Warm tint inside the light.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const warm = ctx.createRadialGradient(px, py, 2, px, py, radial * 0.95);
  warm.addColorStop(0, 'rgba(255,200,130,0.16)');
  warm.addColorStop(0.5, 'rgba(255,160,90,0.07)');
  warm.addColorStop(1, 'rgba(255,140,70,0)');
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(px, py, radial * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.aim);
  const coneWarm = ctx.createRadialGradient(0, 0, 10, 0, 0, cone);
  coneWarm.addColorStop(0, 'rgba(255,196,110,0.14)');
  coneWarm.addColorStop(0.6, 'rgba(255,168,86,0.08)');
  coneWarm.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = coneWarm;
  conePath(ctx, 0, 0, cone, half * 1.05);
  ctx.fill();
  ctx.restore();

  if (world.seenExit) {
    const ex = world.exit.x - camX;
    const ey = world.exit.y - camY;
    const beacon = ctx.createRadialGradient(ex, ey - 4, 4, ex, ey - 4, 96);
    beacon.addColorStop(0, 'rgba(168,245,207,0.3)');
    beacon.addColorStop(0.4, 'rgba(120,230,190,0.1)');
    beacon.addColorStop(1, 'rgba(100,220,180,0)');
    ctx.fillStyle = beacon;
    ctx.beginPath();
    ctx.arc(ex, ey - 4, 96, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Vignette.
  const vign = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 240, FIELD.width / 2, FIELD.height / 2, 760);
  vign.addColorStop(0, 'rgba(0,0,0,0)');
  vign.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  if (world.hazardFlash > 0) {
    ctx.fillStyle = `rgba(255,58,42,${world.hazardFlash * 0.22})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  if (world.oil < 22 && world.status === 'playing') {
    const low = 1 - world.oil / 22;
    ctx.fillStyle = `rgba(255,70,50,${0.04 + low * 0.07 + Math.sin(world.anim * 4) * 0.02})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
}

/* ------------------------------------------------------------------------------ scene ---- */

export function drawWorld(ctx, world, fx) {
  const camX = world.camera.x + world.camera.shakeX;
  const camY = world.camera.y + world.camera.shakeY;
  ctx.fillStyle = '#05090c';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  ctx.save();
  ctx.translate(-Math.round(camX), -Math.round(camY));
  ctx.drawImage(mazeLayer(world), 0, 0);
  drawChalk(ctx, world);
  drawTraps(ctx, world);
  drawGate(ctx, world);
  drawExit(ctx, world);
  for (const key of world.keys) if (!key.taken) drawKey(ctx, key.x, key.y, world.anim + key.cx);
  for (const flask of world.flasks) if (!flask.taken) drawFlask(ctx, flask.x, flask.y, world.anim + flask.cy);
  if (fx) fx.drawUnder(ctx);
  drawPlayer(ctx, world);
  if (fx) fx.drawOver(ctx);
  ctx.restore();

  drawDarkness(ctx, world);
}

export { angleDiff };
