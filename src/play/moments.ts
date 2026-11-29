import { R, type Vec3 } from '../math/sphere.ts';
import { bearingFrom, type Eye } from '../render/snapshot.ts';
import { type Deed, LIFT, type Moment } from './deed.ts';
import { placed, type Point, type View } from './projection.ts';

const where: [number, number, number] = [0, 0, 0];

function see(
  m: Moment,
  eye: Eye,
  view: View,
  by: Readonly<Vec3> | null,
  spot: Point
): Moment {
  const p = eye.position;
  if (by) {
    const lift = R + LIFT.struck;
    where[0] = by[0] * lift;
    where[1] = by[1] * lift;
    where[2] = by[2] * lift;
    m.whence = bearingFrom(eye, where);
  } else m.whence = null;
  const lift = R + LIFT[m.kind];
  where[0] = m.at[0] * lift;
  where[1] = m.at[1] * lift;
  where[2] = m.at[2] * lift;
  m.seen = view.width > 0 ? placed(spot, eye, m.at, LIFT[m.kind], view) : null;
  m.bearing = bearingFrom(eye, where);
  m.meters = Math.hypot(where[0] - p[0], where[1] - p[1], where[2] - p[2]);
  return m;
}

export const seenOf = (
  d: Deed,
  eye: Eye,
  width: number,
  height: number,
  by: Readonly<Vec3> | null = null,
  spot: Point = { x: 0, y: 0 }
): Moment =>
  see(
    { ...d, seen: null, bearing: 0, meters: 0, whence: null },
    eye,
    { width, height },
    by,
    spot
  );

export function createMoments(dealer: (d: Deed) => Readonly<Vec3> | null) {
  const moments: Moment[] = [],
    spots = new WeakMap<Moment, Point>();
  return (deeds: readonly Deed[], eye: Eye, screen: View): Moment[] => {
    let gone = 0;
    while (
      gone < moments.length &&
      (!deeds.length || moments[gone].seq < deeds[0].seq)
    )
      gone++;
    if (gone) moments.splice(0, gone);
    for (const m of moments) see(m, eye, screen, dealer(m), spots.get(m)!);
    const seen = moments.length ? moments[moments.length - 1].seq : 0;
    for (const d of deeds)
      if (d.seq > seen) {
        const spot = { x: 0, y: 0 },
          m = seenOf(d, eye, screen.width, screen.height, dealer(d), spot);
        spots.set(m, spot);
        moments.push(m);
      }
    return moments;
  };
}
