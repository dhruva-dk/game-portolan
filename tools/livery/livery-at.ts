import { COLORS, PATTERNS, type Livery } from '../../src/livery/livery.ts';

export const liveryAt = (index: number): Livery => ({
  dye: index % COLORS.length,
  pattern: Math.floor(index / COLORS.length) % PATTERNS.length,
});
