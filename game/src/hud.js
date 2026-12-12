// The whole interface layer: the top status bar, the controls line and corner buttons, the title
// screen with its hanging lantern artwork and level select, the pause card, the level-complete card
// with stars, and the victory screen. Every clickable box is registered as a hotspot by id.

import { BANDS, COLORS, FIELD, FONT, HUD, OIL } from './config.js';
import { bandName, LAST_SET_LEVEL } from './levels.js';
import { rgba } from './render.js';
import { makeMaze } from './maze-gen.js';
import { Rng } from './rng.js';

let hotspots = [];

export function clearHotspots() {
  hotspots = [];
}

export function getHotspots() {
  return hotspots;
}

function addHotspot(id, x, y, w, h) {
  hotspots.push({ id, x, y, w, h });
}

export function hitTest(x, y) {
  for (let i = hotspots.length - 1; i >= 0; i -= 1) {
    const h = hotspots[i];
    if (x >= h.x && y >= h.y && x <= h.x + h.w && y <= h.y + h.h) return h.id;
  }
  return null;
}

function inside(box, pointer) {
  return pointer && pointer.x >= box.x && pointer.x <= box.x + box.w && pointer.y >= box.y && pointer.y <= box.y + box.h;
}

export function formatTime(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export function formatShort(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'left', baseline = 'alphabetic') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

function star(ctx, cx, cy, outer, inner, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function fmtScore(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function gemGlyph(ctx, x, y, s, color, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.8, -s * 0.2);
  ctx.lineTo(0, s);
  ctx.lineTo(-s * 0.8, -s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,255,255,0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function keyGlyph(ctx, x, y, scale, color, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -3, 4.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillRect(-1.3, 0, 2.6, 9.5);
  ctx.fillRect(1.2, 5.4, 4, 2.2);
  ctx.restore();
}

function drawButton(ctx, box, label, pointer, opts = {}) {
  const hover = inside(box, pointer);
  const big = opts.big;
  ctx.save();
  const grad = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  grad.addColorStop(0, hover ? '#ffe1a8' : '#ffd388');
  grad.addColorStop(1, hover ? '#f0b45f' : '#d99a46');
  ctx.fillStyle = grad;
  roundRect(ctx, box.x, box.y, box.w, box.h, big ? 12 : 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,20,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, box.x + 3, box.y + 3, box.w - 6, box.h * 0.42, big ? 8 : 6);
  ctx.fill();
  text(ctx, label, box.x + box.w / 2, box.y + box.h / 2 + 1, `800 ${big ? 20 : 14}px ${FONT.display}`, '#2a1c08', 'center', 'middle');
  ctx.restore();
}

/* ---------------------------------------------------------------------------- HUD bar ---- */

function oilColor(frac) {
  if (frac < 0.22) return '#ff7a5c';
  if (frac < 0.5) return '#ffb35c';
  return '#ffd28a';
}

export function drawHUD(ctx, world, ui) {
  const barH = HUD.barHeight;
  const band = world.band;
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, barH);
  grad.addColorStop(0, 'rgba(5,12,14,0.93)');
  grad.addColorStop(1, 'rgba(5,12,14,0.62)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, barH);
  ctx.strokeStyle = rgba(band.uiAccent, 0.28);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, barH - 0.5);
  ctx.lineTo(FIELD.width, barH - 0.5);
  ctx.stroke();
  const glowLine = ctx.createLinearGradient(0, 0, FIELD.width, 0);
  glowLine.addColorStop(0, 'rgba(255,205,130,0)');
  glowLine.addColorStop(0.3, 'rgba(255,205,130,0.28)');
  glowLine.addColorStop(0.7, 'rgba(255,205,130,0.22)');
  glowLine.addColorStop(1, 'rgba(255,205,130,0)');
  ctx.fillStyle = glowLine;
  ctx.fillRect(0, barH - 2, FIELD.width, 2);

  const labelFont = `700 10px ${FONT.body}`;
  const valueFont = `700 25px ${FONT.mono}`;
  const valueColor = '#f6eedc';

  // Level, band and eight depth pips.
  text(ctx, 'LEVEL', 24, 24, labelFont, rgba(band.uiAccent, 0.85));
  text(ctx, String(world.level).padStart(2, '0'), 24, 60, `800 32px ${FONT.display}`, valueColor);
  text(ctx, bandName(world.level).toUpperCase(), 82, 38, `700 11.5px ${FONT.body}`, rgba(band.uiAccent, 0.95));
  text(ctx, world.rules.endless ? 'ENDLESS DESCENT' : `DEPTH ${world.level} / ${LAST_SET_LEVEL}`, 82, 22, `600 9px ${FONT.body}`, 'rgba(190,205,200,0.6)');
  for (let i = 0; i < LAST_SET_LEVEL; i += 1) {
    ctx.fillStyle = i < Math.min(world.level, LAST_SET_LEVEL) ? rgba(band.uiAccent, 0.9) : 'rgba(170,190,185,0.2)';
    ctx.fillRect(82 + i * 10, 45, 7, 6);
  }
  divider(ctx, 190);

  // Time.
  text(ctx, 'TIME', 208, 24, labelFont, 'rgba(190,205,200,0.75)');
  text(ctx, formatTime(world.time), 208, 60, valueFont, valueColor);
  divider(ctx, 330);

  // Steps.
  text(ctx, 'STEPS', 348, 24, labelFont, 'rgba(190,205,200,0.75)');
  text(ctx, String(world.steps), 348, 60, valueFont, valueColor);
  divider(ctx, 428);

  // Keys.
  text(ctx, 'KEYS', 446, 24, labelFont, 'rgba(190,205,200,0.75)');
  const keyCount = world.keys.length;
  if (keyCount === 0) {
    text(ctx, 'OPEN', 446, 58, `800 19px ${FONT.display}`, COLORS.mint);
  } else {
    for (let i = 0; i < Math.min(keyCount, 3); i += 1) {
      keyGlyph(ctx, 454 + i * 22, 46, 1, i < world.keysHeld ? COLORS.gold : 'rgba(180,195,190,0.35)', i < world.keysHeld ? 1 : 0.65);
    }
    // Four or more keylights on endless depths: the pips would run into SCORE, so count instead.
    text(ctx, `${world.keysHeld}/${keyCount}`, keyCount > 3 ? 446 : 456 + keyCount * 22, 58, `800 18px ${FONT.mono}`, valueColor);
  }
  divider(ctx, 556);

  // Gems.
  text(ctx, 'GEMS', 574, 24, labelFont, 'rgba(170,230,240,0.8)');
  gemGlyph(ctx, 584, 47, 8, COLORS.gem);
  text(ctx, `${world.gemsTaken}/${world.gems.length}`, 598, 58, `800 18px ${FONT.mono}`, valueColor);
  divider(ctx, 668);

  // Oil.
  const frac = Math.max(0, Math.min(1, world.oil / OIL.max));
  const low = frac < 0.22;
  text(ctx, 'OIL', 686, 24, labelFont, low ? COLORS.danger : 'rgba(190,205,200,0.75)');
  const bx = 686;
  const by = 40;
  const bw = 116;
  const bh = 15;
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  roundRect(ctx, bx, by, bw, bh, 7);
  ctx.fill();
  const fill = ctx.createLinearGradient(bx, by, bx, by + bh);
  fill.addColorStop(0, low ? '#ff9a7a' : '#ffe0a4');
  fill.addColorStop(1, low ? '#d8402c' : '#e8a349');
  ctx.fillStyle = fill;
  if (frac > 0.01) {
    roundRect(ctx, bx + 2, by + 2, Math.max(4, (bw - 4) * frac), bh - 4, 5);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,235,200,0.35)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, bx, by, bw, bh, 7);
  ctx.stroke();
  if (low) {
    ctx.globalAlpha = 0.25 + Math.sin(world.anim * 7) * 0.2;
    ctx.fillStyle = '#ff5a3c';
    roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, 8);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  text(ctx, `${Math.round(world.oil)}%`, bx + bw + 10, 53, `700 14px ${FONT.mono}`, low ? COLORS.danger : '#ffe2b0');
  divider(ctx, 862);

  // Score.
  text(ctx, 'SCORE', 878, 24, labelFont, 'rgba(255,224,170,0.85)');
  text(ctx, fmtScore(world.score), 878, 60, `800 26px ${FONT.mono}`, '#ffe8b8');

  // Best time for this level.
  const best = ui.best ?? null;
  text(ctx, 'BEST', FIELD.width - 22, 24, labelFont, 'rgba(190,205,200,0.75)', 'right');
  text(ctx, best ? formatTime(best) : '--:--.-', FIELD.width - 22, 58, `700 19px ${FONT.mono}`, best ? '#e8d9b4' : 'rgba(200,210,205,0.45)', 'right');

  drawObjective(ctx, world);

  // Controls hint, bottom left.
  const hints = [
    ['WASD', 'move'],
    ['SHIFT', 'dash'],
    ['MOUSE', 'lantern'],
    ['CLICK', 'chalk'],
    ['M', 'mute'],
    ['ESC', 'pause'],
  ];
  let hx = 22;
  const hy = HUD.hintY;
  ctx.font = `600 11px ${FONT.body}`;
  for (const [key, action] of hints) {
    const kw = ctx.measureText(key).width + 12;
    ctx.fillStyle = 'rgba(8,16,18,0.55)';
    roundRect(ctx, hx, hy - 13, kw, 20, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,150,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, key, hx + 6, hy + 1, `700 10.5px ${FONT.body}`, 'rgba(255,224,170,0.92)');
    hx += kw + 6;
    text(ctx, action, hx, hy + 1, `500 11px ${FONT.body}`, 'rgba(200,214,208,0.65)');
    hx += ctx.measureText(action).width + 16;
  }

  // Corner buttons.
  drawIconButton(ctx, HUD.muteButton, ui.muted ? 'muted' : 'sound', ui.pointer);
  addHotspot('mute', HUD.muteButton.x - HUD.muteButton.r, HUD.muteButton.y - HUD.muteButton.r, HUD.muteButton.r * 2, HUD.muteButton.r * 2);
  drawIconButton(ctx, HUD.pauseButton, 'pause', ui.pointer);
  addHotspot('pause', HUD.pauseButton.x - HUD.pauseButton.r, HUD.pauseButton.y - HUD.pauseButton.r, HUD.pauseButton.r * 2, HUD.pauseButton.r * 2);

  ctx.restore();
}

function drawObjective(ctx, world) {
  const y = HUD.ribbonY;
  const h = 27;
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(8,20,22,0.9)');
  grad.addColorStop(1, 'rgba(6,14,16,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, FIELD.width, h);
  ctx.fillStyle = rgba(world.band.uiAccent, 0.55);
  ctx.fillRect(0, y + h - 1.4, FIELD.width, 1.4);
  text(ctx, 'OBJECTIVE', 24, y + 18, `700 9.5px ${FONT.body}`, rgba(world.band.uiAccent, 0.8));
  text(ctx, (world.objective || 'Reach the mint arch').toUpperCase(), 100, y + 18.5, `800 13px ${FONT.display}`, '#f4ecd8');
  let rx = FIELD.width - 22;
  text(ctx, `PAR ${formatShort(world.rules.par)}`, rx, y + 18, `600 10px ${FONT.mono}`, 'rgba(190,205,198,0.6)', 'right');
  rx -= 78;
  if (world.combo > 1) {
    ctx.fillStyle = 'rgba(126,240,255,0.16)';
    roundRect(ctx, rx - 66, y + 5, 64, 17, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(126,240,255,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, `COMBO \u00d7${world.combo}`, rx - 34, y + 18, `800 11px ${FONT.mono}`, COLORS.gem, 'center');
    rx -= 78;
  }
  text(ctx, `GEMS ${world.gemsTaken}/${world.gems.length}   CHESTS ${world.chestsOpened}/${world.chests.length}`, rx, y + 18, `600 10px ${FONT.body}`, 'rgba(210,224,214,0.6)', 'right');
}

export function drawToasts(ctx, toasts, anim) {
  if (!toasts || toasts.length === 0) return;
  let y = 128;
  for (let i = 0; i < Math.min(2, toasts.length); i += 1) {
    const t = toasts[i];
    const age = t.max - t.life;
    const alpha = Math.min(1, t.life / 0.35) * Math.min(1, age / 0.18 + 0.2);
    const slide = (1 - Math.min(1, age / 0.22)) * -14;
    const tw = Math.max(190, Math.min(520, ctx.measureText(t.title).width + 60));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(640 + slide, y);
    const g = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0);
    g.addColorStop(0, 'rgba(6,14,16,0)');
    g.addColorStop(0.18, 'rgba(6,14,16,0.82)');
    g.addColorStop(0.82, 'rgba(6,14,16,0.82)');
    g.addColorStop(1, 'rgba(6,14,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-tw / 2 - 20, -16 + Math.sin(anim * 4) * 0.5, tw + 40, 42);
    ctx.strokeStyle = 'rgba(255,214,150,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-tw / 2, 24);
    ctx.lineTo(tw / 2, 24);
    ctx.stroke();
    text(ctx, t.title, 0, 2, `800 20px ${FONT.display}`, t.color || '#ffe6b8', 'center');
    if (t.sub) text(ctx, t.sub, 0, 19, `600 10px ${FONT.body}`, 'rgba(168,245,207,0.85)', 'center');
    ctx.restore();
    y += 56;
  }
}

function divider(ctx, x) {
  ctx.strokeStyle = 'rgba(255,230,190,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, 20);
  ctx.lineTo(x, 64);
  ctx.stroke();
}

function drawIconButton(ctx, box, kind, pointer) {
  const hover = pointer && Math.hypot(pointer.x - box.x, pointer.y - box.y) < box.r + 4;
  ctx.save();
  ctx.fillStyle = hover ? 'rgba(255,220,160,0.22)' : 'rgba(8,16,18,0.6)';
  ctx.beginPath();
  ctx.arc(box.x, box.y, box.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hover ? 'rgba(255,220,160,0.75)' : 'rgba(255,220,160,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = '#ffe0a8';
  ctx.fillStyle = '#ffe0a8';
  ctx.lineWidth = 2;
  if (kind === 'pause') {
    ctx.fillRect(box.x - 5, box.y - 7, 3.4, 14);
    ctx.fillRect(box.x + 1.8, box.y - 7, 3.4, 14);
  } else {
    // Speaker.
    ctx.beginPath();
    ctx.moveTo(box.x - 8, box.y - 3);
    ctx.lineTo(box.x - 3, box.y - 3);
    ctx.lineTo(box.x + 2, box.y - 8);
    ctx.lineTo(box.x + 2, box.y + 8);
    ctx.lineTo(box.x - 3, box.y + 3);
    ctx.lineTo(box.x - 8, box.y + 3);
    ctx.closePath();
    ctx.fill();
    if (kind === 'muted') {
      ctx.beginPath();
      ctx.moveTo(box.x + 5, box.y - 4);
      ctx.lineTo(box.x + 11, box.y + 4);
      ctx.moveTo(box.x + 11, box.y - 4);
      ctx.lineTo(box.x + 5, box.y + 4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(box.x + 2, box.y, 7, -0.9, 0.9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------------ title screen ---- */

function drawLanternArt(ctx, cx, top, t, scale = 1) {
  const sway = Math.sin(t * 0.7) * 0.035;
  ctx.save();
  ctx.translate(cx, top);
  ctx.rotate(sway);

  // Chain.
  ctx.strokeStyle = 'rgba(210,190,150,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.ellipse(0, 8 + i * 15, 4, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.scale(scale, scale);
  ctx.translate(0, 88);
  const bob = Math.sin(t * 1.3) * 2;
  ctx.translate(0, bob);

  // Warm halo.
  const halo = ctx.createRadialGradient(0, 30, 6, 0, 30, 230);
  halo.addColorStop(0, 'rgba(255,198,112,0.42)');
  halo.addColorStop(0.4, 'rgba(255,170,80,0.14)');
  halo.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 30, 230, 0, Math.PI * 2);
  ctx.fill();

  // Metal cap and hook.
  ctx.strokeStyle = '#8d7444';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -52, 10, Math.PI * 0.15, Math.PI * 0.85, true);
  ctx.stroke();
  ctx.fillStyle = '#6b5732';
  ctx.beginPath();
  ctx.moveTo(-26, -40);
  ctx.lineTo(26, -40);
  ctx.lineTo(18, -54);
  ctx.lineTo(-18, -54);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a98c56';
  ctx.fillRect(-28, -42, 56, 5);

  // Glass housing.
  const glass = ctx.createLinearGradient(0, -38, 0, 62);
  glass.addColorStop(0, 'rgba(255,226,160,0.32)');
  glass.addColorStop(0.5, 'rgba(255,190,110,0.55)');
  glass.addColorStop(1, 'rgba(255,214,150,0.3)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-26, -36);
  ctx.lineTo(26, -36);
  ctx.lineTo(32, 54);
  ctx.lineTo(-32, 54);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#7c6238';
  ctx.lineWidth = 3.4;
  ctx.stroke();

  // Flame.
  ctx.save();
  ctx.translate(0, 22);
  const flick = Math.sin(t * 7.3) * 2 + Math.sin(t * 11.7) * 1.4;
  const flame = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  flame.addColorStop(0, 'rgba(255,255,232,0.98)');
  flame.addColorStop(0.35, 'rgba(255,224,150,0.9)');
  flame.addColorStop(0.75, 'rgba(255,150,60,0.3)');
  flame.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.ellipse(flick * 0.2, 0, 32, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,240,0.95)';
  ctx.beginPath();
  ctx.moveTo(0, -18 - flick * 0.3);
  ctx.quadraticCurveTo(9, 2, 0, 12);
  ctx.quadraticCurveTo(-9, 2, 0, -18 - flick * 0.3);
  ctx.fill();
  ctx.restore();

  // Glass bars.
  ctx.strokeStyle = 'rgba(90,70,40,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-9, -36);
  ctx.lineTo(-12, 54);
  ctx.moveTo(9, -36);
  ctx.lineTo(12, 54);
  ctx.stroke();

  // Base.
  ctx.fillStyle = '#6b5732';
  ctx.beginPath();
  ctx.moveTo(-34, 52);
  ctx.lineTo(34, 52);
  ctx.lineTo(26, 68);
  ctx.lineTo(-26, 68);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a98c56';
  ctx.fillRect(-30, 50, 60, 4);
  ctx.fillStyle = 'rgba(255,220,150,0.6)';
  ctx.beginPath();
  ctx.arc(0, 60, 3, 0, Math.PI * 2);
  ctx.fill();

  // Light shaft to the floor.
  const shaft = ctx.createLinearGradient(0, 60, 0, 300);
  shaft.addColorStop(0, 'rgba(255,200,120,0.12)');
  shaft.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(-34, 60);
  ctx.lineTo(-120, 300);
  ctx.lineTo(120, 300);
  ctx.lineTo(34, 60);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

let titleMazeCanvas = null;
let titleTorches = [];

function titleMazeLayer() {
  if (titleMazeCanvas) return titleMazeCanvas;
  const w = 17;
  const h = 13;
  const maze = makeMaze(w, h, new Rng(9), 0.3);
  const c = document.createElement('canvas');
  c.width = w * 64;
  c.height = h * 64;
  const g = c.getContext('2d');
  g.fillStyle = '#07100f';
  g.fillRect(0, 0, c.width, c.height);
  for (let cy = 0; cy < h; cy += 1) {
    for (let cx = 0; cx < w; cx += 1) {
      const x = cx * 64;
      const y = cy * 64;
      for (let sy = 0; sy < 2; sy += 1) {
        for (let sx = 0; sx < 2; sx += 1) {
          const t = (cx * 7 + cy * 11 + sx * 3 + sy * 5) % 5;
          g.fillStyle = t === 0 ? '#14241f' : '#11201c';
          g.fillRect(x + sx * 31 + 1, y + sy * 31 + 1, 29, 29);
        }
      }
      const mask = maze.cells[cy * w + cx];
      g.fillStyle = '#2b4038';
      if (mask & 1) g.fillRect(x, y, 64, 12);
      if (mask & 8) g.fillRect(x, y, 12, 64);
      if (cy === h - 1 && mask & 4) g.fillRect(x, y + 52, 64, 12);
      if (cx === w - 1 && mask & 2) g.fillRect(x + 52, y, 12, 64);
      if ((mask & 1) === 0) {
        g.fillStyle = 'rgba(255,200,120,0.09)';
        g.fillRect(x + 24, y + 4, 16, 26);
      }
    }
  }
  for (const [tx, ty] of [[3, 2], [12, 3], [5, 8], [10, 9], [14, 6]]) {
    const px = tx * 64 + 32;
    const py = ty * 64 + 40;
    const pool = g.createRadialGradient(px, py, 2, px, py, 96);
    pool.addColorStop(0, 'rgba(255,190,100,0.5)');
    pool.addColorStop(0.45, 'rgba(255,160,70,0.16)');
    pool.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = pool;
    g.beginPath();
    g.arc(px, py, 96, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,230,170,0.9)';
    g.fillRect(px - 2, py - 10, 4, 8);
    titleTorches.push({ x: px, y: py, phase: tx * 1.7 + ty });
  }
  titleMazeCanvas = c;
  return c;
}

function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, '#040b0c');
  g.addColorStop(0.55, '#071719');
  g.addColorStop(1, '#02080a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // A live maze behind the panel, panning slowly with torches burning in it.
  const layer = titleMazeLayer();
  const s = 1.38;
  const dx = -34 + Math.sin(t * 0.07) * 26;
  const dy = -128 + Math.cos(t * 0.05) * 18;
  ctx.save();
  ctx.globalAlpha = 0.95;
  ctx.drawImage(layer, dx, dy, layer.width * s, layer.height * s);
  for (const torch of titleTorches) {
    const tx = dx + torch.x * s;
    const ty = dy + torch.y * s;
    const flick = 0.85 + Math.sin(t * 8 + torch.phase) * 0.12;
    const pool = ctx.createRadialGradient(tx, ty, 2, tx, ty, 110 * flick);
    pool.addColorStop(0, 'rgba(255,196,110,0.34)');
    pool.addColorStop(0.5, 'rgba(255,160,70,0.09)');
    pool.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(tx, ty, 110 * flick, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(3,9,10,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const glow = ctx.createRadialGradient(640, 250, 20, 640, 250, 520);
  glow.addColorStop(0, 'rgba(255,180,90,0.18)');
  glow.addColorStop(0.5, 'rgba(180,130,70,0.06)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  for (let i = 0; i < 58; i += 1) {
    const seed = i * 977;
    const x = ((seed * 37) % FIELD.width) + Math.sin(t * 0.4 + i) * 18;
    const y = FIELD.height - ((seed * 13 + t * (10 + (i % 5) * 4)) % FIELD.height);
    ctx.fillStyle = `rgba(255,220,170,${0.06 + (i % 4) * 0.04})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + (i % 3) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  const vign = ctx.createRadialGradient(640, 380, 200, 640, 380, 780);
  vign.addColorStop(0, 'rgba(0,0,0,0)');
  vign.addColorStop(1, 'rgba(0,0,0,0.74)');
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

export function drawTitle(ctx, app) {
  const t = app.anim;
  drawBackdrop(ctx, t);
  drawLanternArt(ctx, FIELD.width / 2, 18, t, 0.92);

  // Display title.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 84px ${FONT.display}`;
  ctx.letterSpacing = '12px';
  const titleGrad = ctx.createLinearGradient(0, 300, 0, 360);
  titleGrad.addColorStop(0, '#fff3d4');
  titleGrad.addColorStop(0.5, '#ffd9a0');
  titleGrad.addColorStop(1, '#e0a55c');
  ctx.fillStyle = titleGrad;
  ctx.shadowColor = 'rgba(255,170,80,0.55)';
  ctx.shadowBlur = 30;
  ctx.fillText('LANTERNFALL', 640, 336);
  ctx.shadowBlur = 0;
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `700 15px ${FONT.body}`;
  ctx.letterSpacing = '9px';
  ctx.fillStyle = 'rgba(180,235,205,0.9)';
  ctx.fillText('THE SUNKEN MAZE', 646, 382);
  ctx.restore();

  const pulse = 0.65 + Math.sin(t * 2.6) * 0.35;
  text(ctx, 'CLICK OR PRESS ENTER TO DESCEND', 640, 420, `700 15px ${FONT.body}`, `rgba(255,230,190,${pulse})`, 'center');

  // How-to-play panel.
  const px = 170;
  const py = 442;
  const pw = 940;
  const ph = 164;
  ctx.save();
  ctx.fillStyle = 'rgba(6,16,18,0.72)';
  roundRect(ctx, px, py, pw, ph, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,150,0.24)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,210,140,0.5)';
  ctx.fillRect(px + 28, py + 26, 36, 2);

  text(ctx, 'HOW TO PLAY', px + 74, py + 33, `700 12px ${FONT.body}`, 'rgba(255,220,170,0.9)');
  const lines = [
    'Keylights sleep in the dead ends. Find every one.',
    'The gold gate lifts when your ring is full.',
    'Reach the mint arch before the lantern oil burns dry.',
    'Wrong turns cost oil and time. Spikes cost seconds.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, px + 30, py + 62 + i * 22, `500 14px ${FONT.body}`, i === 2 ? 'rgba(168,245,207,0.95)' : 'rgba(226,235,228,0.82)');
  });

  const controlsX = px + 540;
  const controls = [
    ['WASD / ARROWS', 'move'],
    ['MOUSE', 'aim lantern'],
    ['SHIFT', 'short dash'],
    ['LEFT CLICK', 'drop chalk'],
    ['M', 'mute sound'],
    ['ESC', 'pause'],
  ];
  controls.forEach(([key, action], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = controlsX + col * 195;
    const y = py + 60 + row * 28;
    text(ctx, key, x, y, `700 11px ${FONT.body}`, 'rgba(255,224,170,0.92)');
    text(ctx, action, x, y + 12, `500 11px ${FONT.body}`, 'rgba(190,205,198,0.72)');
  });
  ctx.restore();

  // Level select.
  text(ctx, 'DESCEND AT', 640, 632, `700 10px ${FONT.body}`, 'rgba(190,205,198,0.7)', 'center');
  const count = LAST_SET_LEVEL;
  const size = 38;
  const gap = 12;
  const totalW = count * size + (count - 1) * gap;
  let bx = 640 - totalW / 2;
  for (let i = 1; i <= count; i += 1) {
    const unlocked = i <= app.unlocked;
    const box = { x: bx, y: 644, w: size, h: size };
    const hover = unlocked && inside(box, app.pointer);
    ctx.save();
    if (unlocked) {
      const g = ctx.createLinearGradient(bx, 644, bx, 644 + size);
      g.addColorStop(0, hover ? 'rgba(255,224,170,0.95)' : 'rgba(255,214,150,0.85)');
      g.addColorStop(1, hover ? 'rgba(226,160,80,0.95)' : 'rgba(190,130,60,0.85)');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = 'rgba(22,34,34,0.85)';
    }
    roundRect(ctx, bx, 644, size, size, 7);
    ctx.fill();
    ctx.strokeStyle = unlocked ? 'rgba(90,60,20,0.8)' : 'rgba(120,150,140,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (unlocked) {
      text(ctx, String(i), bx + size / 2, 664, `800 16px ${FONT.mono}`, '#33220c', 'center', 'middle');
      if (app.bests && app.bests[i]) {
        text(ctx, formatShort(app.bests[i]), bx + size / 2, 676, `600 8px ${FONT.mono}`, 'rgba(70,45,14,0.75)', 'center', 'middle');
      }
    } else {
      // Little lock.
      ctx.strokeStyle = 'rgba(170,190,185,0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx + size / 2, 661, 4, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(170,190,185,0.45)';
      ctx.fillRect(bx + size / 2 - 5, 661, 10, 8);
    }
    if (unlocked) addHotspot(`level${i}`, bx, 644, size, size);
    bx += size + gap;
  }
  ctx.restore();

  text(ctx, 'A lantern keeper descends. The maze keeps the light.', 640, 706, `500 11px ${FONT.body}`, 'rgba(160,185,178,0.5)', 'center');
}

/* --------------------------------------------------------------------------- overlays ---- */

export function drawPause(ctx, app) {
  ctx.fillStyle = 'rgba(2,6,8,0.66)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const w = 430;
  const h = 320;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(8,18,20,0.94)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,150,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, 'LANTERN DOWN', 640, y + 54, `800 26px ${FONT.display}`, '#ffe6b8', 'center');
  text(ctx, 'The maze waits.', 640, y + 78, `500 13px ${FONT.body}`, 'rgba(190,205,198,0.7)', 'center');
  const rows = [
    ['Time', formatTime(app.world.time)],
    ['Steps', String(app.world.steps)],
    ['Keys', `${app.world.keysHeld} / ${app.world.keys.length}`],
    ['Oil', `${Math.round(app.world.oil)}%`],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, x + 60, y + 122 + i * 26, `600 13px ${FONT.body}`, 'rgba(190,205,198,0.7)');
    text(ctx, value, x + w - 60, y + 122 + i * 26, `700 14px ${FONT.mono}`, '#f2ead9', 'right');
  });
  const resume = { x: x + 40, y: y + h - 70, w: w - 80, h: 44 };
  drawButton(ctx, resume, 'RESUME  (ESC)', app.pointer, { big: true });
  addHotspot('resume', resume.x, resume.y, resume.w, resume.h);
  text(ctx, 'R restart    T title', 640, y + h - 14, `500 11px ${FONT.body}`, 'rgba(190,205,198,0.55)', 'center');
  ctx.restore();
}

export function drawStars(ctx, cx, cy, earned, scale = 1) {
  for (let i = 0; i < 3; i += 1) {
    const x = cx + (i - 1) * 52 * scale;
    const filled = i < earned;
    ctx.save();
    if (filled) {
      ctx.shadowColor = 'rgba(255,200,90,0.8)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = COLORS.gold;
    } else {
      ctx.fillStyle = 'rgba(120,140,135,0.18)';
    }
    star(ctx, x, cy, 20 * scale, 9 * scale);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (filled) {
      ctx.strokeStyle = '#fff1c4';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}

export function drawComplete(ctx, app) {
  const world = app.world;
  const res = world.result || { score: world.score, gems: world.gemsTaken, chests: world.chestsOpened };
  const t = app.anim || 0;
  ctx.fillStyle = 'rgba(2,6,8,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Confetti and drifting motes behind the card.
  ctx.save();
  for (let i = 0; i < 54; i += 1) {
    const seed = i * 733;
    const x = ((seed * 53) % FIELD.width) + Math.sin(t * 1.2 + i) * 26;
    const y = ((seed * 29 + t * (34 + (i % 7) * 9)) % (FIELD.height + 40)) - 20;
    const col = i % 3 === 0 ? COLORS.gold : i % 3 === 1 ? COLORS.mint : '#9fe8c4';
    ctx.globalAlpha = 0.26 + (i % 5) * 0.08;
    ctx.fillStyle = col;
    ctx.fillRect(x, y, 2.4 + (i % 3), 4 + (i % 4));
  }
  ctx.restore();
  const glow = ctx.createRadialGradient(640, 330, 20, 640, 330, 460);
  glow.addColorStop(0, 'rgba(168,245,207,0.18)');
  glow.addColorStop(1, 'rgba(168,245,207,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  const w = 620;
  const h = 464;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2 + 2;
  ctx.save();
  ctx.fillStyle = 'rgba(7,17,19,0.96)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(168,245,207,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,215,150,0.18)';
  roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 14);
  ctx.stroke();
  // Gold corner ornaments.
  for (const [ox, oy, sx, sy] of [[14, 14, 1, 1], [w - 14, 14, -1, 1], [14, h - 14, 1, -1], [w - 14, h - 14, -1, -1]]) {
    ctx.strokeStyle = 'rgba(255,214,150,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + ox, y + oy + 16 * sy);
    ctx.lineTo(x + ox, y + oy);
    ctx.lineTo(x + ox + 16 * sx, y + oy);
    ctx.stroke();
  }

  text(ctx, 'LEVEL COMPLETE', 640, y + 44, `800 30px ${FONT.display}`, '#f6ecd6', 'center');
  text(ctx, `${bandName(world.level).toUpperCase()}  ·  DEPTH ${world.level}`, 640, y + 66, `600 11px ${FONT.body}`, 'rgba(168,245,207,0.8)', 'center');
  drawStars(ctx, 640, y + 104, world.stars, 1.05);

  // The stats grid: two rows of three.
  const cells = [
    ['TIME', formatTime(world.completeTime), `par ${formatShort(world.rules.par)}`],
    ['STEPS', String(world.steps), ''],
    ['OIL LEFT', `${Math.round(world.oil)}%`, ''],
    ['GEMS', `${res.gems ?? 0} / ${world.gems.length}`, ''],
    ['CHESTS', `${res.chests ?? 0} / ${world.chests.length}`, ''],
    ['SCORE', fmtScore(res.score ?? world.score), ''],
  ];
  const cw = (w - 72) / 3;
  cells.forEach(([label, value, note], i) => {
    const cx2 = x + 36 + (i % 3) * cw + cw / 2;
    const ry = y + 148 + Math.floor(i / 3) * 62;
    text(ctx, label, cx2, ry, `700 10px ${FONT.body}`, 'rgba(190,205,198,0.62)', 'center');
    text(ctx, value, cx2, ry + 24, `700 21px ${FONT.mono}`, i === 5 ? '#ffe8b8' : '#f6eedc', 'center');
    if (note) text(ctx, note, cx2, ry + 36, `500 9.5px ${FONT.body}`, 'rgba(190,205,198,0.5)', 'center');
    if (i % 3 !== 2) {
      ctx.strokeStyle = 'rgba(255,235,200,0.1)';
      ctx.beginPath();
      ctx.moveTo(x + 36 + (i % 3 + 1) * cw, ry - 14);
      ctx.lineTo(x + 36 + (i % 3 + 1) * cw, ry + 40);
      ctx.stroke();
    }
  });
  ctx.strokeStyle = 'rgba(255,235,200,0.1)';
  ctx.beginPath();
  ctx.moveTo(x + 40, y + 186);
  ctx.lineTo(x + w - 40, y + 186);
  ctx.stroke();

  const best = app.bests && app.bests[world.level];
  const note = world.level >= LAST_SET_LEVEL
    ? 'THE SUNKEN MAZE IS CLEARED'
    : `FLOOR ${world.level + 1} UNLOCKED`;
  text(ctx, note, 640, y + 280, `800 12px ${FONT.display}`, '#a8f5cf', 'center');
  text(ctx, best ? `BEST ${formatTime(best)}` : 'FIRST DESCENT', 640, y + 298, `600 10px ${FONT.body}`, 'rgba(255,214,150,0.75)', 'center');

  const next = { x: x + 52, y: y + 318, w: w - 104, h: 50 };
  const label = world.level >= LAST_SET_LEVEL ? 'FACE THE ENDLESS DEEP' : `NEXT LEVEL ${world.level + 1}`;
  drawButton(ctx, next, label, app.pointer, { big: true });
  addHotspot('next', next.x, next.y, next.w, next.h);
  text(ctx, 'R replay this level      T title', 640, y + 398, `500 11px ${FONT.body}`, 'rgba(190,205,198,0.55)', 'center');
  ctx.restore();
}

export function drawVictory(ctx, app) {
  ctx.fillStyle = 'rgba(2,6,8,0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const glow = ctx.createRadialGradient(640, 300, 20, 640, 300, 480);
  glow.addColorStop(0, 'rgba(255,220,150,0.2)');
  glow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  text(ctx, 'YOU ESCAPED', 640, 190, `700 14px ${FONT.body}`, 'rgba(168,245,207,0.9)', 'center');
  text(ctx, 'THE SUNKEN MAZE', 640, 236, `800 46px ${FONT.display}`, '#ffe6b8', 'center');

  drawStars(ctx, 640, 292, 3, 1.2);

  const stats = app.victory || { total: 0, steps: 0 };
  const rows = [
    ['TOTAL TIME', formatShort(stats.total)],
    ['STEPS WALKED', String(stats.steps)],
    ['DEPTHS CLEARED', '8'],
  ];
  rows.forEach(([label, value], i) => {
    const ry = 344 + i * 28;
    text(ctx, label, 460, ry, `600 12px ${FONT.body}`, 'rgba(190,205,198,0.72)');
    text(ctx, value, 820, ry, `700 16px ${FONT.mono}`, '#f6eedc', 'right');
  });

  const next = { x: 430, y: 470, w: 420, h: 52 };
  drawButton(ctx, next, 'DESCEND INTO ENDLESS', app.pointer, { big: true });
  addHotspot('next', next.x, next.y, next.w, next.h);
  text(ctx, 'The maze goes deeper than eight floors.', 640, 552, `500 12px ${FONT.body}`, 'rgba(190,205,198,0.6)', 'center');
}

export function drawToast(ctx, title, sub, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const y = 150;
  const g = ctx.createLinearGradient(0, y - 40, 0, y + 40);
  g.addColorStop(0, 'rgba(4,10,12,0)');
  g.addColorStop(0.5, 'rgba(4,10,12,0.7)');
  g.addColorStop(1, 'rgba(4,10,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - 40, FIELD.width, 84);
  text(ctx, title, 640, y + 4, `800 26px ${FONT.display}`, '#ffe6b8', 'center');
  text(ctx, sub, 640, y + 26, `600 11px ${FONT.body}`, 'rgba(168,245,207,0.85)', 'center');
  ctx.restore();
}

export { BANDS, OIL };
