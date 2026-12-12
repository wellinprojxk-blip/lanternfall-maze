// Everything you see in the maze: the baked stone, floor and prop texture, the lantern darkness,
// torches, the ornate exit gate, portcullises, gems, chests, wardens and the keeper. Drawing only.

import { CELL, COLORS, FIELD, LIGHT, WALL } from './config.js';
import { hash2d } from './rng.js';

const layerCache = new WeakMap();
let darkCanvas = null;
let darkCtx = null;

/* ------------------------------------------------------------------------ colour tools ---- */

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export function rgba(hex, a) {
  const c = hexToRgb(hex);
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

function rgbaA(c, a = c[3]) {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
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

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ------------------------------------------------------------------------- maze texture ---- */

function wallSeg(ctx, x, y, w, h, band, salt) {
  const horiz = w >= h;
  const len = horiz ? w : h;
  const dep = horiz ? h : w;
  ctx.fillStyle = band.wallInk;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = shade(band.wallSide, -0.04);
  ctx.fillRect(x, y, w, h);
  const rows = 3;
  const rowD = dep / rows;
  const bw = 9;
  for (let row = 0; row < rows; row += 1) {
    const offset = row % 2 ? bw * 0.5 : 0;
    for (let i = -1; i * bw + offset < len + bw; i += 1) {
      const a0 = Math.max(0, i * bw + offset);
      const a1 = Math.min(len, a0 + bw - 1);
      if (a1 <= a0) continue;
      const tone = hash2d(i + (horiz ? 0 : 41), row + (horiz ? 37 : 0), salt);
      const col = mix(band.brickAlt, band.brick, tone);
      const d0 = row * rowD;
      if (horiz) {
        ctx.fillStyle = col;
        ctx.fillRect(x + a0, y + d0 + 0.5, a1 - a0, rowD - 1);
      } else {
        ctx.fillStyle = col;
        ctx.fillRect(x + d0 + 0.5, y + a0, rowD - 1, a1 - a0);
      }
      if (tone > 0.82 && band.detail === 'moss') {
        ctx.fillStyle = rgba(band.detailColor, 0.18 + tone * 0.16);
        ctx.fillRect(horiz ? x + a0 + 1 : x + d0, horiz ? y + d0 : y + a0 + 1, 3, 2);
      }
    }
  }
  // 2.5D: a lit cap along the top/left edge, shade along the bottom/right.
  const light = band.wallTop;
  ctx.fillStyle = rgba(light, 0.75);
  if (horiz) ctx.fillRect(x, y, w, 2.4);
  else ctx.fillRect(x, y, 2.4, h);
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  if (horiz) ctx.fillRect(x, y + h - 2, w, 1.4);
  else ctx.fillRect(x + w - 1.6, y, 1.4, h);
  ctx.fillStyle = rgba(band.wallEdge, 0.24);
  if (horiz) ctx.fillRect(x, y + 2.4, w, 0.8);
  else ctx.fillRect(x + 2.4, y, 0.8, h);

  const d = hash2d(Math.round(x / 5), Math.round(y / 5), salt + 3);
  if (d > 0.72) {
    ctx.strokeStyle = 'rgba(6,10,12,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (horiz) {
      ctx.moveTo(x + len * 0.2, y + 1);
      ctx.lineTo(x + len * 0.32, y + h * 0.5);
      ctx.lineTo(x + len * 0.26, y + h - 1);
    } else {
      ctx.moveTo(x + 1, y + len * 0.25);
      ctx.lineTo(x + w * 0.5, y + len * 0.36);
      ctx.lineTo(x + w - 1, y + len * 0.3);
    }
    ctx.stroke();
  }
  if (band.detail === 'moss') {
    ctx.fillStyle = rgba(band.detailColor, 0.22 + d * 0.2);
    for (let i = 0; i < 3; i += 1) {
      const t = hash2d(i, salt, 17);
      ctx.beginPath();
      ctx.ellipse(x + (horiz ? t * len : w * 0.5), y + (horiz ? h * 0.6 : t * len), 3 + d * 4, 2 + t * 2, t * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (d > 0.6) {
      ctx.strokeStyle = rgba(band.detailColor, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      const vx = x + (horiz ? len * 0.7 : w * 0.5);
      const vy = y + (horiz ? h * 0.4 : len * 0.7);
      ctx.moveTo(vx, vy);
      ctx.quadraticCurveTo(vx + 3, vy + 6, vx - 2, vy + 11);
      ctx.stroke();
    }
  } else if (band.detail === 'ember' && d > 0.55) {
    const gx = x + (horiz ? len * (0.2 + d * 0.5) : w * 0.5);
    const gy = y + (horiz ? h * 0.55 : len * (0.2 + d * 0.5));
    const glow = ctx.createRadialGradient(gx, gy, 1, gx, gy, 10);
    glow.addColorStop(0, 'rgba(255,130,50,0.5)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, gy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(band.detailColor, 0.85);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(gx - 4, gy - 2);
    ctx.lineTo(gx, gy + 1);
    ctx.lineTo(gx + 3, gy - 1);
    ctx.lineTo(gx + 4, gy + 3);
    ctx.stroke();
  } else if (band.detail === 'ice' && d > 0.42) {
    ctx.strokeStyle = rgba(band.detailColor, 0.4 + d * 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + (horiz ? len * d : w * 0.4), y + (horiz ? 0 : len * d));
    ctx.lineTo(x + (horiz ? len * d + 3 : w * 0.6), y + (horiz ? h * 0.6 : len * d + 4));
    ctx.stroke();
    ctx.fillStyle = rgba('#ffffff', 0.5);
    ctx.fillRect(x + (horiz ? len * 0.3 : 3), y + (horiz ? 3 : len * 0.3), 1.6, 1.6);
    ctx.fillRect(x + (horiz ? len * 0.7 : 6), y + (horiz ? 8 : len * 0.7), 1.3, 1.3);
  } else if (band.detail === 'crystal' && d > 0.5) {
    const cx = x + (horiz ? len * 0.5 : w * 0.5);
    const cy = y + (horiz ? h * 0.5 : len * 0.5);
    ctx.fillStyle = rgba(band.detailColor, 0.3 + d * 0.3);
    ctx.beginPath();
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx + 3, cy);
    ctx.lineTo(cx, cy + 4);
    ctx.lineTo(cx - 3, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.5);
    ctx.fillRect(cx - 0.8, cy - 2.5, 1.2, 2);
  }
}

function drawFloorCell(ctx, maze, cx, cy, band) {
  const x = cx * CELL;
  const y = cy * CELL;
  const half = CELL / 2;
  for (let sy = 0; sy < 2; sy += 1) {
    for (let sx = 0; sx < 2; sx += 1) {
      const tx = x + sx * half;
      const ty = y + sy * half;
      const h = hash2d(cx * 2 + sx, cy * 2 + sy, 11);
      ctx.fillStyle = shade(h > 0.5 ? band.floorAlt : band.floor, (h - 0.5) * 0.06);
      ctx.fillRect(tx + 1, ty + 1, half - 2, half - 2);
      ctx.strokeStyle = rgba(band.grout, 0.85);
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, ty + 0.5, half - 1, half - 1);
      for (let i = 0; i < 6; i += 1) {
        const s = hash2d(tx + i * 13, ty + i * 17, 23);
        const s2 = hash2d(tx + i * 29, ty + i * 7, 31);
        ctx.fillStyle = rgba(band.speck, 0.18 + s2 * 0.32);
        ctx.fillRect(tx + 4 + s * (half - 10), ty + 4 + s2 * (half - 10), 1.3, 1.3);
      }
    }
  }
  const mask = maze.cells[cy * maze.w + cx];
  // Worn path along every opening, so the walkable line reads instantly.
  ctx.fillStyle = rgba(band.floorAlt, 0.4);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 6, y + 6, CELL - 12, CELL - 12);
  ctx.clip();
  if (!(mask & 1)) ctx.fillRect(x + CELL / 2 - 11, y, 22, CELL / 2);
  if (!(mask & 4)) ctx.fillRect(x + CELL / 2 - 11, y + CELL / 2, 22, CELL / 2);
  if (!(mask & 8)) ctx.fillRect(x, y + CELL / 2 - 11, CELL / 2, 22);
  if (!(mask & 2)) ctx.fillRect(x + CELL / 2, y + CELL / 2 - 11, CELL / 2, 22);
  ctx.restore();
  const open = 4 - ((mask & 1 ? 1 : 0) + (mask & 2 ? 1 : 0) + (mask & 4 ? 1 : 0) + (mask & 8 ? 1 : 0));
  const hsh = hash2d(cx, cy, 41);
  if (open === 2) {
    ctx.strokeStyle = rgba(band.grout, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const along = !(mask & 1) && !(mask & 4);
    if (along) {
      ctx.moveTo(x + CELL / 2 - 20, y + 10);
      ctx.lineTo(x + CELL / 2 - 16, y + CELL - 10);
      ctx.moveTo(x + CELL / 2 + 18, y + 8);
      ctx.lineTo(x + CELL / 2 + 22, y + CELL - 8);
    } else {
      ctx.moveTo(x + 10, y + CELL / 2 - 20);
      ctx.lineTo(x + CELL - 10, y + CELL / 2 - 16);
      ctx.moveTo(x + 8, y + CELL / 2 + 18);
      ctx.lineTo(x + CELL - 8, y + CELL / 2 + 22);
    }
    ctx.stroke();
  }
  if (open >= 3) {
    // A junction rug.
    ctx.fillStyle = rgba(band.rug, 0.62);
    rr(ctx, x + 9, y + 11, CELL - 18, CELL - 22, 4);
    ctx.fill();
    ctx.strokeStyle = rgba(band.bannerAlt, 0.35);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = rgba(band.bannerAlt, 0.2);
    ctx.beginPath();
    ctx.moveTo(x + 14, y + CELL / 2);
    ctx.lineTo(x + CELL - 14, y + CELL / 2);
    ctx.moveTo(x + CELL / 2, y + 16);
    ctx.lineTo(x + CELL / 2, y + CELL - 16);
    ctx.stroke();
  }
  if (hsh > 0.86) {
    // Puddle with a sky glint.
    ctx.fillStyle = 'rgba(12,26,32,0.55)';
    ctx.beginPath();
    ctx.ellipse(x + 22 + hsh * 18, y + 26 + hsh * 12, 11 + hsh * 5, 6 + hsh * 3, hsh * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(band.wallEdge, 0.16);
    ctx.beginPath();
    ctx.ellipse(x + 20 + hsh * 18, y + 23 + hsh * 12, 7, 2.4, hsh * 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (hsh > 0.76) {
    // Rubble.
    for (let i = 0; i < 5; i += 1) {
      const a = hash2d(cx, i, 57);
      const b = hash2d(cy, i, 59);
      ctx.fillStyle = shade(band.wallSide, (a - 0.5) * 0.2);
      ctx.beginPath();
      ctx.ellipse(x + 12 + a * 40, y + 12 + b * 40, 2.4 + a * 3.4, 1.6 + b * 2.4, a * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (hsh > 0.7) {
    // Bones.
    ctx.strokeStyle = 'rgba(220,214,192,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 22, y + 36);
    ctx.lineTo(x + 38, y + 28);
    ctx.stroke();
    ctx.fillStyle = 'rgba(230,224,203,0.7)';
    ctx.beginPath();
    ctx.arc(x + 22, y + 36, 2.4, 0, Math.PI * 2);
    ctx.arc(x + 38, y + 28, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x + 28, y + 32, 5, 2);
  } else if (hsh > 0.6) {
    // A floor grate.
    ctx.fillStyle = 'rgba(10,16,18,0.7)';
    ctx.fillRect(x + 14, y + 20, 36, 24);
    ctx.strokeStyle = 'rgba(140,160,150,0.45)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + 18 + i * 7, y + 22);
      ctx.lineTo(x + 18 + i * 7, y + 42);
      ctx.stroke();
    }
  }
  if (hsh < 0.26) {
    // Crate or barrel at the cell edge: decor, never blocking.
    if (hsh < 0.13) {
      const bx = x + (hsh < 0.065 ? 9 : CELL - 26);
      const by = y + CELL - 28;
      ctx.fillStyle = '#5a4630';
      ctx.fillRect(bx, by, 17, 17);
      ctx.strokeStyle = 'rgba(30,22,12,0.8)';
      ctx.strokeRect(bx + 0.5, by + 0.5, 17, 17);
      ctx.strokeStyle = 'rgba(200,170,110,0.3)';
      ctx.beginPath();
      ctx.moveTo(bx + 2, by + 2);
      ctx.lineTo(bx + 15, by + 15);
      ctx.moveTo(bx + 15, by + 2);
      ctx.lineTo(bx + 2, by + 15);
      ctx.stroke();
    } else {
      const bx = x + CELL - 24;
      const by = y + 12;
      ctx.fillStyle = '#4b3a28';
      ctx.beginPath();
      ctx.ellipse(bx + 6, by + 7, 6.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,160,110,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(bx + 6, by + 7, 6.5, 7.5, 0, 0, Math.PI * 2);
      ctx.moveTo(bx + 6, by);
      ctx.lineTo(bx + 6, by + 14);
      ctx.stroke();
    }
  }
  if (open >= 4) {
    // Rune circle at a four-way crossing.
    ctx.save();
    ctx.translate(x + CELL / 2, y + CELL / 2);
    ctx.strokeStyle = rgba(band.detailColor, 0.3);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
      ctx.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawBanner(ctx, x, y, horiz, side, band, hsh) {
  if (hsh < 0.74) return;
  const len = 20;
  ctx.save();
  ctx.translate(x, y);
  if (!horiz) ctx.rotate(Math.PI / 2);
  ctx.fillStyle = band.banner;
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.lineTo(len / 2, 0);
  ctx.lineTo(len / 2, 20);
  ctx.lineTo(0, 26);
  ctx.lineTo(-len / 2, 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(band.bannerAlt, 0.75);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = rgba(band.bannerAlt, 0.7);
  ctx.fillRect(-len / 2 - 1, -2, len + 2, 2.4);
  ctx.beginPath();
  const s = 4;
  ctx.moveTo(0, 7 - s);
  ctx.lineTo(s, 7);
  ctx.lineTo(0, 7 + s);
  ctx.lineTo(-s, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawChain(ctx, x, y, horiz, hsh) {
  if (hsh < 0.86) return;
  ctx.save();
  ctx.translate(x, y);
  if (!horiz) ctx.rotate(Math.PI / 2);
  ctx.strokeStyle = 'rgba(170,180,170,0.4)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(0, 3 + i * 5, 2.4, 3.4, i * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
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

  for (let cy = 0; cy < maze.h; cy += 1) {
    for (let cx = 0; cx < maze.w; cx += 1) drawFloorCell(ctx, maze, cx, cy, band);
  }

  for (let cy = 0; cy < maze.h; cy += 1) {
    for (let cx = 0; cx < maze.w; cx += 1) {
      const mask = maze.cells[cy * maze.w + cx];
      const x = cx * CELL;
      const y = cy * CELL;
      if (mask & 1) {
        wallSeg(ctx, x, y, CELL / 2, WALL, band, 3);
        wallSeg(ctx, x + CELL / 2, y, CELL / 2, WALL, band, 5);
      }
      if (mask & 8) {
        wallSeg(ctx, x, y, WALL, CELL / 2, band, 7);
        wallSeg(ctx, x, y + CELL / 2, WALL, CELL / 2, band, 9);
      }
      if (cy === maze.h - 1 && mask & 4) {
        wallSeg(ctx, x, y + CELL - WALL, CELL / 2, WALL, band, 11);
        wallSeg(ctx, x + CELL / 2, y + CELL - WALL, CELL / 2, WALL, band, 13);
      }
      if (cx === maze.w - 1 && mask & 2) {
        wallSeg(ctx, x + CELL - WALL, y, WALL, CELL / 2, band, 17);
        wallSeg(ctx, x + CELL - WALL, y + CELL / 2, WALL, CELL / 2, band, 19);
      }
      if (mask & 1) {
        drawBanner(ctx, x + CELL / 4, y + 3, true, 0, band, hash2d(cx, cy, 101));
        drawBanner(ctx, x + (CELL * 3) / 4, y + 3, true, 0, band, hash2d(cx, cy, 103));
        drawChain(ctx, x + CELL * 0.6, y + 2, true, hash2d(cx, cy, 105));
      }
      if (mask & 8) {
        drawBanner(ctx, x + 3, y + CELL / 4, false, 0, band, hash2d(cx, cy, 107));
        drawBanner(ctx, x + 3, y + (CELL * 3) / 4, false, 0, band, hash2d(cx, cy, 109));
      }
    }
  }

  // Exit chamber: an inlaid mint floor, bigger than the arch.
  const ex = world.exit.cx * CELL;
  const ey = world.exit.cy * CELL;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ex + 1, ey + 1, CELL - 2, CELL - 2);
  ctx.clip();
  const glow = ctx.createRadialGradient(ex + CELL / 2, ey + CELL / 2, 2, ex + CELL / 2, ey + CELL / 2, CELL * 0.7);
  glow.addColorStop(0, 'rgba(150,255,205,0.4)');
  glow.addColorStop(0.55, 'rgba(90,200,160,0.16)');
  glow.addColorStop(1, 'rgba(20,60,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ex, ey, CELL, CELL);
  ctx.strokeStyle = 'rgba(168,245,207,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ex + CELL / 2, ey + CELL / 2, CELL * 0.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ex + CELL / 2, ey + CELL / 2, CELL * 0.29, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(ex + CELL / 2 + Math.cos(a) * CELL * 0.33, ey + CELL / 2 + Math.sin(a) * CELL * 0.33);
    ctx.lineTo(ex + CELL / 2 + Math.cos(a) * CELL * 0.4, ey + CELL / 2 + Math.sin(a) * CELL * 0.4);
    ctx.stroke();
  }
  ctx.restore();
  return canvas;
}

export function mazeLayer(world) {
  const cached = layerCache.get(world);
  if (cached && cached.version === world.layerVersion) return cached.canvas;
  const canvas = buildLayer(world);
  layerCache.set(world, { canvas, version: world.layerVersion });
  return canvas;
}

/* ---------------------------------------------------------------------------- entities ---- */

function drawChalk(ctx, world) {
  for (let i = 0; i < world.chalk.length; i += 1) {
    const mark = world.chalk[i];
    const age = i / Math.max(1, world.chalk.length);
    const life = Math.min(1, (world.time - mark.born) / 40);
    const a = (1 - life * 0.6) * (0.5 + age * 0.5) * (0.8 + Math.sin(world.anim * 3 + i) * 0.12);
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.globalAlpha = a;
    ctx.strokeStyle = COLORS.chalk;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 6; k += 1) {
      const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
      ctx.moveTo(Math.cos(ang) * 8, Math.sin(ang) * 8);
      ctx.lineTo(Math.cos(ang) * 12, Math.sin(ang) * 12);
    }
    ctx.stroke();
    ctx.fillStyle = COLORS.chalk;
    ctx.globalAlpha = a * 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawKey(ctx, x, y, t) {
  const bob = Math.sin(t * 2.2) * 2.6;
  ctx.save();
  ctx.translate(x, y + bob);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 42);
  glow.addColorStop(0, 'rgba(255,215,110,0.55)');
  glow.addColorStop(0.5, 'rgba(255,200,90,0.16)');
  glow.addColorStop(1, 'rgba(255,200,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,150,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 19 + Math.sin(t * 1.7) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#7a5a12';
  ctx.lineWidth = 4.4;
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(0, -5, 7.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(-2.4, -1, 4.8, 18);
  ctx.fillRect(2, 11, 7, 3.4);
  ctx.fillRect(2, 4.6, 5.6, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(-1.2, -3, 1.6, 5);
  ctx.restore();
}

function drawFlask(ctx, x, y, t) {
  const bob = Math.sin(t * 1.9 + 1) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  const glow = ctx.createRadialGradient(0, 2, 1, 0, 2, 30);
  glow.addColorStop(0, 'rgba(255,170,80,0.5)');
  glow.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 2, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(60,34,18,0.95)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 8.4, 9.2, 0, 0, Math.PI * 2);
  ctx.fill();
  const oil = ctx.createLinearGradient(0, -2, 0, 12);
  oil.addColorStop(0, '#ffe0a0');
  oil.addColorStop(1, '#e08a2a');
  ctx.fillStyle = oil;
  ctx.beginPath();
  ctx.ellipse(0, 8, 6.4, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,245,215,0.9)';
  ctx.beginPath();
  ctx.ellipse(-2, 6, 1.8, 2.6, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8cfa2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-2.8, -2);
  ctx.lineTo(-2.8, -8);
  ctx.lineTo(2.8, -8);
  ctx.lineTo(2.8, -2);
  ctx.stroke();
  ctx.fillStyle = '#7a5a2c';
  ctx.fillRect(-4, -10.4, 8, 2.6);
  ctx.restore();
}

function drawGem(ctx, x, y, t) {
  const bob = Math.sin(t * 2.6) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 24);
  glow.addColorStop(0, 'rgba(120,240,255,0.45)');
  glow.addColorStop(1, 'rgba(90,220,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(0, -9, 0, 9);
  g.addColorStop(0, '#d6fbff');
  g.addColorStop(0.5, COLORS.gem);
  g.addColorStop(1, '#1f9fbd');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -9.5);
  ctx.lineTo(7.5, -2);
  ctx.lineTo(0, 9.5);
  ctx.lineTo(-7.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(235,255,255,0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7.5, -2);
  ctx.lineTo(7.5, -2);
  ctx.moveTo(0, -9.5);
  ctx.lineTo(0, 9.5);
  ctx.strokeStyle = 'rgba(20,90,110,0.5)';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(235,255,255,0.7)';
  ctx.beginPath();
  const sp = 12 + Math.sin(t * 4) * 2;
  ctx.moveTo(-sp, 0);
  ctx.lineTo(sp, 0);
  ctx.moveTo(0, -sp);
  ctx.lineTo(0, sp);
  ctx.stroke();
  ctx.restore();
}

function drawChest(ctx, x, y, t, opened) {
  ctx.save();
  ctx.translate(x, y);
  if (!opened) {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    glow.addColorStop(0, `rgba(255,200,110,${0.18 + Math.sin(t * 2) * 0.05})`);
    glow.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 16, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = opened ? '#3a2a1c' : '#6a4a2a';
  rr(ctx, -15, -4, 30, 18, 3);
  ctx.fill();
  ctx.strokeStyle = '#241708';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (opened) {
    ctx.save();
    ctx.translate(0, -6);
    ctx.rotate(-0.7);
    ctx.fillStyle = '#5a3e24';
    rr(ctx, -16, -13, 32, 12, 4);
    ctx.fill();
    ctx.strokeStyle = '#241708';
    ctx.stroke();
    ctx.restore();
    const inner = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
    inner.addColorStop(0, 'rgba(255,235,170,0.6)');
    inner.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#7a5732';
    rr(ctx, -16, -13, 32, 12, 4);
    ctx.fill();
    ctx.strokeStyle = '#241708';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,180,110,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.lineTo(14, -8);
    ctx.stroke();
  }
  ctx.fillStyle = '#d8a848';
  ctx.fillRect(-15, -1, 30, 2.6);
  ctx.fillRect(-5, -13, 10, 10);
  ctx.fillStyle = '#3a2a12';
  ctx.fillRect(-1.6, -8, 3.2, 5);
  ctx.restore();
}

function drawTorch(ctx, x, y, t, band) {
  const flick = 1 + Math.sin(t * 9.1) * 0.12 + Math.sin(t * 14.7) * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(16,12,8,0.7)';
  ctx.fillRect(-1.6, -2, 3.2, 7);
  ctx.strokeStyle = '#6a5636';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, -2);
  ctx.stroke();
  ctx.fillStyle = '#3a2e1c';
  rr(ctx, -4, -5, 8, 4, 1.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,190,90,0.35)';
  ctx.beginPath();
  ctx.arc(0, -7, 9 * flick, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,140,50,0.7)';
  ctx.beginPath();
  ctx.ellipse(0, -8, 3.2, 5 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,244,200,0.95)';
  ctx.beginPath();
  ctx.ellipse(0, -9, 1.5, 2.6 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTraps(ctx, world) {
  for (const trap of world.traps) {
    ctx.save();
    ctx.translate(trap.x, trap.y);
    if (trap.armed) {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
      glow.addColorStop(0, 'rgba(255,120,90,0.15)');
      glow.addColorStop(1, 'rgba(255,120,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(18,13,15,0.8)';
      ctx.beginPath();
      ctx.ellipse(0, 3, 17, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? COLORS.bone : '#cfc7b2';
        ctx.beginPath();
        ctx.moveTo(i * 6.4 - 2.6, 7);
        ctx.lineTo(i * 6.4, -11 + Math.abs(i) * 1.8);
        ctx.lineTo(i * 6.4 + 2.6, 7);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(16,12,14,0.6)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 15, 8, 0, 0, Math.PI * 2);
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

function drawPlates(ctx, world) {
  for (const s of world.shortcuts) {
    const x = s.ax * CELL + CELL / 2;
    const y = s.ay * CELL + CELL / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = s.open ? 'rgba(168,245,207,0.8)' : 'rgba(190,205,190,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = s.open ? 'rgba(168,245,207,0.16)' : 'rgba(30,34,32,0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = s.open ? COLORS.mint : 'rgba(220,220,200,0.65)';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(4, 4);
    ctx.moveTo(4, -4);
    ctx.lineTo(-4, 4);
    ctx.stroke();
    if (!s.open) {
      const pulse = 0.3 + Math.sin(world.anim * 3 + s.ax) * 0.16;
      ctx.strokeStyle = `rgba(168,245,207,${pulse})`;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + Math.sin(world.anim * 2) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPortcullis(ctx, world) {
  for (const s of world.shortcuts) {
    if (s.open) continue;
    const horiz = s.bit === 2;
    const x = horiz ? (s.ax + 1) * CELL - 6 : s.ax * CELL + WALL;
    const y = horiz ? s.ay * CELL + WALL : (s.ay + 1) * CELL - 6;
    const w = horiz ? 12 : CELL - WALL * 2;
    const h = horiz ? CELL - WALL * 2 : 12;
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,12,0.65)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#9a8a62';
    ctx.lineWidth = 2;
    const bars = 4;
    for (let i = 1; i <= bars; i += 1) {
      ctx.beginPath();
      if (horiz) {
        ctx.moveTo(x, y + (h * i) / (bars + 1));
        ctx.lineTo(x + w, y + (h * i) / (bars + 1));
      } else {
        ctx.moveTo(x + (w * i) / (bars + 1), y);
        ctx.lineTo(x + (w * i) / (bars + 1), y + h);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = '#c8b47a';
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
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
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 54);
  glow.addColorStop(0, `rgba(168,245,207,${0.16 + open * 0.24})`);
  glow.addColorStop(1, 'rgba(168,245,207,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = open > 0.9 ? 'rgba(168,245,207,0.4)' : '#2a3340';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-len / 2, -10);
  ctx.lineTo(-len / 2, 10);
  ctx.moveTo(len / 2, -10);
  ctx.lineTo(len / 2, 10);
  ctx.stroke();
  ctx.strokeStyle = '#ffd894';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    const bx = -len / 2 + 6 + (i / 3) * (len - 12);
    ctx.beginPath();
    ctx.moveTo(bx, -14 - barsUp);
    ctx.lineTo(bx, 10 - barsUp);
    ctx.stroke();
    ctx.fillStyle = '#fff1c9';
    ctx.beginPath();
    ctx.moveTo(bx, 10 - barsUp);
    ctx.lineTo(bx - 2.4, 5.6 - barsUp);
    ctx.lineTo(bx + 2.4, 5.6 - barsUp);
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
  const open = world.gateOpen ? 1 : 0.35;
  ctx.save();
  ctx.translate(x, y);

  const halo = ctx.createRadialGradient(0, -12, 4, 0, -12, 82);
  halo.addColorStop(0, `rgba(190,255,224,${(seen ? 0.42 : 0.2) * (0.86 + Math.sin(t * 2) * 0.14) * open + 0.08})`);
  halo.addColorStop(0.5, 'rgba(120,235,190,0.14)');
  halo.addColorStop(1, 'rgba(80,200,160,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -12, 82, 0, Math.PI * 2);
  ctx.fill();

  // Steps down into the arch.
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i % 2 ? '#3f665c' : '#4a7568';
    ctx.fillRect(-24 + i * 3, 22 + i * 5, 48 - i * 6, 5);
    ctx.strokeStyle = 'rgba(168,245,207,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-24 + i * 3 + 0.5, 22 + i * 5 + 0.5, 47 - i * 6, 4);
  }

  // Banner pair flanking the arch.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 31, -26);
    ctx.fillStyle = '#2f5d50';
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.lineTo(6, 28);
    ctx.lineTo(0, 34);
    ctx.lineTo(-6, 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(168,245,207,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,130,0.9)';
    ctx.beginPath();
    ctx.arc(0, 10, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-5, -2, 10, 2.4);
    ctx.restore();
  }

  // Pillars with gold caps.
  for (const side of [-1, 1]) {
    const px = side * 27;
    ctx.fillStyle = '#2d4a44';
    ctx.fillRect(px - 4, -38, 8, 55);
    ctx.strokeStyle = '#9de6c6';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px - 4, -38, 8, 55);
    ctx.fillStyle = '#c9a457';
    ctx.fillRect(px - 6, -42, 12, 5);
    ctx.fillRect(px - 6, 15, 12, 5);
    ctx.fillStyle = 'rgba(255,246,210,0.8)';
    ctx.fillRect(px - 2, -36, 4, 3);
  }

  // Arch band.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3a6a5e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-27, 16);
  ctx.lineTo(-27, -20);
  ctx.quadraticCurveTo(0, -52, 27, -20);
  ctx.lineTo(27, 16);
  ctx.stroke();
  ctx.strokeStyle = '#a8f5cf';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,226,160,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Keystone.
  ctx.fillStyle = '#c9a457';
  ctx.beginPath();
  ctx.moveTo(0, -50);
  ctx.lineTo(6, -40);
  ctx.lineTo(0, -34);
  ctx.lineTo(-6, -40);
  ctx.closePath();
  ctx.fill();

  // The light inside the doorway.
  const inner = ctx.createLinearGradient(0, 18, 0, -26);
  inner.addColorStop(0, 'rgba(168,245,207,0.14)');
  inner.addColorStop(0.55, `rgba(210,255,232,${0.3 + open * 0.36})`);
  inner.addColorStop(1, 'rgba(255,246,210,0.95)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.moveTo(-15, 18);
  ctx.lineTo(-15, -12);
  ctx.quadraticCurveTo(0, -38, 15, -12);
  ctx.lineTo(15, 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,190,0.5)';
  for (let i = 0; i < 4; i += 1) ctx.fillRect(-12, 12 - i * 8, 24, 1.6);
  const spill = ctx.createLinearGradient(0, 18, 0, 60);
  spill.addColorStop(0, 'rgba(168,245,207,0.3)');
  spill.addColorStop(1, 'rgba(168,245,207,0)');
  ctx.fillStyle = spill;
  ctx.beginPath();
  ctx.moveTo(-18, 18);
  ctx.lineTo(18, 18);
  ctx.lineTo(30, 60);
  ctx.lineTo(-30, 60);
  ctx.closePath();
  ctx.fill();
  if (!world.gateOpen) {
    ctx.fillStyle = '#ffd166';
    rr(ctx, -7, -4, 14, 11, 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -4, 5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#1a1a12';
    ctx.fillRect(-1.4, 1, 2.8, 4);
  } else {
    ctx.fillStyle = 'rgba(168,245,207,0.9)';
    ctx.beginPath();
    ctx.arc(0, -33, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSentry(ctx, world, s) {
  const t = world.anim;
  const bob = Math.sin(s.bob) * 3;
  ctx.save();
  for (let i = s.trail.length - 1; i >= 0; i -= 1) {
    const tr = s.trail[i];
    const a = tr.a * (1 - i / s.trail.length) * 0.3;
    ctx.fillStyle = `rgba(255,120,140,${a})`;
    ctx.beginPath();
    ctx.arc(tr.x, tr.y + bob * 0.4, 8 - i * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(s.x, s.y + bob);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
  glow.addColorStop(0, 'rgba(255,120,150,0.4)');
  glow.addColorStop(0.5, 'rgba(220,80,120,0.14)');
  glow.addColorStop(1, 'rgba(180,50,100,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();
  // Wispy tail, robe, hood, eyes.
  ctx.fillStyle = 'rgba(120,70,130,0.5)';
  ctx.beginPath();
  ctx.moveTo(-9, 4);
  ctx.quadraticCurveTo(-4, 22 + Math.sin(t * 2 + s.bob) * 3, 0, 16);
  ctx.quadraticCurveTo(4, 22 + Math.cos(t * 2 + s.bob) * 3, 9, 4);
  ctx.closePath();
  ctx.fill();
  const body = ctx.createLinearGradient(0, -14, 0, 14);
  body.addColorStop(0, 'rgba(232,226,255,0.9)');
  body.addColorStop(0.55, 'rgba(196,150,220,0.8)');
  body.addColorStop(1, 'rgba(120,70,140,0.4)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(-12, -6, -9, 12);
  ctx.quadraticCurveTo(0, 18, 9, 12);
  ctx.quadraticCurveTo(12, -6, 0, -16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(24,14,30,0.9)';
  ctx.beginPath();
  ctx.arc(0, -8, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.warden;
  ctx.shadowColor = COLORS.warden;
  ctx.shadowBlur = 6;
  ctx.fillRect(-3.4, -9.4, 2.4, 2.4);
  ctx.fillRect(1, -9.4, 2.4, 2.4);
  ctx.shadowBlur = 0;
  // Chain fetters.
  ctx.strokeStyle = 'rgba(210,220,215,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-8, 2);
  ctx.quadraticCurveTo(-12, 8, -8, 13);
  ctx.moveTo(8, 2);
  ctx.quadraticCurveTo(12, 8, 8, 13);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const bob = p.bob;
  const speed = Math.min(1, p.walkSpeed / 236);
  ctx.save();
  ctx.translate(p.x, p.y + bob);

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 13.5, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();

  const lampA = p.aim;
  const lampX = Math.cos(lampA) * 17;
  const lampY = Math.sin(lampA) * 17 + Math.sin(p.swing * 3) * 2 - 2;

  // Cloak sway.
  const sway = Math.sin(p.bobPhase) * 2 * speed;
  const cloak = ctx.createLinearGradient(0, -12, 0, 13);
  cloak.addColorStop(0, '#28453d');
  cloak.addColorStop(1, '#152420');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.quadraticCurveTo(-13, -4, -11 + sway * 0.5, 12);
  ctx.quadraticCurveTo(-4, 15, 0, 13.5);
  ctx.quadraticCurveTo(4, 15, 11 + sway * 0.5, 12);
  ctx.quadraticCurveTo(13, -4, 0, -12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,14,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Scarf trailing away from the lantern.
  ctx.strokeStyle = '#b8543e';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.quadraticCurveTo(-8 - sway, -2, -13 - sway * 1.4, 6 + Math.sin(p.bobPhase) * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,180,140,0.4)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Hood.
  ctx.fillStyle = '#345449';
  ctx.beginPath();
  ctx.arc(0, -8, 9.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,14,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = 'rgba(150,210,180,0.3)';
  ctx.beginPath();
  ctx.arc(-2, -11, 7, Math.PI, Math.PI * 2);
  ctx.fill();
  const faceDir = p.facing;
  ctx.fillStyle = '#08100f';
  ctx.beginPath();
  ctx.arc(faceDir * 2.4, -7, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,214,140,0.95)';
  ctx.fillRect(faceDir * 1.6 - 2, -8.6, 1.7, 1.7);
  ctx.fillRect(faceDir * 1.6 + 1.1, -8.6, 1.7, 1.7);

  // Arm and lantern.
  ctx.strokeStyle = '#3d5d54';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(faceDir * 4, -1);
  ctx.lineTo(lampX * 0.8, lampY * 0.8);
  ctx.stroke();
  ctx.save();
  ctx.translate(lampX, lampY);
  const lg = ctx.createRadialGradient(0, 0, 1, 0, 0, 34);
  lg.addColorStop(0, 'rgba(255,225,160,0.85)');
  lg.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a30';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(0, -7.5);
  ctx.stroke();
  ctx.fillStyle = '#ffd98f';
  ctx.fillRect(-4, -7.5, 8, 10);
  ctx.strokeStyle = '#5a4318';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(-4, -7.5, 8, 10);
  ctx.fillStyle = '#fff6d8';
  ctx.fillRect(-2, -6, 3.4, 6.6);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(-0.6, -3, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (p.dashTime > 0) {
    ctx.strokeStyle = 'rgba(255,230,180,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-p.vx * 0.035, -p.vy * 0.035);
    ctx.lineTo(-p.vx * 0.08, -p.vy * 0.08);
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
  const glow = world.band.light;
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
  const c0x = Math.max(0, Math.floor(camX / CELL) - 1);
  const c0y = Math.max(0, Math.floor(camY / CELL) - 1);
  const c1x = Math.min(world.maze.w - 1, Math.floor((camX + FIELD.width) / CELL) + 1);
  const c1y = Math.min(world.maze.h - 1, Math.floor((camY + FIELD.height) / CELL) + 1);

  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, FIELD.width, FIELD.height);
  dctx.fillStyle = '#02040a';
  dctx.fillRect(0, 0, FIELD.width, FIELD.height);
  dctx.globalCompositeOperation = 'destination-out';
  dctx.fillStyle = `rgba(0,0,0,${(1 - LIGHT.memory).toFixed(3)})`;
  for (let cy = c0y; cy <= c1y; cy += 1) {
    for (let cx = c0x; cx <= c1x; cx += 1) {
      if (world.explored[cy * world.maze.w + cx]) dctx.fillRect(cx * CELL - camX, cy * CELL - camY, CELL + 1, CELL + 1);
    }
  }
  let grad = dctx.createRadialGradient(px, py, 2, px, py, radial);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.95)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  dctx.fillStyle = grad;
  dctx.beginPath();
  dctx.arc(px, py, radial, 0, Math.PI * 2);
  dctx.fill();
  const wedges = [{ w: 1.5, a: 0.3 }, { w: 1.18, a: 0.4 }, { w: 0.86, a: 0.55 }, { w: 0.5, a: 0.9 }];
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
  // Torch pools and the gate beacon cut the dark themselves.
  for (const torch of world.torches) {
    const tx = torch.x - camX;
    const ty = torch.y - camY;
    if (tx < -80 || tx > FIELD.width + 80 || ty < -80 || ty > FIELD.height + 80) continue;
    const r = 74 + Math.sin(world.anim * 8 + torch.phase) * 4;
    grad = dctx.createRadialGradient(tx, ty, 2, tx, ty, r);
    grad.addColorStop(0, 'rgba(0,0,0,0.8)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = grad;
    dctx.beginPath();
    dctx.arc(tx, ty, r, 0, Math.PI * 2);
    dctx.fill();
  }
  if (world.seenExit) {
    const ex = world.exit.x - camX;
    const ey = world.exit.y - camY;
    const strength = world.gateOpen ? 0.95 : 0.6;
    grad = dctx.createRadialGradient(ex, ey - 8, 2, ex, ey - 8, 88);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(0.5, `rgba(0,0,0,${strength * 0.6})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = grad;
    dctx.beginPath();
    dctx.arc(ex, ey - 8, 88, 0, Math.PI * 2);
    dctx.fill();
  }
  dctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darkCanvas, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(70,120,130,0.05)';
  for (let cy = c0y; cy <= c1y; cy += 1) {
    for (let cx = c0x; cx <= c1x; cx += 1) {
      if (world.explored[cy * world.maze.w + cx]) ctx.fillRect(cx * CELL - camX, cy * CELL - camY, CELL + 1, CELL + 1);
    }
  }
  const warm = ctx.createRadialGradient(px, py, 2, px, py, radial * 0.95);
  warm.addColorStop(0, rgbaA(glow.warm));
  warm.addColorStop(0.5, rgbaA(glow.warmMid));
  warm.addColorStop(1, rgbaA(glow.warm, 0));
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(px, py, radial * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.aim);
  const coneWarm = ctx.createRadialGradient(0, 0, 10, 0, 0, cone);
  coneWarm.addColorStop(0, rgbaA(glow.cone));
  coneWarm.addColorStop(0.6, rgbaA(glow.coneMid));
  coneWarm.addColorStop(1, rgbaA(glow.cone, 0));
  ctx.fillStyle = coneWarm;
  conePath(ctx, 0, 0, cone, half * 1.05);
  ctx.fill();
  ctx.restore();
  // Warm torch pools, light shafts and the exit beacon.
  for (const torch of world.torches) {
    const tx = torch.x - camX;
    const ty = torch.y - camY;
    if (tx < -90 || tx > FIELD.width + 90 || ty < -90 || ty > FIELD.height + 90) continue;
    const r = 88 + Math.sin(world.anim * 8 + torch.phase) * 5;
    const pool = ctx.createRadialGradient(tx, ty, 2, tx, ty, r);
    pool.addColorStop(0, rgbaA(glow.pool, glow.pool[3] + Math.sin(world.anim * 9 + torch.phase) * 0.03));
    pool.addColorStop(0.55, rgbaA(glow.poolMid));
    pool.addColorStop(1, rgbaA(glow.pool, 0));
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.fill();
    const shaft = ctx.createLinearGradient(tx, ty - 30, tx, ty - 190);
    shaft.addColorStop(0, rgbaA(glow.shaft));
    shaft.addColorStop(1, rgbaA(glow.shaft, 0));
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(tx - 7, ty - 12);
    ctx.lineTo(tx + 7, ty - 12);
    ctx.lineTo(tx + 22, ty - 190);
    ctx.lineTo(tx - 22, ty - 190);
    ctx.closePath();
    ctx.fill();
  }
  if (world.seenExit) {
    const ex = world.exit.x - camX;
    const ey = world.exit.y - camY;
    const beacon = ctx.createRadialGradient(ex, ey - 8, 4, ex, ey - 8, 110);
    beacon.addColorStop(0, 'rgba(168,245,207,0.34)');
    beacon.addColorStop(0.4, 'rgba(120,230,190,0.12)');
    beacon.addColorStop(1, 'rgba(100,220,180,0)');
    ctx.fillStyle = beacon;
    ctx.beginPath();
    ctx.arc(ex, ey - 8, 110, 0, Math.PI * 2);
    ctx.fill();
    const beam = ctx.createLinearGradient(ex, ey - 90, ex, ey - 260);
    beam.addColorStop(0, 'rgba(168,245,207,0.16)');
    beam.addColorStop(1, 'rgba(168,245,207,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(ex - 26, ey - 4);
    ctx.lineTo(ex + 26, ey - 4);
    ctx.lineTo(ex + 60, ey - 260);
    ctx.lineTo(ex - 60, ey - 260);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const vign = ctx.createRadialGradient(640, 360, 230, 640, 360, 760);
  vign.addColorStop(0, 'rgba(0,0,0,0)');
  vign.addColorStop(1, 'rgba(0,0,0,0.62)');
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
  drawPlates(ctx, world);
  drawPortcullis(ctx, world);
  drawTraps(ctx, world);
  drawGate(ctx, world);
  drawExit(ctx, world);
  for (const torch of world.torches) drawTorch(ctx, torch.x, torch.y, world.anim + torch.phase, world.band);
  for (const chest of world.chests) if (!chest.opened) drawChest(ctx, chest.x, chest.y, world.anim + chest.phase, false);
  for (const chest of world.chests) if (chest.opened) drawChest(ctx, chest.x, chest.y, world.anim, true);
  for (const gem of world.gems) if (!gem.taken) drawGem(ctx, gem.x, gem.y, world.anim + gem.phase);
  for (const key of world.keys) if (!key.taken) drawKey(ctx, key.x, key.y, world.anim + key.cx);
  for (const flask of world.flasks) if (!flask.taken) drawFlask(ctx, flask.x, flask.y, world.anim + flask.cy);
  for (const s of world.sentries) drawSentry(ctx, world, s);
  if (fx) fx.drawUnder(ctx);
  drawPlayer(ctx, world);
  if (fx) fx.drawOver(ctx);
  ctx.restore();
  drawDarkness(ctx, world);
  if (fx) fx.drawAmbient(ctx, world);
}
