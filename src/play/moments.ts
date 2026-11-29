import type { Vec3 } from '../math/sphere.ts';
import type { Eye } from '../render/snapshot.ts';
import { see, seenOf } from './deeds.ts';
import type { Deed, Moment } from './player.ts';
import type { View } from './projection.ts';

export function createMoments(dealer: (d: Deed) => Readonly<Vec3> | null) {
  const moments: Moment[] = [];
  return (deeds: readonly Deed[], eye: Eye, screen: View): Moment[] => {
    let gone = 0;
    while (
      gone < moments.length &&
      (!deeds.length || moments[gone].seq < deeds[0].seq)
    )
      gone++;
    if (gone) moments.splice(0, gone);
    for (const m of moments) see(m, eye, screen, dealer(m));
    const seen = moments.length ? moments[moments.length - 1].seq : 0;
    for (const d of deeds)
      if (d.seq > seen)
        moments.push(seenOf(d, eye, screen.width, screen.height, dealer(d)));
    return moments;
  };
}
