import { DECK, GILDING, TAR, TIMBER, type Tones } from '../palette.ts';

export const NEAR = 360;
export const FLOATS = 12;
export const EMIT = 1.3,
  RIM = 0.5;
export const TINT = 0.7;

export const KEEP = 1.3;

export const SUBSTEPS = 8,
  LONGEST = 1 / 20;
export const PRESS_SAIL = 1.1,
  PRESS_FLAG = 3.2;
export const DRAG_SAIL = 0.02,
  DRAG_FLAG = 0.22;
export const EDDY = 0.06,
  LUFF_SAIL = 0.45,
  LUFF_FLAG = 0.7,
  EDDY_WAVES = [2.6, 1.5];
export const BUCKLE = 400;
export const OMEGA = 1.5;
export const DAMPING = 1.2,
  FASTEST = 40;
export const CLEAR = 0.06;

export const SCREEN = 820;

export const MIDDLE = 9,
  RADIUS = 18;
export const FULL = 8;

export const SHADE = 0.5;

export const PLANK_TILE = 3.4;
export const DECK_AO = 0.75,
  INBOARD_AO = 0.8;

export const DRAFT = 3.3;
export const YB = 1.1;
export const SOLID = 1.15;

export const CLOTHS = 26;
export const UNSEEN = 0.06;
export const BLEED = 1.5;
export const ABACK = 0.3;
export const FLAP = 2.2,
  WAVES = 1.6;
export const RIPPLES = [2.6, 1.7] as const;
export const ROPE_PIXELS = 0.75;

export const EASE = 0.2;
export const MOST_ACCEL = 20,
  MOST_SPINNING = 4;
export const JUMP = 20;
export const HAUL = 0.3;
export const QUARTER = 0.8;
export const STIR = 0.4;
export const FILLS = 1.3;

export const TOP_R: Record<MastName, number> = {
  main: 2.0,
  fore: 1.75,
  mizzen: 1.15,
};
export const SHROUDS: Record<MastName, number> = {
  main: 6,
  fore: 5,
  mizzen: 4,
};

export const POINTS = 33;
export const FINE = 2000;

export const STRAKES = 4,
  SEAM = 0.4;
export const WET_TO = 0.3,
  WET = 0.72;
export const TONES: Record<keyof typeof KIND, Tones | null> = {
  planks: TIMBER,
  paint: null,
  dark: TAR,
  deck: DECK,
  spar: TIMBER,
  gilt: GILDING,
  iron: TAR,
};

export const KIND = {
  planks: 0,
  paint: 1,
  dark: 2,
  deck: 3,
  spar: 4,
  gilt: 5,
  iron: 6,
} as const;

export const MAST_NAMES = ['fore', 'main', 'mizzen'] as const;

export type MastName = (typeof MAST_NAMES)[number];
