import { LOOT_URGE, MENDING } from './tuning.ts';
import { smoothstep, toPercent } from '../../math/scalar.ts';
import { R, distance, dot, type Vec3 } from '../../math/sphere.ts';
import type { Crew } from '../battle.ts';
import { restored, slotFor, useful } from '../heal-slots.ts';
import { RARITIES, rankOf } from '../gun-kinds.ts';
import type { Loot } from '../loot.ts';
import { NOTHING, type Ask } from '../heal-use.ts';
import { toEdge } from '../storm.ts';
import { ramp, utility } from './utility.ts';
import type { Ctx } from './context.ts';
import { underFire } from './perceive.ts';
import { clearAt } from '../nav-grid.ts';

export function healSlot(c: Crew): number {
  if (!useful(c.health)) return -1;
  const missing = c.health.most - c.health.hull;
  let best = -1,
    most = -Infinity;
  for (const [i, k] of c.hold.items.entries()) {
    if (!k) continue;
    const worth =
      restored(k, c.values) >= missing
        ? 2 * RARITIES.length - rankOf(k)
        : rankOf(k);
    if (worth > most) [best, most] = [i, worth];
  }
  return best;
}

function mendNeed(c: Ctx, crew: Crew): number {
  const hull = c.t.mend + MENDING.bySkill * c.t.skill,
    share = toPercent(crew.health.hull) / crew.health.most;
  return ramp(share, hull + MENDING.band, hull - MENDING.band);
}

export const healUrge = (c: Ctx) => {
  const crew = c.own.crew;
  if (!crew) return 0;
  const clear = ramp(c.foeD, ...MENDING.clear);
  return healSlot(crew) < 0 ? 0 : utility(mendNeed(c, crew), clear);
};

const worth = (crew: Crew, l: Loot) =>
  slotFor(crew.hold, l.heal) >= 0 ? LOOT_URGE.worth : 0;

function nearerTo(others: Ctx['others'], at: Vec3, cos: number): boolean {
  for (let i = 0; i < others.length; i++)
    if (dot(others[i].ship.at, at) > cos) return true;
  return false;
}

export function lootUrge(c: Ctx): number {
  const { m, own, t } = c,
    crew = own.crew,
    pieces = c.sea.loot;
  m.loot = -1;
  if (!crew || !pieces) return 0;
  if (m.mode === 'loot' && m.target >= 0 && m.lootT > c.b.supplies.patience)
    [m.shun, m.target] = [m.target, -1];
  const p = own.ship.at,
    within = Math.cos(t.notice / R),
    s = c.sea.storm,
    ch = c.sea.chart;
  let best: Loot | null = null,
    bs = 0,
    kept: Loot | null = null;
  for (const l of pieces) {
    if (dot(p, l.at) < within || l.id === m.shun) continue;
    if (s && toEdge(l.at, s) < c.b.supplies.edge) continue;
    if (ch && clearAt(ch, l.at) < c.b.supplies.room) continue;
    const w = worth(crew, l);
    if (w <= 0) continue;
    const d = distance(p, l.at);
    if (
      d > c.b.supplies.take &&
      nearerTo(c.others, l.at, Math.cos((c.b.supplies.ceded * d) / R))
    )
      continue;
    if (l.id === m.target) kept = l;
    const score = (w * t.loot) / (1 + d / LOOT_URGE.falloff);
    if (score > bs) {
      bs = score;
      best = l;
    }
  }
  if (kept && m.mode === 'loot') {
    m.loot = kept.id;
    return ease(Math.max(bs, LOOT_URGE.kept));
  }
  if (bs <= c.b.supplies.least || !best) return 0;
  m.loot = best.id;
  return ease(bs);
}

const ease = (x: number) => smoothstep(...LOOT_URGE.ease, x);

export function lootAct(c: Ctx): Vec3 {
  const { m } = c,
    l = c.sea.loot?.find((k) => k.id === m.loot);
  if (!l) return m.goal;
  if (l.id !== m.target) [m.target, m.lootT] = [l.id, 0];
  return l.at;
}

export const healAct = (c: Ctx, clearOf: (meters: number) => Vec3): Vec3 =>
  (c.own.crew && healSlot(c.own.crew) < 0) || !c.foe
    ? c.own.ship.at
    : clearOf(c.b.supplies.clear);

export interface SupplyMemory {
  loot: number;
  target: number;
  lootT: number;
  shun: number;
}

export const supplyMemory = (): SupplyMemory => ({
  loot: -1,
  target: -1,
  lootT: 0,
  shun: -1,
});

export const lootTime = (c: Ctx, dt: number) => {
  if (c.m.mode === 'loot') c.m.lootT += dt;
};

export function askForSupplies(c: Ctx): Ask {
  const { m } = c,
    crew = c.own.crew;
  if (!crew) return NOTHING;
  let heal: number | null = null,
    gust = false;
  const fire = underFire(c),
    bold = c.t.tricks.healUnderFire;
  const mending = m.mode === 'heal' || (bold && fire && mendNeed(c, crew) >= 1);
  if (mending && !crew.hold.using && (bold || !fire)) {
    const s = healSlot(crew);
    if (s >= 0) heal = s;
  }
  const wants =
    m.mode === 'flee' ||
    (m.mode === 'storm' && c.t.tricks.outrun) ||
    (fire && c.t.tricks.dodge) ||
    (m.mode === 'fight' && distance(c.own.ship.at, m.goal) > c.b.supplies.far);
  if (wants !== crew.gust.on) gust = true;
  return heal === null && !gust ? NOTHING : { heal, gust };
}
