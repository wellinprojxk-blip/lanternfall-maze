// Boot and the game loop: canvas sizing with devicePixelRatio and letterboxing, a fixed-step
// simulation, the screen state machine (title, playing, paused, complete, victory), persistence
// with a try/catch guard, and the ?shot= screenshot scenes.

import { FIELD, STEP } from './config.js';
import { AudioEngine } from './audio.js';
import { createInput } from './input.js';
import { makeWorld, worldStep, chalkAt } from './world.js';
import { Effects } from './particles.js';
import { drawWorld } from './render.js';
import { drawMinimap } from './minimap.js';
import {
  clearHotspots, drawComplete, drawHUD, drawPause, drawTitle, drawToasts, drawVictory,
  formatShort, hitTest,
} from './hud.js';
import { LAST_SET_LEVEL } from './levels.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const input = createInput(canvas);
const audio = new AudioEngine();
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || 7) || 7;

const STORE_KEY = 'lanternfall.v1';

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { bests: {}, unlocked: 1, muted: false };
    const data = JSON.parse(raw);
    const bests = {};
    if (data && typeof data.bests === 'object') {
      for (const key of Object.keys(data.bests)) {
        const n = Number(key);
        const v = Number(data.bests[key]);
        if (Number.isFinite(n) && Number.isFinite(v) && v > 0) bests[n] = v;
      }
    }
    return {
      bests,
      unlocked: Math.max(1, Math.min(LAST_SET_LEVEL, Number(data.unlocked) || 1)),
      muted: Boolean(data.muted),
    };
  } catch {
    return { bests: {}, unlocked: 1, muted: false };
  }
}

function saveStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ bests: app.bests, unlocked: app.unlocked, muted: audio.muted }));
  } catch {
    /* Hosted pages may block storage: the game plays fine without it. */
  }
}

const stored = loadStore();
const app = {
  screen: 'title',
  world: null,
  fx: null,
  anim: 0,
  seed: 1,
  level: 1,
  unlocked: stored.unlocked,
  bests: stored.bests,
  pointer: { x: -100, y: -100 },
  shot: shotName,
  toast: 0,
  toastTitle: '',
  toastSub: '',
  toasts: [],
  overDelay: 0,
  runTime: 0,
  runSteps: 0,
  victory: null,
  totalRun: 0,
  completedLevels: 0,
};

audio.muted = stored.muted;

let scale = 1;
let offsetX = 0;
let offsetY = 0;
let dpr = 1;

function resize() {
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  scale = Math.min(w / FIELD.width, h / FIELD.height);
  offsetX = (w - FIELD.width * scale) / 2;
  offsetY = (h - FIELD.height * scale) / 2;
  input.toLogical = (cx, cy) => {
    const rect = canvas.getBoundingClientRect();
    return { x: (cx - rect.left - offsetX) / scale, y: (cy - rect.top - offsetY) / scale };
  };
}

window.addEventListener('resize', resize);
resize();

function setStatus(text) {
  if (status) status.textContent = text;
}

/* ------------------------------------------------------------------------- run control ---- */

function startLevel(level, seed = app.seed) {
  const n = Math.max(1, Math.floor(level));
  app.level = n;
  app.world = makeWorld(n, seed);
  app.fx = new Effects(seed * 131 + n * 17);
  app.screen = 'playing';
  app.overDelay = 0;
  app.toasts = [{ title: `LEVEL ${n}`, sub: app.world.band.name.toUpperCase(), life: 2.9, max: 2.9, color: '#ffe6b8' }];
  app.completed = false;
  audio.init();
  audio.setBand(n);
  audio.play('level');
  setStatus(`Level ${n}, ${app.world.band.name}. Find the keys, open the gate, reach the exit.`);
}

function completeLevel() {
  const world = app.world;
  if (!world || world.status !== 'complete' || app.completed) return;
  app.completed = true;
  app.runTime += world.completeTime;
  app.runSteps += world.steps;
  app.totalRun += world.completeTime;
  app.completedLevels += 1;
  if (!app.bests[world.level] || world.completeTime < app.bests[world.level]) {
    app.bests[world.level] = world.completeTime;
  }
  if (world.level < LAST_SET_LEVEL) {
    app.unlocked = Math.max(app.unlocked, world.level + 1);
  }
  saveStore();
  const isVictory = world.level === LAST_SET_LEVEL;
  app.victory = { total: app.runTime, steps: app.runSteps };
  app.overDelay = isVictory ? 1.05 : 0.55;
  app.pendingScreen = isVictory ? 'victory' : 'complete';
  const cx = world.camera.x + FIELD.width / 2;
  const cy = world.camera.y + FIELD.height / 2 - 40;
  app.fx.burst(cx, cy, isVictory ? 1.6 : 1.1);
  if (isVictory) {
    setStatus(`You escaped the Sunken Maze in ${formatShort(app.runTime)}. Endless mode continues.`);
  } else {
    setStatus(`Level ${world.level} complete in ${formatShort(world.completeTime)}. ${world.stars} stars.`);
  }
}

function toTitle() {
  app.screen = 'title';
  app.world = null;
  app.fx = null;
  app.toast = 0;
  setStatus('Lanterfall: a lantern keeper descends the sunken maze.');
}

function nextLevel() {
  const world = app.world;
  const next = (world ? world.level : 0) + 1;
  startLevel(next);
}

/* ---------------------------------------------------------------------------- events ---- */

const SOUNDS = {
  step: 'step', key: 'key', flask: 'flask', trap: 'trap', gate: 'gate', chalk: 'chalk',
  deadend: 'deadend', dash: 'dash', gem: 'gem', chest: 'chest', warden: 'warden', plate: 'plate', win: 'win',
};

const TOASTS = {
  key: (d) => ({ title: 'Keylight found!', sub: 'The mint gate stirs', color: '#ffe6b8' }),
  gem: (d) => ({ title: `Gem +${100 * Math.max(1, d.combo)}`, sub: d.combo > 1 ? `streak x${d.combo}` : 'nice line', color: '#9af4ff' }),
  chest: () => ({ title: 'Chest +250', sub: 'oil topped up', color: '#ffd166' }),
  warden: () => ({ title: 'Warden! -10s', sub: 'knocked back', color: '#ff8a96' }),
  plate: () => ({ title: 'Portcullis raised', sub: 'a shortcut opens for good', color: '#a8f5cf' }),
  trap: () => ({ title: 'Spikes! -8s', sub: 'mind the plates', color: '#ff8a76' }),
  flask: () => ({ title: 'Oil +35', sub: 'the lantern flares', color: '#ffcf8a' }),
  gate: () => ({ title: 'Gate open', sub: 'reach the mint arch', color: '#a8f5cf' }),
};

function pushToast(type, data) {
  const make = TOASTS[type];
  if (!make) return;
  const t = make(data || {});
  app.toasts.unshift({ ...t, life: 2.2, max: 2.2 });
  if (app.toasts.length > 3) app.toasts.pop();
}

function handleEvents(world) {
  for (const event of world.events) {
    app.fx.onEvent(event.type, event.data, world);
    const sound = SOUNDS[event.type];
    if (sound) {
      if (event.type === 'step') {
        if (world.steps % 2 === 0) audio.play(sound);
      } else {
        audio.play(sound);
      }
    }
    pushToast(event.type, event.data);
  }
  world.events.length = 0;
}

/* ----------------------------------------------------------------------------- input ---- */

function handlePresses() {
  const presses = input.takePressed();
  for (const code of presses) {
    if (code === 'KeyM') {
      audio.init();
      audio.setMuted(!audio.muted);
      saveStore();
    }
    if (app.screen === 'title') {
      if (code === 'Enter' || code === 'Space') {
        audio.init();
        startLevel(app.unlocked);
      }
    } else if (app.screen === 'paused') {
      if (code === 'Escape' || code === 'Enter') app.screen = 'playing';
      else if (code === 'KeyR') startLevel(app.world.level);
      else if (code === 'KeyT') toTitle();
    } else if (app.screen === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        app.screen = 'paused';
        setStatus('Paused.');
      }
    } else if (app.screen === 'complete' || app.screen === 'victory') {
      if (code === 'Enter' || code === 'Space') nextLevel();
      else if (code === 'KeyR' && app.screen === 'complete') startLevel(app.world.level);
      else if (code === 'KeyT') toTitle();
    }
  }
}

function handleClicks() {
  const clicks = input.takeClicks();
  if (clicks.length === 0) return;
  audio.init();
  const hotspot = hitTest(clicks[0].x, clicks[0].y);
  if (hotspot) {
    audio.play('click');
    if (hotspot.startsWith('level')) {
      startLevel(Number(hotspot.slice(5)));
    } else if (hotspot === 'mute') {
      audio.setMuted(!audio.muted);
      saveStore();
    } else if (hotspot === 'pause') {
      app.screen = 'paused';
    } else if (hotspot === 'resume') {
      app.screen = 'playing';
    } else if (hotspot === 'next') {
      nextLevel();
    } else if (hotspot === 'quit') {
      toTitle();
    }
    return;
  }
  if (app.screen === 'title') {
    startLevel(app.unlocked);
  } else if (app.screen === 'playing') {
    const world = app.world;
    const wx = clicks[0].x + world.camera.x;
    const wy = clicks[0].y + world.camera.y;
    chalkAt(world, wx, wy);
  } else if (app.screen === 'complete' || app.screen === 'victory') {
    nextLevel();
  }
}

function pointerState() {
  app.pointer.x = input.hasPointer ? input.pointer.x : -100;
  app.pointer.y = input.hasPointer ? input.pointer.y : -100;
}

function simInput(world) {
  const axis = input.axis();
  const aim = input.hasPointer
    ? { x: input.pointer.x + world.camera.x, y: input.pointer.y + world.camera.y }
    : { x: world.player.x + Math.cos(world.player.aim || 0) * 220, y: world.player.y };
  return {
    x: axis.x,
    y: axis.y,
    dash: input.takeDash(),
    aimX: aim.x,
    aimY: aim.y,
  };
}

/* ------------------------------------------------------------------------- fixed loop ---- */

let accumulator = 0;
let last = 0;

function update(dt) {
  app.anim += dt;
  handlePresses();
  handleClicks();
  pointerState();
  for (let i = app.toasts.length - 1; i >= 0; i -= 1) {
    app.toasts[i].life -= dt;
    if (app.toasts[i].life <= 0) app.toasts.splice(i, 1);
  }
  if (!app.world || app.shot) return;

  if (app.screen === 'playing') {
    accumulator += Math.min(dt, 0.1);
    let guard = 0;
    while (accumulator >= STEP && guard < 14) {
      accumulator -= STEP;
      guard += 1;
      const world = app.world;
      worldStep(world, STEP, simInput(world));
      handleEvents(world);
    }
    app.fx.update(app.world, dt);
    if (app.world.status === 'complete') {
      completeLevel();
      app.overDelay = Math.max(0, app.overDelay - dt);
      if (app.overDelay <= 0) app.screen = app.pendingScreen || 'complete';
    }
  } else if (app.screen === 'paused' || app.screen === 'complete' || app.screen === 'victory') {
    accumulator = 0;
    if (app.fx && app.world) app.fx.update(app.world, dt * 0.35);
    if (app.screen === 'complete' || app.screen === 'victory') {
      if (app.overDelay > 0) app.overDelay = Math.max(0, app.overDelay - dt);
    }
  } else {
    accumulator = 0;
  }
}

/* ---------------------------------------------------------------------------- render ---- */

function render() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 0, FIELD.width, FIELD.height);
  ctx.clip();

  clearHotspots();
  const ui = {
    pointer: app.pointer,
    muted: audio.muted,
    best: app.world ? app.bests[app.world.level] ?? null : null,
  };

  if (app.screen === 'title') {
    drawTitle(ctx, {
      ...ui,
      anim: app.anim,
      unlocked: app.unlocked,
      bests: app.bests,
    });
  } else if (app.world) {
    const world = app.world;
    drawWorld(ctx, world, app.fx);
    if (app.screen !== 'victory') {
      drawHUD(ctx, world, ui);
      drawMinimap(ctx, world);
      drawToasts(ctx, app.toasts, app.anim);
    }
    if (app.screen === 'paused') {
      drawPause(ctx, { ...ui, world });
    } else if (app.screen === 'complete') {
      drawComplete(ctx, { ...ui, world, bests: app.bests, anim: app.anim });
    } else if (app.screen === 'victory') {
      drawVictory(ctx, { ...ui, victory: app.victory });
    }
  }
  ctx.restore();
}

function frame(time) {
  const dt = last === 0 ? 1 / 60 : Math.min(0.1, (time - last) / 1000);
  last = time;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------------- shot scenes ---- */

if (shotName) {
  const shot = stageShot(shotName, shotSeed);
  app.world = shot.world;
  app.fx = shot.fx;
  app.screen = shot.screen;
  app.level = shot.world.level;
  app.unlocked = shot.unlocked ?? app.unlocked;
  app.bests = shot.bests ?? app.bests;
  app.victory = shot.victory ?? null;
  app.toasts = (shot.toasts || []).map((t) => ({ ...t, max: t.life }));
  app.overDelay = 0;
  input.toLogical = (cx, cy) => ({ x: cx, y: cy });
  document.documentElement.dataset.shot = shotName;
  window.__lantern = { app, world: shot.world, FIELD };
  window.__lanternReady = true;
} else {
  window.__lantern = { app, FIELD };
}

// Expose a little state for the local screenshot tool; harmless for players.
requestAnimationFrame(frame);
