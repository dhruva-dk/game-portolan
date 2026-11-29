import { CALM } from './tuning.ts';
import type { Crew, Order } from './battle.ts';
import {
  think,
  type Bot,
  type Memory,
  type Own,
  type Sea,
  type Seen,
} from './bot/bot.ts';
import { build, building, type Building } from './distance-field.ts';
import { type NavGrid } from './nav-grid.ts';
import type { Vessel } from './collision.ts';
import type { Territory } from './territory.ts';
import type { Report } from './bot/hunt.ts';
import type { LootField } from './loot.ts';
import { PLAYER } from './match.ts';
import type { Helm } from './ship.ts';
import { NOTHING, type Ask } from './heal-use.ts';
import type { Cap, Storm } from './storm.ts';
import { distance, R, type Vec3 } from '../math/sphere.ts';

export interface Hand {
  mind: Memory | null;
  bot: Bot | null;
  steady: Helm;
  team?: number;
}

interface SeaNow {
  storm: Storm;
  loot: LootField;
  holdings: Territory | null;
  gunfire: readonly Report[];
}

const HOLD_FIRE: Order = { aim: null, fire: false };

const same = (a: Cap, b: Cap) =>
  a.radius === b.radius &&
  a.center[0] === b.center[0] &&
  a.center[1] === b.center[1] &&
  a.center[2] === b.center[2];

export interface Ordered {
  helms: Helm[];
  orders: Order[];
  asks: Map<number, Ask>;
}

export interface Orders {
  readonly chart: NavGrid;
  readonly seenById: Map<number, Own>;
  readonly seen: Own[];
  readonly others: Seen[];
  readonly sea: Sea;
  readonly out: Ordered;
  coming: { cap: Cap; heart: number; found: Building } | null;
}

export function ordersOf(depth: (p: Vec3) => number, chart: NavGrid): Orders {
  return {
    chart,
    seenById: new Map(),
    seen: [],
    others: [],
    sea: { depth, chart, storm: null, loot: [], holdings: null, gunfire: [] },
    out: { helms: [], orders: [], asks: new Map() },
    coming: null,
  };
}

function sight(o: Orders, v: Vessel, c: Crew, team: number | undefined): Own {
  let s = o.seenById.get(v.id);
  if (!s)
    o.seenById.set(
      v.id,
      (s = {
        id: v.id,
        ship: v.ship,
        crew: c,
        hull: c.health.hull,
        shield: c.health.shield,
      })
    );
  s.ship = v.ship;
  s.shove = v.shove;
  s.hull = c.health.hull;
  s.shield = c.health.shield;
  s.crew = c;
  if (team !== s.team) s.team = team;
  return s;
}

export function order(
  o: Orders,
  fleet: readonly Vessel[],
  crews: ReadonlyMap<number, Crew>,
  manned: ReadonlyMap<number, Hand>,
  player: { helm: Helm; gun: Order; ask: Ask },
  now: SeaNow
): Ordered {
  const { helm, gun, ask } = player;
  const { seen, others, sea, out } = o,
    { helms, orders, asks } = out;
  seen.length = helms.length = orders.length = 0;
  asks.clear();
  for (const v of fleet)
    seen.push(sight(o, v, crews.get(v.id)!, manned.get(v.id)?.team));
  sea.storm = now.storm;
  const next = now.storm.next;
  if (
    !(o.coming && same(o.coming.cap, next)) &&
    !(sea.calm && same(sea.calm.cap, next))
  ) {
    const heart = CALM.heart * next.radius * R,
      center = next.center;
    o.coming = {
      cap: { center, radius: next.radius },
      heart,
      found: building(o.chart, (p) => distance(p, center) <= heart),
    };
  }
  if (o.coming && build(o.coming.found, CALM.work)) {
    sea.calm = {
      cap: o.coming.cap,
      field: o.coming.found.field,
      heart: o.coming.heart,
    };
    o.coming = null;
  }
  sea.loot = now.loot.pieces;
  sea.holdings = now.holdings;
  sea.gunfire = now.gunfire;
  for (let i = 0; i < fleet.length; i++) {
    const id = fleet[i].id,
      a = manned.get(id)!;
    if (id === PLAYER && !a.mind) {
      helms.push(helm);
      orders.push(gun);
      asks.set(id, ask);
    } else if (!a.mind || !a.bot) {
      helms.push(a.steady);
      orders.push(HOLD_FIRE);
    } else {
      others.length = 0;
      for (const s of seen) if (s.id !== id) others.push(s);
      const r = think(seen[i], others, sea, a.mind, a.bot);
      a.mind = r.memory;
      helms.push(r.helm);
      orders.push(r.order);
      if (r.ask !== NOTHING) asks.set(id, r.ask);
    }
  }
  return out;
}
