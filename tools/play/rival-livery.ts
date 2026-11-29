import {
  COLORS,
  EMBLEMS,
  PATTERNS,
  type Livery,
} from '../../src/livery/livery.ts';
import { hash } from '../../src/math/random.ts';
import { checkedLivery } from '../../src/play/livery-look.ts';

export function rivalLivery(seed: number, id: number, player: Livery): Livery {
  const h = hash(seed, id),
    others = COLORS.length - 1,
    k = h % others,
    mine = checkedLivery(player).dye;
  return {
    dye: k >= mine ? k + 1 : k,
    pattern: Math.floor(h / others) % PATTERNS.length,
    emblem: Math.floor(h / others / PATTERNS.length) % EMBLEMS,
  };
}
