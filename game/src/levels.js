// The level table: maze size, keys, gems, chests, wardens, plates, traps, flasks, oil drain and par.
// Levels 1-8 are hand-set; every level after that scales up and never ends.

import { bandForLevel, bandIndexForLevel } from './config.js';

export const LEVELS = [
  { w: 17, h: 13, keys: 0, traps: 0, flasks: 2, gems: 7, chests: 1, wardens: 0, plates: 0, torches: 6, drain: 0.70, par: 40 },
  { w: 19, h: 15, keys: 1, traps: 0, flasks: 2, gems: 9, chests: 1, wardens: 1, plates: 0, torches: 7, drain: 0.80, par: 54 },
  { w: 21, h: 15, keys: 1, traps: 3, flasks: 2, gems: 11, chests: 1, wardens: 1, plates: 1, torches: 8, drain: 0.86, par: 64 },
  { w: 23, h: 17, keys: 2, traps: 5, flasks: 3, gems: 12, chests: 2, wardens: 2, plates: 1, torches: 9, drain: 0.90, par: 80 },
  { w: 25, h: 17, keys: 2, traps: 7, flasks: 3, gems: 14, chests: 2, wardens: 2, plates: 2, torches: 10, drain: 0.96, par: 94 },
  { w: 25, h: 19, keys: 2, traps: 9, flasks: 3, gems: 16, chests: 2, wardens: 3, plates: 2, torches: 11, drain: 1.00, par: 106 },
  { w: 27, h: 19, keys: 3, traps: 11, flasks: 4, gems: 18, chests: 3, wardens: 3, plates: 2, torches: 12, drain: 1.04, par: 120 },
  { w: 31, h: 21, keys: 3, traps: 14, flasks: 4, gems: 20, chests: 3, wardens: 4, plates: 3, torches: 13, drain: 1.08, par: 142 },
];

export const LAST_SET_LEVEL = LEVELS.length;

/** The rules for a level number: table entry, or a growing endless level after the last one. */
export function levelRules(level) {
  const n = Math.max(1, Math.floor(level));
  if (n <= LEVELS.length) {
    const row = LEVELS[n - 1];
    return { level: n, ...row, band: bandIndexForLevel(n), endless: false };
  }
  const extra = n - LEVELS.length;
  const row = LEVELS[LEVELS.length - 1];
  return {
    level: n,
    w: Math.min(37, row.w + Math.floor(extra / 2) * 2),
    h: Math.min(25, row.h + Math.floor((extra + 1) / 2) * 2),
    keys: Math.min(5, 3 + Math.floor(extra / 3)),
    traps: Math.min(26, row.traps + extra * 2),
    flasks: Math.min(6, 4 + Math.floor(extra / 2)),
    gems: Math.min(28, row.gems + extra * 2),
    chests: Math.min(5, 3 + Math.floor(extra / 2)),
    wardens: Math.min(7, 4 + Math.floor(extra / 2)),
    plates: Math.min(4, 3 + Math.floor(extra / 3)),
    torches: Math.min(16, row.torches + 1),
    drain: Math.min(1.55, row.drain + extra * 0.05),
    par: Math.round(row.par + extra * 10),
    band: 3,
    endless: true,
  };
}

export function bandName(level) {
  return bandForLevel(level).name;
}

/** 3 stars at par or under, 2 up to par * 1.4, else 1. */
export function starsFor(time, par) {
  if (time <= par) return 3;
  if (time <= par * 1.4) return 2;
  return 1;
}

export function parLabel(par) {
  const minutes = Math.floor(par / 60);
  const seconds = Math.round(par % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
