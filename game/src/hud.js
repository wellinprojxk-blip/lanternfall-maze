// The whole interface layer: the top status bar, the controls line and corner buttons, the title
// screen with its hanging lantern artwork and level select, the pause card, the level-complete card
// with stars, and the victory screen. Every clickable box is registered as a hotspot by id.

import { BANDS, COLORS, FIELD, FONT, HUD, OIL } from './config.js';
import { bandName, LAST_SET_LEVEL } from './levels.js';
import { rgba } from './render.js';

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
  const valueFont = `700 27px ${FONT.mono}`;
  const valueColor = '#f6eedc';

  // Level and band.
  text(ctx, 'LEVEL', 26, 26, labelFont, rgba(band.uiAccent, 0.85));
  text(ctx, String(world.level).padStart(2, '0'), 26, 62, `800 34px ${FONT.display}`, valueColor);
  text(ctx, bandName(world.level).toUpperCase(), 86, 58, `700 13px ${FONT.body}`, rgba(band.uiAccent, 0.95));
  text(ctx, world.rules.endless ? 'ENDLESS DESCENT' : `DEPTH ${world.level} / ${LAST_SET_LEVEL}`, 86, 30, `600 9.5px ${FONT.body}`, 'rgba(190,205,200,0.6)');
  divider(ctx, 210);

  // Time.
  text(ctx, 'TIME', 232, 26, labelFont, 'rgba(190,205,200,0.75)');
  text(ctx, formatTime(world.time), 232, 62, valueFont, valueColor);
  divider(ctx, 372);

  // Steps.
  text(ctx, 'STEPS', 392, 26, labelFont, 'rgba(190,205,200,0.75)');
  text(ctx, String(world.steps), 392, 62, valueFont, valueColor);
  divider(ctx, 540);

  // Keys.
  text(ctx, 'KEYS', 560, 26, labelFont, 'rgba(190,205,200,0.75)');
  const keyCount = world.keys.length;
  if (keyCount === 0) {
    text(ctx, 'GATE OPEN', 560, 59, `800 19px ${FONT.display}`, COLORS.mint);
  } else {
    for (let i = 0; i < keyCount; i += 1) {
      keyGlyph(ctx, 570 + i * 24, 48, 1, i < world.keysHeld ? COLORS.gold : 'rgba(180,195,190,0.35)', i < world.keysHeld ? 1 : 0.65);
    }
    text(ctx, `${world.keysHeld}/${keyCount}`, 570 + keyCount * 24 + 8, 59, `800 22px ${FONT.mono}`, valueColor);
  }
  divider(ctx, 720);

  // Oil.
  const frac = Math.max(0, Math.min(1, world.oil / OIL.max));
  const low = frac < 0.22;
  text(ctx, 'OIL', 740, 26, labelFont, low ? COLORS.danger : 'rgba(190,205,200,0.75)');
  const bx = 740;
  const by = 40;
  const bw = 200;
  const bh = 16;
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  roundRect(ctx, bx, by, bw, bh, 8);
  ctx.fill();
  const fill = ctx.createLinearGradient(bx, by, bx, by + bh);
  fill.addColorStop(0, low ? '#ff9a7a' : '#ffe0a4');
  fill.addColorStop(1, low ? '#d8402c' : '#e8a349');
  ctx.fillStyle = fill;
  if (frac > 0.01) {
    roundRect(ctx, bx + 2, by + 2, Math.max(4, (bw - 4) * frac), bh - 4, 6);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,235,200,0.35)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, bx, by, bw, bh, 8);
  ctx.stroke();
  if (low) {
    ctx.globalAlpha = 0.25 + Math.sin(world.anim * 7) * 0.2;
    ctx.fillStyle = '#ff5a3c';
    roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, 9);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  text(ctx, `${Math.round(world.oil)}%`, bx + bw + 10, 54, `700 15px ${FONT.mono}`, low ? COLORS.danger : '#ffe2b0');

  // Best time for this level.
  const best = ui.best ?? null;
  text(ctx, 'BEST', FIELD.width - 24, 26, labelFont, 'rgba(190,205,200,0.75)', 'right');
  text(ctx, best ? formatTime(best) : '--:--.-', FIELD.width - 24, 58, `700 21px ${FONT.mono}`, best ? '#e8d9b4' : 'rgba(200,210,205,0.45)', 'right');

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

function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, '#040b0c');
  g.addColorStop(0.55, '#071719');
  g.addColorStop(1, '#02080a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Faint masonry in the dark behind the title.
  for (let y = 0; y < FIELD.height; y += 72) {
    for (let x = -40; x < FIELD.width; x += 96) {
      const off = (y / 72) % 2 === 0 ? 0 : 48;
      const shadeTone = 0.018 + ((x * 7 + y * 13) % 7) * 0.004;
      ctx.fillStyle = `rgba(120,190,170,${shadeTone})`;
      ctx.fillRect(x + off + 2, y + 2, 92, 68);
    }
  }
  // A wide warm glow where the lantern hangs.
  const glow = ctx.createRadialGradient(640, 250, 20, 640, 250, 520);
  glow.addColorStop(0, 'rgba(255,180,90,0.16)');
  glow.addColorStop(0.5, 'rgba(180,130,70,0.05)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Dust motes.
  for (let i = 0; i < 46; i += 1) {
    const seed = i * 977;
    const x = ((seed * 37) % FIELD.width) + Math.sin(t * 0.4 + i) * 16;
    const y = FIELD.height - ((seed * 13 + t * (10 + (i % 5) * 4)) % FIELD.height);
    ctx.fillStyle = `rgba(255,220,170,${0.05 + (i % 4) * 0.035})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  const vign = ctx.createRadialGradient(640, 380, 200, 640, 380, 780);
  vign.addColorStop(0, 'rgba(0,0,0,0)');
  vign.addColorStop(1, 'rgba(0,0,0,0.72)');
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
  ctx.fillStyle = 'rgba(2,6,8,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const w = 520;
  const h = 430;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2 + 4;
  const glow = ctx.createRadialGradient(640, 330, 20, 640, 330, 420);
  glow.addColorStop(0, 'rgba(168,245,207,0.16)');
  glow.addColorStop(1, 'rgba(168,245,207,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  ctx.save();
  ctx.fillStyle = 'rgba(7,17,19,0.95)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(168,245,207,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,215,150,0.18)';
  roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 14);
  ctx.stroke();

  text(ctx, 'LEVEL COMPLETE', 640, y + 52, `800 30px ${FONT.display}`, '#f6ecd6', 'center');
  text(ctx, `${bandName(world.level).toUpperCase()}  ·  DEPTH ${world.level}`, 640, y + 76, `600 11px ${FONT.body}`, 'rgba(168,245,207,0.8)', 'center');

  drawStars(ctx, 640, y + 122, world.stars, 1.1);

  const rows = [
    ['TIME', formatTime(world.completeTime), `par ${formatShort(world.rules.par)}`],
    ['STEPS', String(world.steps), ''],
    ['OIL LEFT', `${Math.round(world.oil)}%`, ''],
  ];
  rows.forEach(([label, value, note], i) => {
    const ry = y + 176 + i * 34;
    text(ctx, label, x + 54, ry, `700 11px ${FONT.body}`, 'rgba(190,205,198,0.66)');
    text(ctx, value, x + w - 54, ry, `700 20px ${FONT.mono}`, '#f6eedc', 'right');
    if (note) text(ctx, note, x + w - 54, ry + 14, `500 10px ${FONT.body}`, 'rgba(190,205,198,0.5)', 'right');
    ctx.strokeStyle = 'rgba(255,235,200,0.1)';
    ctx.beginPath();
    ctx.moveTo(x + 54, ry + 20);
    ctx.lineTo(x + w - 54, ry + 20);
    ctx.stroke();
  });

  const best = app.bests && app.bests[world.level];
  text(ctx, best ? `BEST ${formatTime(best)}` : 'FIRST DESCENT', 640, y + 286, `600 11px ${FONT.body}`, 'rgba(255,214,150,0.8)', 'center');

  const next = { x: x + 46, y: y + 306, w: w - 92, h: 52 };
  const label = world.level >= LAST_SET_LEVEL ? 'FACE THE ENDLESS DEEP' : `NEXT LEVEL ${world.level + 1}`;
  drawButton(ctx, next, label, app.pointer, { big: true });
  addHotspot('next', next.x, next.y, next.w, next.h);
  text(ctx, 'R replay this level      T title', 640, y + 388, `500 11px ${FONT.body}`, 'rgba(190,205,198,0.55)', 'center');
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
