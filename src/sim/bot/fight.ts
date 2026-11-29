import { AGGRO, EVADING, FIGHT_URGE, LOSING } from './tuning.ts';
import { along, distance, dot, toward, type Vec3 } from '../../math/sphere.ts';
import { toEdge } from '../storm.ts';
import { logistic, ramp, utility } from './utility.ts';
import { aggroOf, mate, open, rotate, type Ctx, type Seen } from './context.ts';
import { ranFromShip } from './sightings.ts';
import { answers, hidden, underFire } from './perceive.ts';
import { keptInside } from './storm.ts';
import { fromPercent, EPSILON } from '../../math/scalar.ts';

const SIDE_TRIES = 8;
const SIDE_SPLIT = 8;
const AIM_TRIES = 12;
const AIM_SPLIT = 6;

export interface MoodMemory {
  heat: number;
  hurt: number;
  won: number;
}
export const moodMemory = (): MoodMemory => ({ heat: 0, hurt: 0, won: 0 });

export const wounded = <M extends MoodMemory>(m: M, damage: number): M => ({
  ...m,
  hurt: m.hurt + damage,
});

export const sank = <M extends MoodMemory>(m: M): M => ({
  ...m,
  won: m.won + 1,
});

export function mood(c: Ctx, dt: number): void {
  const { m } = c,
    k = c.b.fighting;
  if (m.heat === 0 && m.hurt === 0 && m.won === 0) return;
  const heat =
    m.heat * Math.pow(0.5, dt / k.settle) +
    k.won * m.won -
    fromPercent(k.hurt * m.hurt);
  m.heat = Math.max(-k.band, Math.min(k.band, heat));
  m.hurt = 0;
  m.won = 0;
}

export function fightUrge(c: Ctx): number {
  const { m, t, foe, own } = c;
  if (!foe) return 0;
  const d = c.foeD;
  let will = t.fight * (AGGRO.base + AGGRO.gain * aggroOf(c));
  const strength = (s: Seen) => s.hull + s.shield;
  will += fromPercent(
    (FIGHT_URGE.edge + FIGHT_URGE.edgeBySkill * t.skill) *
      (strength(own) - strength(foe))
  );
  if (m.hitBy === foe.id)
    will +=
      c.b.fighting.roused *
      ramp(
        m.clock - m.hitT,
        c.b.fighting.grudge + c.b.fighting.cool,
        c.b.fighting.cool
      );
  for (const o of c.others)
    if (
      o.id !== foe.id &&
      !mate(c, o) &&
      distance(own.ship.at, o.ship.at) < c.b.fighting.crowd
    )
      will -= c.b.fighting.crowding * t.skill;
  if (strength(foe) >= strength(own) && ranFromShip(c, foe.id))
    will -= c.b.fighting.beaten;
  const restraint = holdBack(c);
  will -= restraint;
  const close = ramp(
    d,
    c.b.fighting.closeFrom - FIGHT_URGE.closeByRestraint * restraint,
    c.b.fighting.closeAt - FIGHT_URGE.closeByRestraint * restraint
  );
  if (close >= 1) return 1;
  const from = toward(foe.ship.at, own.ship.at),
    off = from ? -dot(foe.ship.heading, from) : 0;
  const past = ramp(
    d,
    c.b.fighting.letGo - FIGHT_URGE.letGoInside,
    c.b.fighting.letGo + FIGHT_URGE.letGoBeyond
  );
  const go =
    restraint > 0
      ? 1 -
        past *
          (m.mode === 'fight'
            ? ramp(off, ...FIGHT_URGE.fightingOff)
            : ramp(off, ...FIGHT_URGE.passingOff))
      : 1;
  return Math.max(
    close,
    utility(logistic(will, c.b.fighting.will, c.b.fighting.willWidth), go)
  );
}

function holdBack(c: Ctx): number {
  const s = c.sea.storm;
  const by = s
    ? c.b.fighting.restraint[
        Math.min(s.phase, c.b.fighting.restraint.length - 1)
      ]
    : 0;
  if (by <= 0) return 0;
  return c.others.length + 1 <= c.b.fighting.lastFew
    ? by + c.b.fighting.more
    : by;
}

export const holdsFire = (c: Ctx) =>
  c.m.mode !== 'fight' &&
  holdBack(c) > 0 &&
  !(c.foe && c.m.shotBy === c.foe.id && underFire(c) && answers(c, c.foeD));

const losing = (c: Ctx) => {
  if (!c.foe) return 0;
  const share = c.own.hull / c.own.crew.health.most,
    [above, below] = c.b.fighting.breaking;
  return utility(
    ramp(share, c.t.run + above, c.t.run - below),
    ramp(c.foeD, LOSING.far, LOSING.near)
  );
};

function evading(c: Ctx): number {
  const { m } = c;
  if (
    !c.foe ||
    c.foeD >= EVADING.far ||
    m.hitBy !== c.foe.id ||
    m.clock - m.hitT > c.b.fighting.fresh
  )
    return 0;
  return utility(1 - fightUrge(c), EVADING.helm + EVADING.helmGain * c.t.helm);
}

export const fleeUrge = (c: Ctx) => Math.max(losing(c), evading(c));

export const fleeGoal = (c: Ctx): Vec3 =>
  keptInside(c, cover(c, c.m.last) ?? away(c, c.m.last, c.b.fighting.run));

export function away(c: Ctx, from: Vec3, d: number): Vec3 {
  const p = c.own.ship.at,
    t = toward(from, p) ?? c.own.ship.heading;
  const out =
    toward(p, along(from, t, distance(from, p) + 1).p) ?? c.own.ship.heading;
  for (let k = 0; k <= SIDE_TRIES; k++) {
    const q = along(
      p,
      rotate(
        p,
        out,
        (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / SIDE_SPLIT)
      ),
      d
    ).p;
    if (open(c, q)) return q;
  }
  return along(p, out, d).p;
}

function cover(c: Ctx, from: Vec3): Vec3 | null {
  const { m } = c,
    p = c.own.ship.at,
    s = c.sea.storm,
    most = c.b.fighting.cover,
    rings = c.b.fighting.rings,
    now = distance(from, p);
  if (most <= 0) return null;
  const good = (q: Vec3, gain: number) =>
    distance(from, q) > now + gain &&
    open(c, q) &&
    (!s || toEdge(q, s) > c.t.margin) &&
    hidden(c, from, q);
  if (m.mode === 'flee' && good(m.goal, 0)) return m.goal;
  const out = toward(from, p) ?? c.own.ship.heading,
    off = toward(p, along(from, out, now + 1).p) ?? c.own.ship.heading;
  for (let r = 1; r <= rings; r++) {
    const d = (r * most) / rings;
    for (let k = 0; k < AIM_TRIES; k++) {
      const a = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / AIM_SPLIT);
      if (Math.abs(a) > c.b.fighting.wide + EPSILON) break;
      const q = along(p, rotate(p, off, a), d).p;
      if (good(q, d * c.b.fighting.gain)) return q;
    }
  }
  return null;
}
