// Every tuning number, colour and layout constant for LANTERNFALL.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 120;
export const CELL = 64; // one maze cell, world pixels
export const WALL = 13; // wall thickness, world pixels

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
  stepDistance: 34,
  bobbing: 2.1,
};

export const LIGHT = {
  radialMin: 84,
  radialMax: 138,
  coneMin: 240,
  coneMax: 465,
  coneHalf: 0.32,
  flicker: 0.05,
  memory: 0.60,
};

export const OIL = { max: 100, flask: 35, spikePenalty: 8, lowWarn: 22 };

export const CHALK = { max: 14, radius: 6.5 };

export const CAMERA = { lookahead: 0.2, maxOffset: 104, smoothing: 9 };

export const HUD = {
  barHeight: 84,
  ribbonY: 84,
  minimap: { x: 1000, y: 122, w: 262, pad: 14, header: 30 },
  hintY: 694,
  pauseButton: { x: 1238, y: 688, r: 19 },
  muteButton: { x: 1192, y: 688, r: 19 },
};

export const SCORE = {
  gem: 100,
  chest: 250,
  key: 150,
  plate: 150,
  noDamage: 500,
  timePerSec: 15,
  oilPerPct: 4,
  comboWindow: 3,
  comboMax: 5,
};

export const SENTRY = { speed: 64, radius: 26, penalty: 10, knock: 310, cool: 2.8 };
export const TORCH = { refill: 1.4, reach: 90 };
export const GEM_PICK = 22;

// Four depth bands. `detail` picks the wall decoration baked into the texture.
export const BANDS = [
  {
    id: 'moss', name: 'Mossy Halls',
    floor: '#26332c', floorAlt: '#2b3a32', grout: '#18231f', speck: '#3c5044',
    wallTop: '#5f7d6b', wallTopAlt: '#557261', wallSide: '#385046', wallSideAlt: '#32473e',
    wallInk: '#0d1614', wallEdge: '#9dc0a2', brick: '#4a6557', brickAlt: '#415a4d',
    detail: 'moss', detailColor: '#7fae6b', fog: '#040b0c', fogWarm: '#1b2b26',
    uiAccent: '#a9d3ae', banner: '#7b3b34', bannerAlt: '#d2ab5e', rug: '#3e5b48',
    mote: '#cfe6ae', torch: '#ffce84', padBase: 110, padFifth: 164.8,
    light: {
      warm: [255, 200, 130, 0.16], warmMid: [255, 160, 90, 0.07],
      cone: [255, 196, 110, 0.14], coneMid: [255, 168, 86, 0.08],
      pool: [255, 190, 110, 0.24], poolMid: [255, 150, 70, 0.09], shaft: [255, 210, 150, 0.14],
    },
  },
  {
    id: 'ember', name: 'Ember Depths',
    floor: '#2b2321', floorAlt: '#312724', grout: '#1a1312', speck: '#4a3a33',
    wallTop: '#6b5a51', wallTopAlt: '#5f5048', wallSide: '#3d312c', wallSideAlt: '#362b27',
    wallInk: '#120c0b', wallEdge: '#b78f76', brick: '#57453d', brickAlt: '#4c3c35',
    detail: 'ember', detailColor: '#ff7a34', fog: '#0a0605', fogWarm: '#2a1a12',
    uiAccent: '#ffb07a', banner: '#8a2c22', bannerAlt: '#e0a24c', rug: '#5a3026',
    mote: '#ff9d5a', torch: '#ffb968', padBase: 98, padFifth: 146.8,
    light: {
      warm: [255, 176, 96, 0.2], warmMid: [255, 130, 58, 0.1],
      cone: [255, 168, 84, 0.17], coneMid: [255, 136, 60, 0.09],
      pool: [255, 168, 86, 0.26], poolMid: [255, 124, 52, 0.1], shaft: [255, 186, 120, 0.15],
    },
  },
  {
    id: 'frost', name: 'Frost Vault',
    floor: '#24313c', floorAlt: '#293844', grout: '#16212a', speck: '#3c5364',
    wallTop: '#8bacbe', wallTopAlt: '#7d9fb2', wallSide: '#4a6b7d', wallSideAlt: '#426071',
    wallInk: '#0b1620', wallEdge: '#d0f0ff', brick: '#547588', brickAlt: '#4b697b',
    detail: 'ice', detailColor: '#c8f2ff', fog: '#04090f', fogWarm: '#132630',
    uiAccent: '#b8e7ff', banner: '#2c5272', bannerAlt: '#bcdcee', rug: '#3a5a72',
    mote: '#e8f8ff', torch: '#ffe0a0', padBase: 116.5, padFifth: 174.6,
    light: {
      warm: [150, 218, 255, 0.18], warmMid: [104, 178, 240, 0.09],
      cone: [142, 214, 255, 0.16], coneMid: [98, 170, 235, 0.08],
      pool: [156, 220, 255, 0.22], poolMid: [96, 166, 232, 0.09], shaft: [178, 230, 255, 0.13],
    },
  },
  {
    id: 'violet', name: 'Violet Deep',
    floor: '#282340', floorAlt: '#2d2748', grout: '#191528', speck: '#463d68',
    wallTop: '#7b6aa8', wallTopAlt: '#6d5d99', wallSide: '#493d6c', wallSideAlt: '#40355f',
    wallInk: '#0f0b18', wallEdge: '#d3b6ff', brick: '#5a4a7c', brickAlt: '#4f406e',
    detail: 'crystal', detailColor: '#c9a7ff', fog: '#07040d', fogWarm: '#211637',
    uiAccent: '#cfb3ff', banner: '#5a2f6e', bannerAlt: '#d8bdff', rug: '#453066',
    mote: '#dcb8ff', torch: '#ffca8e', padBase: 104, padFifth: 155.6,
    light: {
      warm: [214, 186, 255, 0.17], warmMid: [162, 126, 238, 0.08],
      cone: [206, 176, 255, 0.15], coneMid: [156, 118, 232, 0.08],
      pool: [214, 180, 255, 0.21], poolMid: [154, 116, 228, 0.09], shaft: [212, 186, 255, 0.13],
    },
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
  ink: '#080c10', paper: '#e6d5b0', paperDark: '#cdb98d', paperInk: '#4a3a26',
  amber: '#ffc46b', amberHot: '#ffdd9e', mint: '#a8f5cf', gold: '#ffd166',
  bone: '#e9e2cf', danger: '#ff6b5c', text: '#f2ead9', textDim: '#a9b6b0',
  chalk: '#9ef2cf', gem: '#7ef0ff', chest: '#c98a4a', warden: '#ff7d8c',
};

export const FONT = {
  display: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  body: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace',
};

export const STAR_TIME = { two: 1.4 };
