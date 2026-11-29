import type { Crew } from '../sim/battle.ts';
import { charged } from '../sim/gust.ts';
import { progress } from '../sim/heal-slots.ts';
import type { Kit } from './player.ts';

export function createKit() {
  const using = { slot: 0, done: 0 };
  const carried: Kit = { heals: [], using: null, gust: 1, blowing: false };
  return (c: Crew): Kit => {
    const h = c.hold,
      done = progress(h);
    carried.heals = h.items;
    if (h.using && done !== null) {
      using.slot = h.using.slot;
      using.done = done;
      carried.using = using;
    } else carried.using = null;
    carried.gust = charged(c.gust, c.values.gustCapacity);
    carried.blowing = c.gust.on;
    return carried;
  };
}
