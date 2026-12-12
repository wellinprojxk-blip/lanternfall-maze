// Cosmetic particles: drifting dust in the lantern light, exit sparkles, pickup rings, footstep
// puffs, dash streaks, cold dead-end drafts and the win burst. Seeded, so a replayed run looks the
// same. Nothing here changes the simulation.

import { CELL, COLORS } from './config.js';
import { Rng } from './rng.js';

export class Effects {
  constructor(seed) {
    this.rng = new Rng(seed * 31 + 7);
    this.parts = [];
    this.rings = [];
    this.bursts = 0;
    this.dustTimer = 0;
    this.sparkleTimer = 0;
    this.max = 320;
  }

  clear() {
    this.parts.length = 0;
    this.rings.length = 0;
  }

  add(part) {
    if (this.parts.length >= this.max) this.parts.shift();
    this.parts.push({ drag: 2.2, gravity: 0, size: 2, color: COLORS.amber, life: 1, kind: 'dot', ...part, maxLife: part.life });
  }

  ring(x, y, radius, color, life = 0.5, width = 2) {
    this.rings.push({ x, y, radius, color, life, maxLife: life, width });
  }

  update(world, dt) {
    const rng = this.rng;
    const p = world.player;
    this.dustTimer -= dt;
    if (this.dustTimer <= 0 && world.status === 'playing') {
      this.dustTimer = 0.045;
      const r = world.lightR * 0.95;
      const a = rng.next() * Math.PI * 2;
      const d = Math.sqrt(rng.next()) * r;
      const moteColor = world.band.mote;
      const ember = world.band.detail === 'ember';
      const frost = world.band.detail === 'ice';
      this.add({
        x: p.x + Math.cos(a) * d,
        y: p.y + Math.sin(a) * d,
        z: rng.range(0.1, 1),
        vx: rng.range(-9, 9) + (ember ? 4 : 0),
        vy: frost ? rng.range(6, 18) : rng.range(-22, -6),
        size: rng.range(0.8, 2.3),
        color: rng.chance(0.35) ? '#fff3d6' : moteColor,
        life: rng.range(1.6, 3.8),
        kind: 'dust',
        drag: ember ? 0.3 : 0.6,
      });
    }
    this.sparkleTimer -= dt;
    if (this.sparkleTimer <= 0) {
      this.sparkleTimer = 0.12;
      const e = world.exit;
      const near = Math.hypot(e.x - (world.camera.x + 640), e.y - (world.camera.y + 360)) < 800;
      if (near) {
        const a = rng.next() * Math.PI * 2;
        const d = rng.range(6, 34);
        this.add({
          x: e.x + Math.cos(a) * d,
          y: e.y - 8 + Math.sin(a) * d * 0.7,
          vx: rng.range(-6, 6),
          vy: rng.range(-34, -12),
          size: rng.range(1.2, 2.6),
          color: rng.chance(0.5) ? COLORS.mint : COLORS.gold,
          life: rng.range(0.7, 1.7),
          kind: 'spark',
          drag: 0.3,
        });
      }
    }

    for (let i = this.parts.length - 1; i >= 0; i -= 1) {
      const part = this.parts[i];
      part.life -= dt;
      if (part.life <= 0) {
        this.parts.splice(i, 1);
        continue;
      }
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.vx *= Math.max(0, 1 - part.drag * dt);
      part.vy = part.vy * Math.max(0, 1 - part.drag * dt) + part.gravity * dt;
      if (part.grow) part.size += part.grow * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i];
      ring.life -= dt;
      if (ring.life <= 0) this.rings.splice(i, 1);
    }
  }

  /** React to a simulation event; called by the main loop after each step. */
  onEvent(type, data, world) {
    const rng = this.rng;
    if (type === 'step') {
      this.add({
        x: data.x + rng.range(-4, 4),
        y: data.y + 6,
        vx: rng.range(-12, 12),
        vy: rng.range(-14, -4),
        size: rng.range(3, 5.4),
        color: 'rgba(160,190,185,0.5)',
        life: rng.range(0.3, 0.55),
        kind: 'puff',
        drag: 2.6,
        grow: 8,
      });
    } else if (type === 'key') {
      this.ring(data.x, data.y, 10, COLORS.gold, 0.6, 3);
      for (let i = 0; i < 18; i += 1) {
        const a = rng.next() * Math.PI * 2;
        const s = rng.range(40, 190);
        this.add({
          x: data.x,
          y: data.y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          size: rng.range(1.6, 3.4),
          color: rng.chance(0.6) ? COLORS.gold : COLORS.amberHot,
          life: rng.range(0.5, 1.1),
          kind: 'spark',
          drag: 2.4,
        });
      }
    } else if (type === 'flask') {
      this.ring(data.x, data.y, 8, COLORS.amber, 0.55, 2.5);
      for (let i = 0; i < 14; i += 1) {
        const a = rng.next() * Math.PI * 2;
        this.add({
          x: data.x,
          y: data.y,
          vx: Math.cos(a) * rng.range(20, 110),
          vy: Math.sin(a) * rng.range(20, 110) - 40,
          size: rng.range(2, 4),
          color: '#ffbf6a',
          life: rng.range(0.4, 0.9),
          kind: 'dot',
          drag: 2,
        });
      }
    } else if (type === 'trap') {
      this.ring(data.x, data.y, 12, COLORS.danger, 0.45, 3);
      for (let i = 0; i < 16; i += 1) {
        const a = rng.next() * Math.PI * 2;
        this.add({
          x: data.x,
          y: data.y,
          vx: Math.cos(a) * rng.range(50, 220),
          vy: Math.sin(a) * rng.range(50, 220),
          size: rng.range(1.5, 3),
          color: rng.chance(0.5) ? '#ff8d7a' : '#e9e2cf',
          life: rng.range(0.3, 0.7),
          kind: 'shard',
          drag: 3.2,
        });
      }
    } else if (type === 'dash') {
      for (let i = 0; i < 10; i += 1) {
        this.add({
          x: data.x + rng.range(-8, 8),
          y: data.y + rng.range(-8, 8),
          vx: -Math.cos(data.aim) * rng.range(20, 70),
          vy: -Math.sin(data.aim) * rng.range(20, 70),
          size: rng.range(1.4, 2.8),
          color: '#ffe9c0',
          life: rng.range(0.2, 0.5),
          kind: 'dust',
          drag: 4,
        });
      }
    } else if (type === 'chalk') {
      this.ring(data.x, data.y, 4, COLORS.chalk, 0.4, 2);
      for (let i = 0; i < 6; i += 1) {
        this.add({
          x: data.x,
          y: data.y,
          vx: rng.range(-30, 30),
          vy: rng.range(-30, 10),
          size: rng.range(1, 2.2),
          color: COLORS.chalk,
          life: rng.range(0.3, 0.7),
          kind: 'dot',
          drag: 3,
        });
      }
    } else if (type === 'deadend') {
      for (let i = 0; i < 10; i += 1) {
        this.add({
          x: data.x + rng.range(-30, 30),
          y: data.y + rng.range(-20, 30),
          vx: rng.range(-18, 18),
          vy: rng.range(-26, 4),
          size: rng.range(1.2, 2.6),
          color: 'rgba(160,220,235,0.55)',
          life: rng.range(0.8, 1.8),
          kind: 'dust',
          drag: 0.6,
        });
      }
    } else if (type === 'gem') {
      const hot = (data.combo || 1) >= 3;
      this.ring(data.x, data.y, 7, hot ? COLORS.amberHot : COLORS.gem, 0.45, 2.4);
      for (let i = 0; i < 12; i += 1) {
        const a = rng.next() * Math.PI * 2;
        this.add({
          x: data.x, y: data.y,
          vx: Math.cos(a) * rng.range(30, 130), vy: Math.sin(a) * rng.range(30, 130) - 26,
          size: rng.range(1.2, 2.6), color: rng.chance(0.5) ? COLORS.gem : '#e6ffff',
          life: rng.range(0.3, 0.8), kind: 'spark', drag: 2.6,
        });
      }
    } else if (type === 'chest') {
      this.ring(data.x, data.y, 12, COLORS.gold, 0.7, 3);
      for (let i = 0; i < 22; i += 1) {
        const a = rng.next() * Math.PI * 2;
        this.add({
          x: data.x, y: data.y - 4,
          vx: Math.cos(a) * rng.range(40, 190), vy: Math.sin(a) * rng.range(40, 160) - 60,
          size: rng.range(1.6, 3.6), color: rng.chance(0.6) ? COLORS.gold : COLORS.amberHot,
          life: rng.range(0.5, 1.2), kind: rng.chance(0.4) ? 'shard' : 'spark', drag: 1.8, gravity: 80,
        });
      }
    } else if (type === 'warden') {
      this.ring(data.x, data.y, 14, COLORS.warden, 0.6, 3.4);
      for (let i = 0; i < 18; i += 1) {
        const a = rng.next() * Math.PI * 2;
        this.add({
          x: data.x, y: data.y,
          vx: Math.cos(a) * rng.range(50, 220), vy: Math.sin(a) * rng.range(50, 220),
          size: rng.range(1.4, 3), color: rng.chance(0.5) ? COLORS.warden : '#d8c8ff',
          life: rng.range(0.3, 0.8), kind: 'shard', drag: 3,
        });
      }
    } else if (type === 'plate') {
      this.ring(data.x, data.y, 16, COLORS.mint, 0.8, 3);
      for (let i = 0; i < 16; i += 1) {
        const a = rng.next() * Math.PI * 2;
        this.add({
          x: data.x, y: data.y,
          vx: Math.cos(a) * rng.range(30, 140), vy: Math.sin(a) * rng.range(30, 140) - 30,
          size: rng.range(1.4, 3), color: rng.chance(0.6) ? COLORS.mint : '#e8f2e6',
          life: rng.range(0.4, 0.9), kind: 'spark', drag: 2.4,
        });
      }
    } else if (type === 'gate') {
      this.ring(data.x, data.y, 20, COLORS.mint, 1.1, 4);
      this.shakeRing(data.x, data.y, COLORS.mint);
    } else if (type === 'win') {
      this.burst(data.x ?? world.exit.x, data.y ?? world.exit.y, 1);
    }
  }

  shakeRing(x, y, color) {
    this.ring(x, y, 26, color, 0.9, 5);
    this.ring(x, y, 40, color, 1.2, 2);
  }

  /** A wide confetti / light burst, used on the exit and behind the complete card. */
  burst(x, y, strength = 1) {
    const rng = this.rng;
    const colors = [COLORS.mint, COLORS.gold, COLORS.amberHot, '#ffffff', '#9fe8c4'];
    for (let i = 0; i < 70 * strength; i += 1) {
      const a = rng.next() * Math.PI * 2;
      const s = rng.range(60, 420) * strength;
      this.add({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 40,
        size: rng.range(1.6, 3.8),
        color: rng.pick(colors),
        life: rng.range(0.7, 1.8),
        kind: rng.chance(0.4) ? 'shard' : 'spark',
        drag: 1.5,
        gravity: 120,
      });
    }
    this.bursts += 1;
  }

  drawUnder(ctx) {
    for (const ring of this.rings) {
      const t = ring.life / ring.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, t) * 0.9;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * t;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius * (1.4 - t * 0.6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const part of this.parts) {
      if (part.kind !== 'puff') continue;
      const t = Math.max(0, part.life / part.maxLife);
      ctx.globalAlpha = t * 0.5;
      ctx.fillStyle = part.color;
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawOver(ctx) {
    ctx.save();
    for (const part of this.parts) {
      if (part.kind === 'puff') continue;
      const t = Math.max(0, part.life / part.maxLife);
      ctx.globalAlpha = t;
      ctx.fillStyle = part.color;
      if (part.kind === 'shard') {
        ctx.save();
        ctx.translate(part.x, part.y);
        ctx.rotate(part.x * 0.2 + part.life * 6);
        ctx.fillRect(-part.size / 2, -part.size / 2, part.size, part.size * 1.8);
        ctx.restore();
      } else if (part.kind === 'spark') {
        ctx.globalAlpha = t * 0.35;
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.size * 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = t;
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Screen-space motes per band: visible everywhere, even in the dark. */
  drawAmbient(ctx, world) {
    const band = world.band;
    const t = world.anim;
    const ember = band.detail === 'ember';
    const frost = band.detail === 'ice';
    ctx.save();
    ctx.fillStyle = band.mote;
    for (let i = 0; i < 84; i += 1) {
      const h = ((i * 2654435761) >>> 0) / 4294967296;
      const h2 = ((i * 40503 + 991) % 1000) / 1000;
      const drift = Math.sin(t * (0.24 + h2 * 0.3) + i) * (16 + h * 22);
      const rise = ((h2 * 720 + t * (ember ? 30 : frost ? 18 : 9) + i * 17) % 760);
      const x = (h * 1280 + drift + 1280) % 1280;
      const y = frost ? rise : 720 - rise;
      const a = 0.08 + h2 * 0.2;
      ctx.globalAlpha = a;
      const s = 0.8 + h * 1.6;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
      if (ember && h > 0.82) {
        ctx.globalAlpha = a * 0.6;
        ctx.fillRect(x - 0.6, y - s * 2, 1.2, s * 2);
      }
    }
    ctx.restore();
  }

  dustCount() {
    return this.parts.length;
  }
}

export { CELL };
