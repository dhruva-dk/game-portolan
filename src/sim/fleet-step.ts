import { COLLISION, GROUNDING, RAM } from './tuning.ts';
import { length, scale, transport, type Vec3 } from '../math/sphere.ts';
import { step, type Helm, type Sailing, type ShipState } from './ship.ts';
import { moved, under, type Depth } from './grounding.ts';
import {
  dry,
  gap,
  heldApart,
  meet,
  strike,
  type Blow,
  type Vessel,
  type Working,
} from './collision.ts';

function sailed(
  v: Vessel,
  helm: Helm,
  dt: number,
  depth: Depth,
  fit: Sailing
): Working {
  let ship = step(v.ship, helm, dt, depth, fit);
  let shove = transport(v.shove, v.ship.at, ship.at);
  const meters = length(shove) * dt;
  if (meters > 0) {
    const to = moved(ship.at, ship.heading, scale(shove, dt));
    const c = under(to.at, to.heading, depth);
    if (c >= 0 || c >= under(ship.at, ship.heading, depth)) {
      shove = transport(shove, ship.at, to.at);
      ship = { ...ship, ...to };
    } else shove = [0, 0, 0];
  }
  shove = scale(shove, Math.exp(-RAM.ease * dt));
  if (length(shove) < RAM.still) shove = [0, 0, 0];
  return { id: v.id, ship, shove, engaged: [...v.engaged], jolt: [0, 0, 0] };
}

function backOff(s: ShipState, dt: number, depth: Depth): ShipState {
  const to = {
    ...s,
    ...moved(s.at, s.heading, scale(s.heading, -GROUNDING.ease * dt)),
  };
  return { ...(dry(to, s, depth) ? to : s), speed: 0, turn: 0 };
}

export interface Met {
  fleet: Vessel[];
  blows: Blow[];
  jolts: Vec3[];
}

function* pairsOf<T>(xs: readonly T[]): Generator<readonly [T, T]> {
  for (let i = 0; i < xs.length; i++)
    for (let j = i + 1; j < xs.length; j++) yield [xs[i], xs[j]];
}

export function stepFleet(
  fleet: readonly Vessel[],
  helms: readonly Helm[],
  dt: number,
  depth: Depth,
  fits: readonly Sailing[]
): Met {
  const order = fleet
    .map((_, i) => i)
    .sort((i, j) => fleet[i].id - fleet[j].id);
  const ws = order.map((i) => sailed(fleet[i], helms[i], dt, depth, fits[i]));
  const blows: Blow[] = [];
  for (const [a, b] of pairsOf(ws)) {
    const m = meet(a.ship, b.ship);
    const blow = m && m.gap < RAM.skin ? strike(a, b, m) : null;
    if (blow) blows.push(blow);
  }
  for (let pass = 0, again = true; pass < COLLISION.passes && again; pass++) {
    again = false;
    for (const [a, b] of pairsOf(ws)) {
      const m = meet(a.ship, b.ship);
      if (!m || m.gap >= 0) continue;
      heldApart(a, b, m, depth);
      again = true;
    }
  }
  const was = new Map(fleet.map((v) => [v.id, v.ship])),
    backed = new Map<number, number>();
  const backs = [
    (s: ShipState) => backOff(s, dt, depth),
    (s: ShipState) => ({ ...s, speed: 0, turn: 0 }),
  ];
  for (let again = true; again; ) {
    again = false;
    for (const [a, b] of pairsOf(ws)) {
      if (gap(a.ship, b.ship) >= 0) continue;
      for (const w of [a, b]) {
        const level = backed.get(w.id) ?? 0;
        if (level >= backs.length) continue;
        backed.set(w.id, level + 1);
        w.ship = backs[level](was.get(w.id)!);
        w.shove = [0, 0, 0];
        again = true;
      }
    }
  }
  const byId = new Map(ws.map((w) => [w.id, w]));
  for (const w of ws)
    w.engaged = w.engaged.filter(
      (id) => byId.has(id) && gap(w.ship, byId.get(id)!.ship) <= RAM.rearm
    );
  const result = fleet.map((v) => byId.get(v.id)!);
  return {
    fleet: result.map(({ id, ship, shove, engaged }) => ({
      id,
      ship,
      shove,
      engaged,
    })),
    blows,
    jolts: result.map((w) => w.jolt),
  };
}
