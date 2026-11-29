import { mindOf } from './debug.ts';
import type { GunKind, Rarity } from '../../src/sim/gun-kinds.ts';
import { type Stepped } from '../../src/sim/engine.ts';
import type { Memory } from '../../src/sim/bot/bot.ts';
import type { Mode } from '../../src/sim/bot/tuning.ts';
import { BOT } from '../../src/sim/bot/tuning.ts';
import { GUNS, SHIP, LOOT } from '../../src/sim/tuning.ts';
import { distance, type Vec3 } from '../../src/math/sphere.ts';
import { bandOf, type Band, type Fired, type Sunk } from './figures.ts';
import type { MatchView } from '../../src/sim/match-view.ts';
import type { SimState } from '../../src/sim/match-state.ts';

export const STUCK = 15,
  WINDOW = 30,
  AGROUND = 2;
export const HELD = [30, 60, 120, 240] as const;

const MOVING = 4,
  ABOUT = 40;

export interface Count {
  shots: number;
  hits: number;
}

export interface Fighting {
  shots: Partial<Record<GunKind, number>>;
  hits: number;
  dealt: number;
  rammed: number;
  taken: number;
  kills: number;
}

export interface ShipResult {
  id: number;
  player: boolean;
  aim: Partial<Record<GunKind, Record<Band, Count>>>;
  fell: Record<Band, Fell>;
  sunk: { time: number; cause: string; by: number | null } | null;
  fighting: Fighting;
  took: number;
  modes: Partial<Record<Mode, number>>;
  stuck: Partial<Record<Mode, number>>;
  aground: number;
  pinned: number;
  why: Partial<Record<Why, number>>;
  episodes: Episode[];
  speed: number;
  held: number[];
  share: number;
  loops: number;
  regained: number;
  afloat: number;
  healed: number;
  low: number | null;
  comeback: boolean;
}

export const LOW = 30,
  BACK = 60;

export type Why = 'avoid' | 'back' | 'short' | 'dry' | 'none';
const SHORT = 30;

export interface Episode {
  from: number;
  seconds: number;
  mode: Mode;
  at: Vec3;
  why: Why[];
}

export interface MatchResult {
  seconds: number;
  steps: number;
  msPerStep: number;
  left: number;
  causes: Record<string, number>;
  shots: {
    kind: Partial<
      Record<
        GunKind,
        Count & {
          balls: number;
          fell: number;
          dealt: number;
          bands: Record<Band, Count>;
        }
      >
    >;
  };
  quiet: number;
  lull: number;
  loot: {
    start: number;
    shallow: number;
    end: number;
    taken: Record<'first' | 'later', Flow>;
    kinds: Record<string, number>;
  };
  ships: ShipResult[];
  fired: Fired[];
  heals: Rarity[];
  sunk: Sunk[];
}

interface Watch {
  run: Episode | null;
  path: Vec3[];
  speeds: number[];
  r: ShipResult;
  afloat: number;
  speedSum: number;
  health: { hull: number; shield: number };
  last: {
    kind: GunKind;
    band: Band;
    target: number | null;
    shot: Fired;
  } | null;
}

function whyNow(m: Readonly<Memory>, depth: (p: Vec3) => number): Why[] {
  const out: Why[] = [];
  if (m.avoid > 0) out.push('avoid');
  if (m.backT !== 0) out.push('back');
  if (m.mode !== 'fight' && m.route && distance(m.route.to, m.goal) > SHORT)
    out.push('short');
  if (depth(m.goal) < SHIP.draft + BOT.open) out.push('dry');
  return out.length ? out : ['none'];
}

interface Fell {
  behind: number;
  ahead: number;
}

const bump = <K extends string>(to: Partial<Record<K, number>>, k: K, n = 1) =>
  (to[k] = (to[k] ?? 0) + n);
const count = (): Count => ({ shots: 0, hits: 0 });
const bands = (): Record<Band, Count> => ({
  close: count(),
  mid: count(),
  far: count(),
});

export interface Flow {
  pieces: number;
  lay: number;
  fought: number;
}
const flow = (): Flow => ({ pieces: 0, lay: 0, fought: 0 });
export const FOUGHT = 150;

const FIRST_QUIET = 30,
  MENDED = 1e-6;

interface Watching {
  readonly state: MatchView;
  readonly sim: SimState;
  readonly depth: (p: Vec3) => number;
  readonly ships: Map<number, Watch>;
  readonly loot: Omit<MatchResult['loot'], 'end'>;
  readonly born: Map<number, number>;
  readonly firstLater: number;
  readonly shots: MatchResult['shots'];
  readonly fired: Fired[];
  readonly heals: Rarity[];
  readonly sunk: Sunk[];
  readonly firstBlow: Map<string, number>;
  seenNext: number;
  lastShot: number;
  quiet: number;
  lastBlow: number;
  lull: number;
  counted: number;
}

export interface Watcher {
  step(did: Stepped): void;
  second(s: number): void;
  end(steps: number, ms: number): MatchResult;
}

const watchOf = (
  k: { id: number; hull: number; shield: number },
  player: boolean
): Watch => ({
  run: null,
  path: [],
  speeds: [],
  afloat: 0,
  speedSum: 0,
  health: { hull: k.hull, shield: k.shield },
  last: null,
  r: {
    id: k.id,
    player,
    aim: {},
    fell: {
      close: { behind: 0, ahead: 0 },
      mid: { behind: 0, ahead: 0 },
      far: { behind: 0, ahead: 0 },
    },
    sunk: null,
    fighting: { shots: {}, hits: 0, dealt: 0, rammed: 0, taken: 0, kills: 0 },
    took: 0,
    modes: {},
    stuck: {},
    aground: 0,
    pinned: 0,
    why: {},
    episodes: [],
    speed: 0,
    held: HELD.map(() => 0),
    share: 0,
    loops: 0,
    regained: 0,
    afloat: 0,
    healed: 0,
    low: null,
    comeback: false,
  },
});

const where = (a: Watching, id: number) =>
  a.state.vessels().find((v) => v.id === id)?.ship.at ?? null;

function fell(a: Watching, w: Watch, at: Vec3) {
  const l = w.last,
    v = l && a.state.vessels().find((o) => o.id === l.target);
  if (!l || !v || v.ship.speed < MOVING || distance(at, v.ship.at) > ABOUT)
    return;
  const { heading: h, at: p } = v.ship;
  const along =
    (at[0] - p[0]) * h[0] + (at[1] - p[1]) * h[1] + (at[2] - p[2]) * h[2];
  w.r.fell[l.band][along < 0 ? 'behind' : 'ahead']++;
}

function rangeOf(a: Watching, shooter: number, target: number | null): number {
  const from = where(a, shooter);
  if (!from) return Infinity;
  return a.state
    .vessels()
    .filter((v) => v.id !== shooter && (target === null || v.id === target))
    .reduce((range, v) => Math.min(range, distance(from, v.ship.at)), Infinity);
}

function shotsOf(a: Watching, did: Stepped, now: number) {
  for (const s of did.shots) {
    const w = a.ships.get(s.shooter);
    if (!w) continue;
    const range = rangeOf(a, s.shooter, s.target);
    const band = bandOf(range),
      shot: Fired = { ship: s.shooter, range, landed: false };
    a.fired.push(shot);
    w.last = { kind: s.gun, band, target: s.target, shot };
    bump(w.r.fighting.shots, s.gun);
    (w.r.aim[s.gun] ??= bands())[band].shots++;
    const k = (a.shots.kind[s.gun] ??= {
      ...count(),
      balls: 0,
      fell: 0,
      dealt: 0,
      bands: bands(),
    });
    k.shots++;
    k.bands[band].shots++;
    k.balls += GUNS[s.gun].pellets;
    if (now > FIRST_QUIET)
      a.quiet = Math.max(a.quiet, now - Math.max(FIRST_QUIET, a.lastShot));
    a.lastShot = now;
  }
}

function strikesOf(a: Watching, did: Stepped, now: number) {
  if (did.strikes.length) {
    if (now > FIRST_QUIET)
      a.lull = Math.max(a.lull, now - Math.max(FIRST_QUIET, a.lastBlow));
    a.lastBlow = now;
  }
  for (const s of did.strikes) {
    const key = `${s.shooter}>${s.struck}`;
    if (!s.ram && !a.firstBlow.has(key)) a.firstBlow.set(key, now);
    const by = a.ships.get(s.shooter),
      on = a.ships.get(s.struck);
    if (on) on.r.fighting.taken += s.damage;
    if (!by) continue;
    if (s.ram) {
      by.r.fighting.rammed += s.damage;
      continue;
    }
    by.r.fighting.dealt += s.damage;
    const l = by.last;
    if (!l) continue;
    if (s.struck === l.target) fell(a, by, s.at);
    const k = a.shots.kind[l.kind];
    if (k) k.dealt += s.damage;
    if (l.shot.landed) continue;
    l.shot.landed = true;
    by.r.fighting.hits++;
    const mine = by.r.aim[l.kind];
    if (mine) mine[l.band].hits++;
    if (k) {
      k.hits++;
      k.bands[l.band].hits++;
    }
  }
}

function splashesOf(a: Watching, did: Stepped) {
  for (const s of did.splashes) {
    const k = a.shots.kind[s.gun];
    if (k) k.fell++;
    const w = a.ships.get(s.shooter);
    if (w) fell(a, w, s.at);
  }
}

function tookOf(a: Watching, did: Stepped, now: number) {
  for (const t of did.took) {
    const f = a.loot.taken[t.id < a.firstLater ? 'first' : 'later'],
      by = where(a, t.ship);
    f.pieces++;
    f.lay += t.id < a.firstLater ? now : now - (a.born.get(t.id) ?? now);
    if (
      by &&
      a.state
        .vessels()
        .some((v) => v.id !== t.ship && distance(v.ship.at, by) < FOUGHT)
    )
      f.fought++;
    bump(a.loot.kinds, t.heal);
    const w = a.ships.get(t.ship);
    if (!w) continue;
    w.r.took++;
  }
}

function sinkingsOf(a: Watching) {
  const sinkings = a.state.sinkings();
  for (; a.counted < sinkings.length; a.counted++) {
    const k = sinkings[a.counted],
      first =
        k.by === null || k.by === k.id
          ? undefined
          : a.firstBlow.get(`${k.by}>${k.id}`);
    a.sunk.push({
      ship: k.id,
      cause: k.cause,
      fight: first === undefined ? null : k.time - first,
    });
  }
}

function step(a: Watching, did: Stepped) {
  const { state } = a,
    now = state.time();
  shotsOf(a, did, now);
  strikesOf(a, did, now);
  splashesOf(a, did);
  tookOf(a, did, now);
  for (const k of state.happened()?.kept.mended ?? []) a.heals.push(k.heal);
  sinkingsOf(a);
  const f = state.loot();
  if (f.next > a.seenNext) {
    for (const l of f.pieces) if (l.id >= a.seenNext) a.born.set(l.id, now);
    a.seenNext = f.next;
  }
  for (const k of did.held?.claimed ?? []) {
    const w = a.ships.get(k.id);
    if (w) w.r.loops++;
  }
  for (const k of did.regained) {
    const w = a.ships.get(k.id);
    if (w) w.r.regained += k.shield;
  }
  for (const v of state.vessels()) {
    const w = a.ships.get(v.id);
    if (!w) continue;
    const h = state.crew(v.id).health,
      hull = h.hull - w.health.hull;
    if (hull > MENDED) w.r.healed += hull;
    if (w.r.low === null && h.hull < LOW) w.r.low = now;
    else if (w.r.low !== null && h.hull > BACK) w.r.comeback = true;
    w.health.hull = h.hull;
    w.health.shield = h.shield;
  }
}

function second(a: Watching, s: number) {
  const at = HELD.indexOf(s as (typeof HELD)[number]);
  for (const v of a.state.vessels()) {
    const w = a.ships.get(v.id);
    if (!w) continue;
    const mind = mindOf(a.sim, v.id),
      mode = mind?.mode ?? 'roam';
    w.afloat++;
    w.speedSum += v.ship.speed;
    bump(w.r.modes, mode);
    if (at >= 0) w.r.held[at] = a.state.share(v.id);
    w.path.push(v.ship.at);
    w.speeds.push(v.ship.speed);
    if (w.path.length > WINDOW + 1) {
      w.path.shift();
      w.speeds.shift();
    }
    const stuck =
      w.path.length > WINDOW && distance(w.path[0], v.ship.at) < STUCK;
    if (stuck) {
      bump(w.r.stuck, mode);
      const mean = w.speeds.reduce((x, y) => x + y, 0) / w.speeds.length;
      if (mean < AGROUND) w.r.aground++;
    }
    if (stuck && mode !== 'claim' && mind) {
      w.r.pinned++;
      const why = whyNow(mind, a.depth);
      for (const y of why) bump(w.r.why, y);
      if (!w.run || w.run.mode !== mode) {
        w.run = { from: s, seconds: 0, mode, at: v.ship.at, why: [] };
        w.r.episodes.push(w.run);
      }
      w.run.seconds++;
      for (const y of why) if (!w.run.why.includes(y)) w.run.why.push(y);
    } else w.run = null;
  }
}

function end(a: Watching, steps: number, ms: number): MatchResult {
  const { state, ships } = a,
    sinkings = state.sinkings(),
    left = state.alive();
  const causes: Record<string, number> = {};
  for (const k of sinkings) {
    const w = ships.get(k.id)!;
    w.r.sunk = { time: k.time, cause: k.cause, by: k.by };
    bump(causes, k.cause);
    const by = k.by === null ? undefined : ships.get(k.by);
    if (by && k.by !== k.id) {
      by.r.fighting.kills++;
      if (by.r.low !== null && k.time >= by.r.low) by.r.comeback = true;
    }
  }
  for (const w of ships.values()) {
    w.r.speed = w.afloat ? w.speedSum / w.afloat : 0;
    w.r.afloat = w.afloat;
    w.r.share = state.share(w.r.id);
  }
  return {
    seconds: state.time(),
    steps,
    msPerStep: ms / Math.max(1, steps),
    left: left.length,
    causes,
    shots: a.shots,
    quiet: a.quiet,
    lull: Math.max(a.lull, state.time() - Math.max(FIRST_QUIET, a.lastBlow)),
    loot: { ...a.loot, end: state.loot().pieces.length },
    ships: [...ships.values()].map((w) => w.r),
    fired: a.fired,
    heals: a.heals,
    sunk: a.sunk,
  };
}

export function watch(
  state: MatchView,
  sim: SimState,
  depth: (p: Vec3) => number,
  players: ReadonlySet<number> = new Set()
): Watcher {
  const ships = new Map(
    state.ships().map((k) => [k.id, watchOf(k, players.has(k.id))])
  );
  const pieces = state.loot().pieces,
    firstLater = state.loot().next;
  const a: Watching = {
    state,
    sim,
    depth,
    ships,
    loot: {
      start: pieces.length,
      shallow: pieces.filter((l) => depth(l.at) < SHIP.draft + LOOT.open)
        .length,
      taken: { first: flow(), later: flow() },
      kinds: {},
    },
    born: new Map(),
    firstLater,
    shots: { kind: {} },
    fired: [],
    heals: [],
    sunk: [],
    firstBlow: new Map(),
    seenNext: firstLater,
    lastShot: 0,
    quiet: 0,
    lastBlow: 0,
    lull: 0,
    counted: 0,
  };
  return {
    step: (did) => step(a, did),
    second: (s) => second(a, s),
    end: (steps, ms) => end(a, steps, ms),
  };
}
