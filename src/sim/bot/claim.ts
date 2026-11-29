import { CLAIM_PLAN } from './tuning.ts';
import { distance, along, toward, type Vec3 } from '../../math/sphere.ts';
import { clearAt } from '../route.ts';
import { toEdge } from '../storm.ts';
import { ramp, utility } from './utility.ts';
import { between, mate, open, rotate, type Ctx } from './context.ts';

const PROBES = 8;
const HALF_PROBES = 4;

export interface Holdings {
  ownerAt(p: Vec3): number;
  teamAt(p: Vec3): number;
}

export interface ClaimMemory {
  bite: Vec3[] | null;
  leg: number;
  rested: number;
}

export const claimMemory = (): ClaimMemory => ({
  bite: null,
  leg: 0,
  rested: 0,
});

const nearest = (c: Ctx) =>
  c.others.reduce(
    (d, o) =>
      mate(c, o) ? d : Math.min(d, distance(c.own.ship.at, o.ship.at)),
    Infinity
  );

export function claimUrge(c: Ctx): number {
  const { m } = c;
  if (!c.sea.holdings || !c.t.tricks.loops) return 0;
  if (m.bite) return c.b.claiming.out;
  if (m.clock < m.rested || c.sea.storm?.final) return 0;
  const safe = ramp(nearest(c), c.b.claiming.danger, c.b.claiming.clear);
  return c.b.claiming.setOut * utility(c.t.claim, safe);
}

function plan(c: Ctx, p: Vec3): Vec3[] | null {
  const h = c.sea.holdings!,
    s = c.sea.storm,
    greed = c.t.claim,
    f = c.own.ship.heading;
  const depth =
    c.b.claiming.depth[0] +
    (c.b.claiming.depth[1] - c.b.claiming.depth[0]) *
      greed *
      between(c.m, CLAIM_PLAN.greed, 1);
  const width = c.t.loop;
  const ch = c.sea.chart,
    kept = (q: Vec3) =>
      open(c, q) &&
      (!ch || clearAt(ch, q) >= c.b.claiming.room) &&
      (!s || toEdge(q, s) > c.t.margin);
  const start = between(c.m, -Math.PI, Math.PI),
    flank = c.m.rand & 1 ? 1 : -1;
  for (let k = 0; k < PROBES; k++) {
    const dir = rotate(p, f, start + (k * Math.PI) / HALF_PROBES);
    let edge = c.b.claiming.probe;
    while (
      edge < c.b.claiming.edgeMost &&
      h.ownerAt(along(p, dir, edge).p) === c.own.id
    )
      edge += c.b.claiming.probe;
    if (edge >= c.b.claiming.edgeMost) continue;
    const gate = along(p, dir, edge).p,
      out = along(p, dir, edge + depth);
    const across = toward(out.p, gate),
      side = across && rotate(out.p, across, (flank * Math.PI) / 2);
    if (!side) continue;
    const a = out.p,
      b = along(a, side, width).p,
      back = toward(b, gate);
    if (!back) continue;
    const home = along(gate, toward(gate, p) ?? dir, c.b.claiming.inside).p;
    const turn = along(b, back, distance(b, gate) * 0.5).p;
    if ([a, b, turn].every(kept)) return [a, b, turn, home];
  }
  return null;
}

export function claimAct(c: Ctx): Vec3 {
  const { m } = c,
    p = c.own.ship.at;
  if (
    m.bite &&
    m.leg === m.bite.length - 1 &&
    distance(p, m.bite[m.leg]) < c.b.claiming.arrive
  ) {
    m.bite = null;
    m.rested =
      m.clock +
      c.b.claiming.rest[1] -
      (c.b.claiming.rest[1] - c.b.claiming.rest[0]) * c.t.claim;
  }
  if (!m.bite) {
    m.bite = plan(c, p);
    m.leg = 0;
    if (!m.bite) {
      m.rested = m.clock + c.b.claiming.rest[1];
      return circle(c);
    }
  }
  while (
    m.leg < m.bite.length - 1 &&
    distance(p, m.bite[m.leg]) < c.b.claiming.arrive
  )
    m.leg++;
  return m.bite[m.leg];
}

function circle(c: Ctx): Vec3 {
  const p = c.own.ship.at,
    f = c.own.ship.heading,
    side = c.m.rand & 1 ? 1 : -1,
    h = c.sea.holdings!;
  for (const a of CLAIM_PLAN.circling) {
    const way = rotate(p, f, side * a),
      q = along(p, way, c.b.claiming.round).p;
    if (
      h.ownerAt(q) === c.own.id &&
      h.ownerAt(along(p, way, c.b.claiming.round + c.b.claiming.past).p) ===
        c.own.id &&
      open(c, q)
    )
      return q;
  }
  return along(p, f, c.b.claiming.round).p;
}
