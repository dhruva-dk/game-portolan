import { LIGHTNING, STORM, tint } from '../palette.ts';

export const SHAPE_SCALE = 1.0,
  DETAIL_SCALE = 0.4;
export const FULL = 0.35;
export const MASS = 3;
export const FIELD_SHIFT = 0.3;
export const LAYER = 0.3;
export const DOME = 0.6;
export const LIFT = 0.15,
  MARGIN = 0.3;
export const BASE_FADE = 0.1;
export const BILLOW = 0.25;
export const EROSION = 0.55;
export const MAX_DISTANCE = 120;
export const DETAIL_DISTANCE = 25;
export const CLOUD_FIELD_STEP = 0.06;
export const TAPS = [0.05, 0.15, 0.35, 0.8];
export const WARMED = 0.5,
  UNDERLIT = 0.7;

export const SHAPE_N = 64,
  DETAIL_N = 64,
  WEATHER_N = 1024;
export const CELL_SIZES = [1, 0.5, 0.25] as const;
export const WARP = 0.8,
  WARP_PERIODS = 16,
  RAGGED = 1.2,
  RAGGED_PERIODS = 32;

export const MAX_STEPS = 64;
export const BLEND = 0.25;
export const SHADOW_EXTENT = 8;
export const SHADOW_N = 256;
export const SHADOW_STEPS = 12;

export const TURN = 0.1,
  LIGHT_EDGE = 0.04;
export const THROUGH = 0.35;
export const CAST = 0.5,
  CAST_EDGE = 0.12,
  CLOUDED = 0.55,
  CLOUD_EDGE = 0.06;
export const TINTED = 0.4;
export const SHINE = 0.94,
  SHINE_EDGE = 0.012;

export const W = 256,
  H = 128;
export const EVERY = 30;
export const LEVELS = 5;
export const ROUGH = 3;
export const RW = W / 4,
  RH = H / 4;
export const SAMPLES = 64;

export const SUN_DISC = (1.5 * Math.PI) / 180;
export const SUN_RADIANCE = 8,
  SKY_EDGE = 0.3,
  HALO = 0.04,
  SKY_WIDTH = 0.6;
export const PEAK_SHARE = 0.05,
  PEAK_G = 0.95;
export const STORM_SUN = 0.08,
  STORM_SKY = 0.35,
  SUN_IN = 0.6,
  AIR_IN = 0.3,
  STORM_TINT = tint(STORM.shadow, 0.45);
export const STORM_SUNLIT = tint(STORM.lit, 0.85);
export const HAZE_DEPTH = 0.6,
  HAZE_DISTANCE = 150,
  HAZE_SHAPE = 3.2,
  HAZE_HEIGHT = 8,
  HAZE_BAND = 0.06,
  REFERENCE_EYE = 20;
export const HAZE_SPECTRUM = [0.85, 1, 1.12] as const,
  HAZE_SUN = 0.22,
  HAZE_G = 0.72;
export const HAZE_ABOVE = [40, 200] as const;

export const BOLT = 4.5,
  FLICKER = [
    [0, 0.07, 1],
    [0.1, 0.15, 0.4],
    [0.21, 0.34, 0.85],
  ] as const;
export const STRIKE = [
    [0, 0.09, 1],
    [0.13, 0.22, 0.55],
    [0.28, 0.42, 1],
    [0.55, 0.64, 0.6],
  ] as const,
  STORM_BOLT_EDGE = 8;
export const IN = 30,
  ALONG = 0.7,
  NEAR = 50,
  DISTANCE = [70, 200] as const;
export const REACH = 50,
  FLASH = 9,
  CHANNEL = 260,
  STORM_BOLT_WIDTH = 0.35,
  PIXEL = 0.0016;
export const ZIG = [6, 3, 1.1] as const,
  ZIG_LONG = [21, 8.3, 2.9] as const;
export const TINT = tint(LIGHTNING, 0.88);

export const ROLL = 9,
  ROLL_WIDTH = 26,
  BASE_BILLOW = 5;
export const SHELF = -12,
  LEAN = 0.8,
  FACE = 34;
export const BAY = 40,
  WAVES = [140, 61] as const;
export const CROWN = 260,
  CROWN_BILLOW = 60;
export const CLOUD_TILE = 210,
  CHURN = [0.6, 0.35, 0.2] as const;
export const FINE = 0.29,
  SLOPE = 5;
export const RAIN_TILE = 90,
  RAIN_LONG = 520,
  RAIN_LEAN = 0.25,
  FALL = 11,
  RAIN_RAMP = 10;
export const RAIN_THIN = 1 / 300,
  RAIN_HEAVY = 1 / 45;
export const STORM_FIELD_STEP = 5,
  GROW = 0.035,
  STEPS = 28;
export const STORM_FIELD_SOFT = 1,
  SOFT_FAR = 0.004;
export const DARK = 0.45,
  BRIGHT = 2.6,
  RAIN_LIGHT = 0.95;
export const CALM = 0.3;
export const SKY = 0.6,
  SKY_UP = 0.45,
  SKY_LEAST = 0.3;
export const HOLLOWS = { per: 0.3, mean: 0.9, least: 0.7, most: 1.2 } as const;
export const SUNLIT = 0.55,
  LINING = 0.15,
  LINING_G = 0.6;

export const STORM_SOFT = 25;
export const SIGMA = 1 / 60,
  FAR_LIGHT = 0.7;
export const MIRROR_SIGMA = 1 / 30,
  MIRROR_LIGHT = 0.8;
export const STREAK = 220,
  STREAK_LONG = 3.5,
  STREAK_FALL = 1.6,
  STREAK_LEAN = 0.3,
  STREAK_LIGHT = 0.4;

export const T_W = 256,
  T_H = 64,
  M_N = 32,
  V_W = 200,
  V_H = 100;
export const HAZE_STEP = 0.01;
