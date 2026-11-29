export const WAKE = {
  spacing: 1.5,
  every: 0.25,
  life: 24,
  most: 64,
  jump: 40,
} as const;

export const FOCUS = 2.5;
export const PIXELS = 4;
export const BLUR = 0.05;

export const TINT = 0.1,
  OWN_TINT = 0.14,
  FAR_TINT = 0.9;
export const OWN_LINE = 2;
export const LINE_HALF = 1.1,
  OWN_WIDE = 1.5;
export const FAINTEST = 0.5;
export const INK = 1;
export const CREST = 0.03,
  CREST_GAIN = 1.2;

export const LOBE = 1.6,
  BENT = 0.9;
export const SCALLOP = 0.8;
export const CRISP = 0.03;
export const LINE = 0.3,
  EDGE = 0.012;
export const AIR = 0.7,
  PLUME = 1;

export const NEAREST = 4;
export const INSET = 0.12;
export const SHADE = 0.55,
  SHADE_REACH = 1.6;

export const ABSORPTION = [0.45, 0.068, 0.025];
export const F0 = 0.02;
export const MIRROR = 0.45;
export const BLURRED = 0.55;
export const SHALLOW_TO = 0,
  MIDDLE_AT = 4,
  DEEP_AT = 14;
export const CLOUDY = 0.22;
export const AIRED = 0.6,
  AIR_VEIL = 2;
export const TROUGH = 0.88,
  TROUGH_AT = 0.4;
export const GLINT = 0.9985,
  GLINT_EDGE = 0.0006,
  GLINT_LIGHT = 0.5;
export const TINT_CHROMA = 1.5,
  TINT_RICH = 0.3,
  FAR_RICH = 0.9;
export const TINT_LIGHT = 0.6,
  MIDDLE = 0.55;

export const ARM_REACH = 4,
  ARM_ROOM = 4,
  CHURN_ROOM = 2.6;
export const INSIDE = 0.8;

export const MIN_SHARE = 0.52;
export const SIGMA = 1.6;
export const FLAT = 4,
  WIN = 2 * FLAT + 1;

export const SIZE = 512,
  REACH = 128;
export const TEXEL = (2 * REACH) / SIZE;
export const FULL = 10;
export const TONGUE = 3.5,
  TONGUE_SLANT = 1.2,
  TONGUE_CREST = 1.35,
  TONGUE_LANE = 0.2;
export const ARM = 0.18,
  ARM_FADE = 10,
  ROUGH = 0.45;
export const CHURN_FOAM = {
  quick: 3,
  quickShare: 0.3,
  slow: 12,
  slowShare: 0.1,
  worn: 24,
} as const;
export const AIR_FADE = 10;
export const ARM_WAVE = { perSpeed: 0.6, least: 3 } as const;
export const BOW_LIFE = 3,
  BOW_FOAM = 2.4,
  STREAK = 0.12,
  STREAK_WIDEST = 1.4,
  BOW_REACH = 1.5,
  AIR_REACH = 1.5;
export const RIM_SHARE = 0.3,
  CURL_REACH = 0.9;
export const FEATHER = [0.1, 0.6] as const;
export const CURL = 1.8;
export const ROUGHEST = 14;
export const LAPPING = 0.85,
  LAPPING_OUT = 0.6,
  AIR_OUT = 3,
  LAPPING_AIR = 0.6,
  BOW = 0.45;
export const LAP_SCALLOP = 0.6,
  LAP_WAVE = 2.1;
export const PATCH = { behind: 7, ahead: 4, out: 4.5 };
export const LOW_SUN = 0.15;
export const SOFT = 3;

export const SPOKES = 128;
export const FIRST = 1;
export const GROWTH = 1.05;
export const FACING = 0.05;
export const MAX_REFRACT_DEPTH = 20;
export const LIKENESS_WINDS = [5, 10, 15, 20];
export const GATHER = 0.8;
export const STORM_ROUGH = 0.03,
  STORM_FOAM = 0.45,
  STORM_DARK = 0.3;
export const FOOT = [6, 26] as const,
  EDGE_LINE = 0.3,
  EDGE_LIGHT = 1.6;
export const WAKE_BOLD = 1.8;
export const SMOOTHEST = 1e-4;
export const RUNUP = 0.5,
  BACKWASH = 0.3,
  SWASH_FROM = 0.5;

export const RIPPLE_FLOOR = 4e-4;
