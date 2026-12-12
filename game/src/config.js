// Every tuning number, colour and layout constant for LANTERNFALL. One place to change how the
// game feels: movement, light, oil, camera, HUD boxes, and the four depth-band palettes.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 120;
export const CELL = 64; // one maze cell, in world pixels
export const WALL = 13; // wall thickness, in world pixels

export const PLAYER = {
  radius: 12,
  accel: 1900,
  maxSpeed: 236,
  friction: 11,
  dashSpeed: 690,
  dashTime: 0.155,
  dashCost: 34,
  staminaRegen: 17,
  stunTime: 0.5,
  stepDistance: 34, // pixels walked per counted footstep
  bobbing: 2.1,
};

export const LIGHT = {
  radialMin: 78,
  radialMax: 126, // soft glow around the keeper
  coneMin: 230,
  coneMax: 445, // reach of the aimed lantern cone
  coneHalf: 0.31, // half angle of the cone, radians
  flicker: 0.05,
  memory: 0.62, // darkness alpha over explored, unlit cells (lets memory show)
};

export const OIL = {
  max: 100,
  flask: 35,
  spikePenalty: 8, // seconds added to the clock
  dashCost: 0.7,
  lowWarn: 22,
};

export const CHALK = { max: 12, radius: 6.5 };

export const CAMERA = { lookahead: 0.2, maxOffset: 104, smoothing: 9 };

export const HUD = {
  barHeight: 84,
  minimap: { x: 1002, y: 94, w: 258, pad: 14, header: 28 },
  hintY: 694,
  pauseButton: { x: 1238, y: 688, r: 19 },
  muteButton: { x: 1192, y: 688, r: 19 },
};

// Four depth bands. `detail` picks the decoration drawn into the wall texture.
export const BANDS = [
  {
    id: 'moss',
    name: 'Mossy Halls',
    floor: '#26332c',
    floorAlt: '#2b3a32',
    grout: '#18231f',
    speck: '#3c5044',
    wallTop: '#5f7d6b',
    wallTopAlt: '#557261',
    wallSide: '#385046',
    wallSideAlt: '#32473e',
    wallInk: '#0d1614',
    wallEdge: '#84a88d',
    detail: 'moss',
    detailColor: '#6f9763',
    fog: '#040b0c',
    fogWarm: '#1b2b26',
    uiAccent: '#a9d3ae',
    padBase: 110,
    padFifth: 164.8, // A minor-ish drone pair
  },
  {
    id: 'ember',
    name: 'Ember Depths',
    floor: '#2b2321',
    floorAlt: '#312724',
    grout: '#1a1312',
    speck: '#4a3a33',
    wallTop: '#6b5a51',
    wallTopAlt: '#5f5048',
    wallSide: '#3d312c',
    wallSideAlt: '#362b27',
    wallInk: '#120c0b',
    wallEdge: '#a58570',
    detail: 'ember',
    detailColor: '#ff7a34',
    fog: '#0a0605',
    fogWarm: '#2a1a12',
    uiAccent: '#ffb07a',
    padBase: 98,
    padFifth: 146.8,
  },
  {
    id: 'frost',
    name: 'Frost Vault',
    floor: '#24313c',
    floorAlt: '#293844',
    grout: '#16212a',
    speck: '#3c5364',
    wallTop: '#8bacbe',
    wallTopAlt: '#7d9fb2',
    wallSide: '#4a6b7d',
    wallSideAlt: '#426071',
    wallInk: '#0b1620',
    wallEdge: '#c2e6f7',
    detail: 'ice',
    detailColor: '#bfeeff',
    fog: '#04090f',
    fogWarm: '#132630',
    uiAccent: '#b8e7ff',
    padBase: 116.5,
    padFifth: 174.6,
  },
  {
    id: 'violet',
    name: 'Violet Deep',
    floor: '#282340',
    floorAlt: '#2d2748',
    grout: '#191528',
    speck: '#463d68',
    wallTop: '#7b6aa8',
    wallTopAlt: '#6d5d99',
    wallSide: '#493d6c',
    wallSideAlt: '#40355f',
    wallInk: '#0f0b18',
    wallEdge: '#c8acff',
    detail: 'crystal',
    detailColor: '#c9a7ff',
    fog: '#07040d',
    fogWarm: '#211637',
    uiAccent: '#cfb3ff',
    padBase: 104,
    padFifth: 155.6,
  },
];

export const BAND_BY_LEVEL = [0, 0, 1, 1, 2, 2, 3, 3];

export function bandIndexForLevel(level) {
  if (level <= 8) return BAND_BY_LEVEL[level - 1];
  return 3;
}

export function bandForLevel(level) {
  return BANDS[bandIndexForLevel(level)];
}

export const COLORS = {
  ink: '#080c10',
  paper: '#e6d5b0',
  paperDark: '#cdb98d',
  paperInk: '#4a3a26',
  amber: '#ffc46b',
  amberHot: '#ffdd9e',
  mint: '#a8f5cf',
  gold: '#ffd166',
  bone: '#e9e2cf',
  danger: '#ff6b5c',
  text: '#f2ead9',
  textDim: '#a9b6b0',
  chalk: '#9ef2cf',
};

export const FONT = {
  display: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  body: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace',
};

export const STAR_TIME = { two: 1.4 }; // two stars up to par * 1.4, three at or under par
