import { ROUTE } from './tuning.ts';
import { distance, type Vec3 } from '../math/sphere.ts';
import {
  cellCenter,
  cellOf,
  clearLine,
  openAt,
  type NavGrid,
} from './nav-grid.ts';
import { findPath } from './path-search.ts';

const SPREAD_MIDDLE = 2.5;

export interface Route {
  readonly cells: readonly number[];
  readonly to: Vec3;
  readonly leg: number;
  readonly repath: number;
  readonly found: boolean;
}

export function course(
  ch: NavGrid,
  at: Vec3,
  want: Vec3,
  route: Route | null,
  dt: number
): { to: Vec3 | null; route: Route | null } {
  const inShallows = !openAt(ch, at);
  if (
    distance(at, want) <= ROUTE.far ||
    (!inShallows && clearLine(ch, at, want, ROUTE.step))
  )
    return { to: null, route: null };
  let r = route && { ...route, repath: route.repath - dt };
  const wait = r || inShallows ? 0 : cellOf(at) % ROUTE.spread;
  if (wait > 0)
    return {
      to: null,
      route: {
        cells: [],
        to: want,
        leg: 0,
        repath: (wait - 0.5) * dt,
        found: false,
      },
    };
  if (!r || r.repath <= 0 || distance(r.to, want) > ROUTE.moved) {
    const { cells, found } = findPath(ch, at, want);
    r = {
      cells,
      to: want,
      leg: Math.min(1, cells.length - 1),
      repath: ROUTE.repath + ((cellOf(at) % ROUTE.spread) - SPREAD_MIDDLE) * dt,
      found,
    };
  }
  const { cells } = r;
  if (cells.length === 0) return { to: null, route: r };
  let leg = r.leg;
  while (
    leg < cells.length - 1 &&
    distance(at, cellCenter(cells[leg], ch.space.spot)) < ROUTE.reached
  )
    leg++;
  let k = leg;
  while (
    !inShallows &&
    k + 1 < cells.length &&
    k < leg + ROUTE.ahead &&
    clearLine(ch, at, cellCenter(cells[k + 1], ch.space.spot), ROUTE.step)
  ) {
    k++;
  }
  return { to: cellCenter(cells[k]), route: { ...r, leg } };
}
