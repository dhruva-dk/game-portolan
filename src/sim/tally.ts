import type { Crew, Hit, Shot } from './battle.ts';
import type { Vessel } from './collision.ts';
import { sunk } from './health.ts';
import type { Sunk } from './match.ts';
import { sealed, type MatchResult, type ShipResult } from './result.ts';
import { over } from './teams.ts';
import { MATCH_END } from './tuning.ts';

export function finishing(
  alive: readonly number[],
  sunk: readonly Pick<Sunk, 'id' | 'by'>[],
  share: (id: number) => number
): number[] {
  const credit = (id: number) => sunk.filter((s) => s.by === id).length;
  const top = [...alive].sort(
    (a, b) => credit(b) - credit(a) || share(b) - share(a) || a - b
  );
  return [...top, ...sunk.map((s) => s.id).reverse()];
}

export interface Standing {
  seconds: number;
  alive: readonly number[];
  fleet: readonly Vessel[];
  crews: readonly Crew[];
  sunk: readonly (Sunk & { time: number })[];
  loot: number;
  share: (id: number) => number;
  teamShare: (id: number) => number;
  shares: () => readonly number[];
}

function numbers(s: Standing): number[] {
  const n: number[] = [s.seconds, s.loot];
  for (const v of [...s.fleet].sort((a, b) => a.id - b.id))
    n.push(v.id, ...v.ship.at, ...v.ship.heading, v.ship.speed);
  for (const c of [...s.crews].sort((a, b) => a.id - b.id))
    n.push(
      c.id,
      c.health.hull,
      c.health.shield,
      s.share(c.id),
      sunk(c.health) ? 0 : 1
    );
  for (const k of s.sunk) n.push(k.id, k.by ?? -1, k.time);
  return n;
}

export interface Tally {
  readonly teams: readonly number[];
  readonly closed: readonly number[];
  readonly closes: number;
  readonly fired: number[];
  readonly taken: number[];
  readonly dealt: number[];
  readonly landed: Set<number>[];
  readonly sea: number[][];
  got: number;
  fourth: ReadonlySet<number> | null;
  made: MatchResult | null;
}

export function tallyOf(
  teams: readonly number[],
  closed: readonly number[]
): Tally {
  const zeros = () => new Array<number>(teams.length).fill(0);
  return {
    teams,
    closed,
    closes: closed.at(-1) ?? Infinity,
    fired: zeros(),
    taken: zeros(),
    dealt: zeros(),
    landed: teams.map(() => new Set<number>()),
    sea: Array.from({ length: Math.max(-1, ...teams) + 1 }, () => []),
    got: 0,
    fourth: null,
    made: null,
  };
}

function fought(t: Tally, shots: readonly Shot[], hits: readonly Hit[]) {
  for (const s of shots) t.fired[s.shooter]++;
  for (const h of hits) {
    if (h.shooter === h.struck) continue;
    t.dealt[h.shooter] += h.damage;
    t.taken[h.struck] += h.damage;
    if (h.round !== null) t.landed[h.shooter].add(h.round);
  }
}

function sample(t: Tally, s: Standing) {
  const shares = s.shares();
  t.sea.forEach((samples, side) => samples.push(shares[side] ?? 0));
  t.got++;
  if (t.got === MATCH_END.afloatAt) t.fourth = new Set(s.alive);
}

function samples(t: Tally, s: Standing): number[][] {
  const missing = t.closed.length - t.got;
  if (missing === 0) return t.sea.map((side) => [...side]);
  const now = s.shares(),
    afloat = new Set(s.alive.map((id) => t.teams[id]));
  return t.sea.map((kept, side) => [
    ...kept,
    ...new Array<number>(missing).fill(afloat.has(side) ? (now[side] ?? 0) : 0),
  ]);
}

function reckoned(t: Tally, s: Standing): MatchResult {
  const count = t.teams.length;
  const place = new Array<number>(count).fill(0);
  finishing(s.alive, s.sunk, s.teamShare).forEach((id, i) => {
    place[id] = i + 1;
  });
  const ship = (id: number): ShipResult => {
    const sank = s.sunk.find((k) => k.id === id);
    return {
      place: place[id] || count,
      sunkAt: sank ? sank.time : null,
      sunkBy: sank ? sank.by : null,
      sinkings: s.sunk.filter((k) => k.by === id).length,
      shotsFired: t.fired[id],
      shotsLanded: t.landed[id].size,
      damageDealt: t.dealt[id],
      damageTaken: t.taken[id],
      afloatAtPhaseFour: (t.fourth ?? new Set(s.alive)).has(id),
    };
  };
  return sealed(
    {
      seconds: s.seconds,
      ships: t.teams.map((_, id) => ship(id)),
      sea: samples(t, s),
    },
    numbers(s)
  );
}

export function settle(
  t: Tally,
  shots: readonly Shot[],
  hits: readonly Hit[],
  standing: () => Standing,
  decides = true
) {
  if (t.made) return;
  fought(t, shots, hits);
  const s = standing();
  while (t.got < t.closed.length && s.seconds >= t.closed[t.got]) sample(t, s);
  if (decides && over(t.teams, s.alive, s.seconds - t.closes))
    t.made = reckoned(t, s);
}

export const resultOf = (t: Tally, s: Standing): MatchResult =>
  t.made ?? reckoned(t, s);
