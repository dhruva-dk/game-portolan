import { charged, type Crew, progress } from '../sim/read.ts';
import type { Kit } from './status.ts';

export function kitOf(c: Crew): Kit {
  const h = c.hold,
    done = progress(h);
  return {
    heals: h.items,
    using: h.using && done !== null ? { slot: h.using.slot, done } : null,
    gust: charged(c.gust, c.values.gustCapacity),
    blowing: c.gust.on,
  };
}
