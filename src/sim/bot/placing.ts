import {
  R,
  along,
  distance,
  tangentAt,
  type Vec3,
  WAYS_AROUND,
} from '../../math/sphere.ts';
import { shunned } from './sightings.ts';
import { fieldAt } from '../distance-field.ts';
import { openAt } from '../nav-grid.ts';
import { toEdge, type Cap } from '../storm.ts';
import { open, rotate, unitHash, type Ctx } from './context.ts';

const RADIUS_GRAIN = 1e7;

export interface PlaceMemory {
  place: Vec3 | null;
  placeFor: number;
  placeWorth: number;
  placeLook: number;
}

export const placeMemory = (): PlaceMemory => ({
  place: null,
  placeFor: -1,
  placeWorth: 0,
  placeLook: 0,
});

function candidate(c: Ctx, cap: Cap, k: number): Vec3 | null {
  const key = (c.seed ^ Math.floor(cap.radius * RADIUS_GRAIN)) >>> 0,
    a = 2 * Math.PI * unitHash(key, 2 * k + 1),
    r = Math.sqrt(unitHash(key, 2 * k + 2)) * (cap.radius * R - c.t.margin);
  if (r <= 0) return cap.center;
  const q = along(cap.center, tangentAt(cap.center, a), r).p;
  return water(c, q) ? q : null;
}

const water = (c: Ctx, q: Vec3) =>
  c.sea.chart ? openAt(c.sea.chart, q) : open(c, q);

function worth(c: Ctx, cap: Cap, q: Vec3): number {
  const pl = c.b.placing,
    reach = cap.radius * R,
    k = c.sea.calm,
    ch = c.sea.chart;
  const ofCap = k && ch && k.cap.radius === cap.radius;
  const deep = ofCap
    ? Math.max(0, 1 - fieldAt(ch, k.field, q) / Math.max(1, reach - k.heart))
    : Math.max(0, toEdge(q, cap) / reach);
  const near = 1 - Math.min(1, distance(c.own.ship.at, q) / (2 * reach));
  const ways: boolean[] = [];
  const t = tangentAt(q, 0);
  for (let i = 0; i < WAYS_AROUND; i++)
    ways.push(
      water(
        c,
        along(q, rotate(q, t, (i * Math.PI) / (WAYS_AROUND / 2)), pl.round).p
      )
    );
  const land = ways.filter((w) => !w).length;
  return (
    pl.deep * deep +
    pl.near * near +
    pl.open * (1 - land / WAYS_AROUND) -
    (shunned(c, q) ? pl.shun : 0)
  );
}

export function survey(c: Ctx): void {
  const s = c.sea.storm,
    { m } = c,
    pl = c.b.placing;
  if (!s) return;
  const cap = s.next;
  if (m.placeFor !== cap.radius)
    [m.place, m.placeFor, m.placeWorth, m.placeLook] = [null, cap.radius, 0, 0];
  for (let i = 0; i < pl.each; i++) {
    if (m.placeLook === 0 && m.place) m.placeWorth = worth(c, cap, m.place);
    const q = candidate(c, cap, m.placeLook);
    m.placeLook = (m.placeLook + 1) % pl.looks;
    if (!q) continue;
    const w = worth(c, cap, q);
    if (!m.place || w > m.placeWorth * pl.keep)
      [m.place, m.placeWorth] = [q, w];
  }
}

export function placeNow(c: Ctx): Vec3 | null {
  const s = c.sea.storm,
    { m } = c;
  if (!s || !m.place || m.placeFor !== s.next.radius) return null;
  return s.closing || s.secondsToNext <= c.b.placing.early ? m.place : null;
}
