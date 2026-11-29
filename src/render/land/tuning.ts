export const NODES = 768;

export const TOPS = 14,
  GROVES_LEANS = 15,
  FOOT = 5;
export const SHADE = 90;
export const REACH = {
  palms: [90, 220, 600, Infinity],
  shrubs: [90, 220, 400],
  rocks: [160, 600, Infinity],
};

const PALMS_LEANS = [0.08, 0.2, 0.32, 0.46];
export const HEIGHT = 10;
export const STOUT = 1.3;
export const FRONDS = 16,
  NUT = 0.12;
export const PALMS_NEAR: Detail = {
  along: 28,
  around: 9,
  nut: 5,
  rachis: 10,
  stalk: true,
  leaflets: 28,
};
export const PALMS_LEVELS: {
  name: string;
  detail: Detail;
  leans: readonly number[];
}[] = [
  { name: 'palms', detail: PALMS_NEAR, leans: PALMS_LEANS },
  {
    name: 'palms coarse',
    detail: {
      along: 7,
      around: 5,
      nut: 2,
      rachis: 4,
      stalk: true,
      leaflets: 9,
    },
    leans: PALMS_LEANS,
  },
  {
    name: 'palms far',
    detail: {
      along: 4,
      around: 4,
      nut: 0,
      rachis: 3,
      stalk: false,
      leaflets: 3,
    },
    leans: [0.14, 0.39],
  },
  {
    name: 'palms distant',
    detail: {
      along: 2,
      around: 3,
      nut: 0,
      rachis: 2,
      stalk: false,
      leaflets: 0,
    },
    leans: [0.27],
  },
];
export const RING = 0.45,
  SCAR = 0.35;
export const OLD = 0.8;
export const HEART = 0.4,
  PALMS_SHADED = 0.62;

export const CREASE = 0.6;

export const ROCKS_LEVELS = [
  { name: 'rocks', big: 11, boulder: 4, shapes: 4 },
  { name: 'rocks far', big: 5, boulder: 2, shapes: 4 },
  { name: 'rocks distant', big: 3, boulder: 1, shapes: 4 },
];
export const WET_TO = 0.3,
  WET = 0.72;
export const CAVITY = 0.5;

export const GRASS = 0.65;
const CLIFF = 1.2,
  SHEER = 2.2;
export const BARE = 1 / Math.hypot(1, CLIFF * SHEER),
  STRATA = 2.2,
  STRATUM_SHARE = 0.35;

export const SIZE = 2048;
export const SPAN = 200;
export const OFFSET = 0.12;
export const BIAS = 0.3 / (2 * SPAN);
export const MOVED = 0.002;

export const LEAVES = 450;
export const LEAF = 0.095;
export const VARIED = 0.3,
  SHRUBS_SHADED = 0.76;

export const STONE = {
  cell: 2.4,
  share: 0.55,
  radius: [0.12, 0.32],
  rim: 0.15,
};
export const TUFT = { cell: 3.2, share: 0.4, radius: [0.18, 0.38], rim: 0.3 };
export const CRISP = 0.06;
export const STREWN_NEAR = 50,
  FAR = 90;
export const SHALLOWEST = 0.3;

export const MOST = 4096;

export interface Detail {
  along: number;
  around: number;
  nut: number;
  rachis: number;
  stalk: boolean;
  leaflets: number;
}
