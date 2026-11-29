import type { Rarity } from '../../sim/gun-kinds.ts';

export const PIECES = 512;
export const BEAM = 520,
  SHAPE = 320,
  HALO = 140;
export const RIDE = 2.2,
  BOB = 0.25,
  BOB_RATE = 2,
  SPIN = 1.4,
  ROCK = 0.15,
  SINK = 2,
  RISE = 2.5;
export const SHAPE_PIXELS = 22,
  BEAM_PIXELS = 3,
  SHAPE_ACROSS = 3.5;
export const TALL = 14,
  TALLER = 7,
  FOOT = 0.3,
  HEAD = 0.18;
export const EMIT = 1.3,
  BEAM_EMIT = 3,
  HALO_EMIT = 1.2,
  RIM = 0.62;
export const SIZE: Record<Rarity, number> = {
  common: 1.6,
  rare: 1.8,
  epic: 2.05,
  legendary: 2.3,
};
export const GLOW: Record<Rarity, number> = {
  common: 0,
  rare: 2,
  epic: 3,
  legendary: 4,
};
export const BEAMS = 1;
