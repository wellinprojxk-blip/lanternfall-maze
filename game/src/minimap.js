// The fog-of-war minimap: a parchment panel that fills in as the keeper explores. Walls are ink
// lines, the player is a gold dot, the exit a mint diamond once seen, chalk marks tiny mint specks.

import { CELL, COLORS, FONT, HUD } from './config.js';
import { hash2d } from './rng.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function minimapLayout(world) {
  const panel = HUD.minimap;
  const inner = panel.w - panel.pad * 2;
  const cell = Math.min(inner / world.maze.w, 10.5);
  const mapW = cell * world.maze.w;
  const mapH = cell * world.maze.h;
  return {
    x: panel.x,
    y: panel.y,
    w: panel.w,
    h: panel.header + mapH + panel.pad + 6,
    cell,
    mapW,
    mapH,
    mapX: panel.x + (panel.w - mapW) / 2,
    mapY: panel.y + panel.header + 2,
  };
}

export function drawMinimap(ctx, world) {
  const layout = minimapLayout(world);
  const maze = world.maze;
  const pct = Math.round((world.exploredCount / (maze.w * maze.h)) * 100);

  ctx.save();
  // Shadow and parchment.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, layout.x + 4, layout.y + 6, layout.w, layout.h, 10);
  ctx.fill();
  const paper = ctx.createLinearGradient(layout.x, layout.y, layout.x + layout.w, layout.y + layout.h);
  paper.addColorStop(0, '#eddfbd');
  paper.addColorStop(0.55, COLORS.paper);
  paper.addColorStop(1, '#d9c59c');
  ctx.fillStyle = paper;
  roundRect(ctx, layout.x, layout.y, layout.w, layout.h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,68,40,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90,68,40,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, layout.x + 4, layout.y + 4, layout.w - 8, layout.h - 8, 8);
  ctx.stroke();

  // Age stains in the paper.
  for (let i = 0; i < 9; i += 1) {
    const hx = hash2d(i, 3, 71);
    const hy = hash2d(i, 9, 73);
    ctx.fillStyle = `rgba(120,92,52,${0.03 + hx * 0.05})`;
    ctx.beginPath();
    ctx.ellipse(layout.x + 16 + hx * (layout.w - 32), layout.y + 20 + hy * (layout.h - 40), 10 + hx * 26, 6 + hy * 14, hx * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Header.
  ctx.fillStyle = COLORS.paperInk;
  ctx.font = `700 12px ${FONT.body}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.letterSpacing = '2px';
  ctx.fillText('MAP', layout.x + 16, layout.y + 19);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'right';
  ctx.font = `600 11px ${FONT.mono}`;
  ctx.fillStyle = 'rgba(74,58,38,0.8)';
  ctx.fillText(`${pct}% FOUND`, layout.x + layout.w - 16, layout.y + 19);
  ctx.strokeStyle = 'rgba(74,58,38,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(layout.x + 14, layout.y + 30);
  ctx.lineTo(layout.x + layout.w - 14, layout.y + 30);
  ctx.stroke();

  // Cells: explored lifts out of the parchment, unexplored stays shaded.
  const cell = layout.cell;
  for (let cy = 0; cy < maze.h; cy += 1) {
    for (let cx = 0; cx < maze.w; cx += 1) {
      const idx = cy * maze.w + cx;
      const x = layout.mapX + cx * cell;
      const y = layout.mapY + cy * cell;
      if (world.explored[idx]) {
        ctx.fillStyle = 'rgba(252,245,224,0.92)';
        ctx.fillRect(x, y, cell + 0.5, cell + 0.5);
      } else {
        ctx.fillStyle = 'rgba(96,74,44,0.13)';
        ctx.fillRect(x, y, cell + 0.5, cell + 0.5);
      }
    }
  }

  // Ink walls on explored cells only, so the map draws itself as you go.
  ctx.strokeStyle = 'rgba(54,40,24,0.9)';
  ctx.lineWidth = Math.max(1, cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let cy = 0; cy < maze.h; cy += 1) {
    for (let cx = 0; cx < maze.w; cx += 1) {
      if (!world.explored[cy * maze.w + cx]) continue;
      const mask = maze.cells[cy * maze.w + cx];
      const x = layout.mapX + cx * cell;
      const y = layout.mapY + cy * cell;
      if (mask & 1) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + cell, y);
      }
      if (mask & 2) {
        ctx.moveTo(x + cell, y);
        ctx.lineTo(x + cell, y + cell);
      }
      if (mask & 4) {
        ctx.moveTo(x, y + cell);
        ctx.lineTo(x + cell, y + cell);
      }
      if (mask & 8) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + cell);
      }
    }
  }
  ctx.stroke();

  // Exit: a mint diamond once seen, with its doorway.
  if (world.seenExit) {
    const ex = layout.mapX + (world.exit.cx + 0.5) * cell;
    const ey = layout.mapY + (world.exit.cy + 0.5) * cell;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.mint;
    ctx.shadowColor = COLORS.mint;
    ctx.shadowBlur = 7;
    const s = Math.max(2.2, cell * 0.36);
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(24,72,56,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.restore();
    if (!world.gateOpen) {
      ctx.fillStyle = 'rgba(74,58,38,0.85)';
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
    }
  }

  // Keys, flasks and chalk.
  for (let i = 0; i < world.keys.length; i += 1) {
    const key = world.keys[i];
    if (key.taken || !world.seenKeys[i]) continue;
    const kx = layout.mapX + (key.cx + 0.5) * cell;
    const ky = layout.mapY + (key.cy + 0.5) * cell;
    ctx.fillStyle = COLORS.gold;
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.arc(kx - cell * 0.12, ky, Math.max(1.5, cell * 0.17), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(kx - cell * 0.12, ky, Math.max(1, cell * 0.1), cell * 0.3);
    ctx.shadowBlur = 0;
  }
  for (const flask of world.flasks) {
    if (flask.taken || !world.explored[flask.cy * maze.w + flask.cx]) continue;
    ctx.fillStyle = '#d08a34';
    ctx.beginPath();
    ctx.arc(layout.mapX + (flask.cx + 0.5) * cell, layout.mapY + (flask.cy + 0.5) * cell, Math.max(1.2, cell * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }
  // Chests: a small gilt box once their cell is known.
  for (const chest of world.chests) {
    if (chest.opened || !world.explored[chest.cy * maze.w + chest.cx]) continue;
    const cx2 = layout.mapX + (chest.cx + 0.5) * cell;
    const cy2 = layout.mapY + (chest.cy + 0.5) * cell;
    const s = Math.max(2.6, cell * 0.3);
    ctx.fillStyle = '#b5762f';
    ctx.fillRect(cx2 - s / 2, cy2 - s / 2, s, s);
    ctx.fillStyle = '#f0c574';
    ctx.fillRect(cx2 - s / 2, cy2 - s / 6, s, Math.max(1, s / 4));
    ctx.strokeStyle = 'rgba(52,34,16,0.9)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(cx2 - s / 2, cy2 - s / 2, s, s);
  }
  // Ghost wardens: red dots with a soft halo, moving as they do.
  for (const s of world.sentries) {
    const sx = layout.mapX + (s.x / CELL) * cell;
    const sy = layout.mapY + (s.y / CELL) * cell;
    ctx.fillStyle = 'rgba(255,90,110,0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(3.4, cell * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e83e58';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.8, cell * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
  // Pressure plates still waiting: a tiny mint ring.
  for (const s of world.shortcuts) {
    if (s.open) continue;
    ctx.strokeStyle = 'rgba(40,140,110,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(layout.mapX + (s.ax + 0.5) * cell, layout.mapY + (s.ay + 0.5) * cell, Math.max(2, cell * 0.22), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const mark of world.chalk) {
    ctx.fillStyle = 'rgba(38,122,96,0.9)';
    ctx.beginPath();
    ctx.arc(layout.mapX + (mark.x / CELL) * cell, layout.mapY + (mark.y / CELL) * cell, Math.max(0.9, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  // The keeper.
  const px = layout.mapX + (world.player.x / CELL) * cell;
  const py = layout.mapY + (world.player.y / CELL) * cell;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.4, cell * 0.28), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8902a';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(1.5, cell * 0.18), 0, Math.PI * 2);
  ctx.fill();

  // Border ticks, like a hand-drawn chart.
  ctx.strokeStyle = 'rgba(74,58,38,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i += 1) {
    const tx = layout.mapX + (layout.mapW / 6) * i;
    ctx.beginPath();
    ctx.moveTo(tx, layout.mapY - 3);
    ctx.lineTo(tx, layout.mapY - 1);
    ctx.moveTo(tx, layout.mapY + layout.mapH + 1);
    ctx.lineTo(tx, layout.mapY + layout.mapH + 3);
    ctx.stroke();
  }
  ctx.restore();
}

export { roundRect };
