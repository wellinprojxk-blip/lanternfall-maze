// Seeded randomness. Every maze, every trap and every speck of dust comes from here, so the same
// seed always builds the same run. No Math.random anywhere in the simulation.

export function mixSeed(a) {
  let h = (a | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return mixSeed(h);
}

/** Deterministic 0..1 from two integers and a salt; used for per-block shade and decoration. */
export function hash2d(x, y, salt = 0) {
  let h = mixSeed((x | 0) * 374761393 + (y | 0) * 668265263 + (salt | 0) * 2246822519);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export class Rng {
  constructor(seed) {
    this.state = mixSeed(seed) || 1;
  }

  /** Next float in [0, 1). Mulberry32. */
  next() {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [0, n). */
  int(n) {
    return Math.floor(this.next() * n);
  }

  /** Float in [lo, hi). */
  range(lo, hi) {
    return lo + this.next() * (hi - lo);
  }

  pick(list) {
    return list[this.int(list.length)];
  }

  chance(p) {
    return this.next() < p;
  }

  shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = this.int(i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }
}

export function levelSeed(seed, level) {
  return mixSeed(seed * 7919 + level * 104729 + 17);
}
