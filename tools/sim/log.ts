import { stopwatch, type Stopwatch } from '../stopwatch.ts';
import { mindOf } from './debug.ts';
import { type Stepped } from '../../src/sim/engine.ts';
import { PARTS, type Part } from './step.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import { GUNS } from '../../src/sim/tuning.ts';
import {
  cross,
  distance,
  dot,
  frameAt,
  R,
  toward,
  type Vec3,
} from '../../src/math/sphere.ts';
import type { Lines } from '../out.ts';
import type { MatchView } from '../../src/sim/match-view.ts';
import type { SimState } from '../../src/sim/match-state.ts';

const r1 = (x: number) => Math.round(x * 10) / 10,
  r2 = (x: number) => Math.round(x * 100) / 100,
  r4 = (x: number) => Math.round(x * 1e4) / 1e4,
  deg = (rad: number) => (rad * 180) / Math.PI;

const KEPT_BREAKS = 100,
  HEALED = 0.01,
  CLOCK_SLIP = 1e-9,
  OFF_SPHERE = 1e-6,
  OFF_TANGENT = 1e-3;

export const latLon = (p: Vec3): [number, number] => [
  r4(deg(Math.asin(Math.max(-1, Math.min(1, p[1]))))),
  r4(deg(Math.atan2(-p[2], p[0]))),
];

const compass = (at: Vec3, h: Vec3) => {
  const f = frameAt(at);
  return r1((deg(Math.atan2(dot(h, f.east), dot(h, f.north))) + 360) % 360);
};

const offBow = (at: Vec3, h: Vec3, to: Vec3) => {
  const d = toward(at, to);
  if (!d) return 0;
  return r1(deg(Math.atan2(dot(d, cross(h, at)), dot(d, h))));
};

export interface Cost {
  median: number;
  p95: number;
  worst: number;
  mean: number;
}
const costOf = (xs: readonly number[]): Cost => {
  const s = [...xs].sort((a, b) => a - b),
    n = s.length;
  if (!n) return { median: 0, p95: 0, worst: 0, mean: 0 };
  const q = (f: number) => r4(s[Math.min(n - 1, Math.floor(f * (n - 1)))]);
  return {
    median: q(0.5),
    p95: q(0.95),
    worst: r4(s[n - 1]),
    mean: r4(s.reduce((a, b) => a + b, 0) / n),
  };
};

export interface Break {
  t: number;
  step: number;
  what: string;
  ship: number | null;
  detail: string;
}

interface Mind {
  mode: string;
  foe: number;
  loot: number;
}

interface Using {
  item: string | null;
  t: number;
  hull: number;
  shield: number;
}

interface StormSeen {
  phase: number;
  closing: boolean;
  final: boolean;
}

interface Splashed {
  ship: number;
  gun: string;
  balls: number;
  land: number;
}

interface Log {
  readonly state: MatchView;
  readonly sim: SimState;
  readonly height: (p: Vec3) => number;
  readonly events: Lines | null;
  readonly ships: Lines | null;
  readonly minds: Map<number, Mind>;
  readonly using: Map<number, Using>;
  readonly firstBlow: Map<string, number>;
  readonly breaks: Break[];
  readonly onLand: Set<number>;
  readonly parts: Map<Part | 'step', number[]>;
  step: number;
  storm: StormSeen;
  sunk: number;
  laid: number;
  alive: number;
  last: number;
  broken: number;
  watch: Stopwatch;
}

export interface Kept {
  invariants: { broken: number; first: Break[] };
  cost: Record<string, Cost>;
}

export interface Recorder {
  start(seed: number, rules: unknown): void;
  lap(part: Part): void;
  before(): void;
  after(did: Stepped): void;
  second(): void;
  end(): Kept;
}

const timeOf = (l: Log) => r2(l.state.time());

const emit = (l: Log, type: string, e: Record<string, unknown>) =>
  l.events?.write({ t: timeOf(l), step: l.step, type, ...e });

const where = (l: Log, id: number) =>
  l.state.vessels().find((v) => v.id === id) ?? null;

function fail(l: Log, what: string, ship: number | null, detail: string) {
  l.broken++;
  const b = { t: timeOf(l), step: l.step, what, ship, detail };
  if (l.breaks.length < KEPT_BREAKS) l.breaks.push(b);
  emit(l, 'invariant', { what, ship, detail });
}

function start(l: Log, seed: number, rules: unknown) {
  const { state } = l;
  emit(l, 'start', {
    seed,
    rules,
    ships: state.ships().map((k) => {
      const v = where(l, k.id),
        c = state.crew(k.id);
      return {
        id: k.id,
        at: v ? latLon(v.ship.at) : null,
        heading: v ? compass(v.ship.at, v.ship.heading) : null,
        hull: r1(k.hull),
        shield: r1(k.shield),
        gun: c.gun.kind,
      };
    }),
  });
}

function shotsOf(l: Log, did: Stepped) {
  for (const s of did.shots) {
    const v = where(l, s.shooter),
      c = l.state.crew(s.shooter),
      to = s.target === null ? null : where(l, s.target);
    emit(l, 'shot', {
      ship: s.shooter,
      gun: s.gun,
      rounds: c.gun.rounds,
      pellets: GUNS[s.gun].pellets,
      target: s.target,
      range: v && to ? r1(distance(v.ship.at, to.ship.at)) : null,
      bearing: v && to ? offBow(v.ship.at, v.ship.heading, to.ship.at) : null,
      mode: mindOf(l.sim, s.shooter)?.mode ?? null,
    });
  }
}

function strikesOf(l: Log, did: Stepped, now: number) {
  for (const s of did.strikes) {
    const key = `${s.shooter}>${s.struck}`;
    if (!s.ram && !l.firstBlow.has(key)) l.firstBlow.set(key, now);
    const by = where(l, s.shooter),
      on = where(l, s.struck),
      h = l.state.crew(s.struck)?.health;
    emit(l, 'hit', {
      by: s.shooter,
      on: s.struck,
      damage: r2(s.damage),
      shield: r2(s.shield),
      hull: r2(s.hull),
      broke: s.broke,
      ram: s.ram,
      gun: s.gun,
      range: by && on ? r1(distance(by.ship.at, on.ship.at)) : null,
      left: h ? { hull: r1(h.hull), shield: r1(h.shield) } : null,
    });
  }
}

function splashesOf(l: Log, did: Stepped) {
  const splashes = new Map<string, Splashed>();
  for (const s of did.splashes) {
    const k = `${s.shooter}:${s.gun}`,
      e = splashes.get(k) ?? { ship: s.shooter, gun: s.gun, balls: 0, land: 0 };
    e.balls++;
    if (s.land) e.land++;
    splashes.set(k, e);
  }
  for (const e of splashes.values()) emit(l, 'splash', { ...e });
}

function nearestTo(l: Log, ship: number): number {
  const v = where(l, ship);
  if (!v) return Infinity;
  return l.state
    .vessels()
    .filter((o) => o.id !== ship)
    .reduce(
      (near, o) => Math.min(near, distance(o.ship.at, v.ship.at)),
      Infinity
    );
}

function lootOf(l: Log, did: Stepped, now: number) {
  for (const k of did.took) {
    const near = nearestTo(l, k.ship);
    const born = l.state.born(k.id);
    emit(l, 'loot', {
      ship: k.ship,
      piece: k.id,
      heal: k.heal,
      slot: k.slot,
      lay: r1(now - (born ?? 0)),
      nearest: Number.isFinite(near) ? r1(near) : null,
    });
  }
  const f = l.state.loot();
  if (f.next > l.laid) {
    emit(l, 'laid', {
      pieces: f.next - l.laid,
      from: l.laid,
      afloat: f.pieces.length,
    });
    l.laid = f.next;
  }
  for (const k of did.held?.claimed ?? [])
    emit(l, 'claim', {
      ship: k.id,
      meters: r1(k.meters),
      share: r4(l.state.share(k.id)),
    });
}

function stormOf(l: Log) {
  const st = l.state.storm(1);
  if (
    st.phase === l.storm.phase &&
    st.closing === l.storm.closing &&
    st.final === l.storm.final
  )
    return;
  l.storm = { phase: st.phase, closing: st.closing, final: st.final };
  emit(l, 'storm', {
    phase: st.phase,
    closing: st.closing,
    final: st.final,
    center: latLon(st.center),
    radius: r1(st.radius * R),
    next: { center: latLon(st.next.center), radius: r1(st.next.radius * R) },
    secondsToNext: Number.isFinite(st.secondsToNext)
      ? r1(st.secondsToNext)
      : null,
    damage: st.damage,
  });
}

function sinkingsOf(l: Log) {
  const sinkings = l.state.sinkings();
  for (; l.sunk < sinkings.length; l.sunk++) {
    const k = sinkings[l.sunk],
      lasted = k.by === null ? undefined : l.firstBlow.get(`${k.by}>${k.id}`);
    emit(l, 'sunk', {
      ship: k.id,
      by: k.by,
      cause: k.cause,
      gun: k.gun,
      at: latLon(k.at),
      place: l.state.ships().length - l.sunk,
      fight: lasted === undefined ? null : r2(k.time - lasted),
    });
  }
}

function healsOf(l: Log, now: number) {
  for (const v of l.state.vessels()) {
    const c = l.state.crew(v.id),
      u = c.hold.using,
      was = l.using.get(v.id);
    if (u && !was) {
      l.using.set(v.id, {
        item: c.hold.items[u.slot],
        t: now,
        hull: c.health.hull,
        shield: c.health.shield,
      });
    } else if (!u && was) {
      l.using.delete(v.id);
      const hull = c.health.hull - was.hull,
        shield = c.health.shield - was.shield;
      emit(l, 'heal', {
        ship: v.id,
        item: was.item,
        seconds: r2(now - was.t),
        done: hull > HEALED || shield > HEALED,
        hull: r1(hull),
        shield: r1(shield),
        now: { hull: r1(c.health.hull), shield: r1(c.health.shield) },
      });
    }
  }
}

function mindsOf(l: Log) {
  for (const v of l.state.vessels()) {
    const m = mindOf(l.sim, v.id);
    if (!m) continue;
    const was = l.minds.get(v.id),
      now = { mode: m.mode, foe: m.foe, loot: m.target };
    if (
      was &&
      was.mode === now.mode &&
      was.foe === now.foe &&
      was.loot === now.loot
    )
      continue;
    l.minds.set(v.id, now);
    if (!was) continue;
    const foe = m.foe >= 0 ? where(l, m.foe) : null;
    emit(l, 'mind', {
      ship: v.id,
      mode: m.mode,
      was: was.mode,
      foe: m.foe >= 0 ? m.foe : null,
      foeRange: foe ? r1(distance(v.ship.at, foe.ship.at)) : null,
      loot: m.target >= 0 ? m.target : null,
      goal: latLon(m.goal),
      goalRange: r1(distance(v.ship.at, m.goal)),
      routed: m.route !== null,
      hull: r1(l.state.crew(v.id).health.hull),
      shield: r1(l.state.crew(v.id).health.shield),
    });
  }
}

function checked(l: Log, now: number) {
  const left = l.state.alive().length;
  if (left > l.alive)
    fail(l, 'afloat-rose', null, `${l.alive} afloat became ${left}`);
  l.alive = left;
  if (Math.abs(now - l.last - STEP) > CLOCK_SLIP)
    fail(l, 'clock', null, `a step moved the clock ${now - l.last} s`);
  l.last = now;
  for (const v of l.state.vessels()) {
    const { at, heading, speed } = v.ship;
    if (![...at, ...heading, speed].every(Number.isFinite)) {
      fail(
        l,
        'not-finite',
        v.id,
        `at ${at}, heading ${heading}, speed ${speed}`
      );
      continue;
    }
    const len = Math.hypot(...at);
    if (Math.abs(len - 1) > OFF_SPHERE)
      fail(l, 'off-sphere', v.id, `|at| = ${len}`);
    if (Math.abs(dot(at, heading)) > OFF_TANGENT)
      fail(l, 'heading-off-tangent', v.id, `at·heading = ${dot(at, heading)}`);
    const ground = l.height(at);
    if (ground > 0 && !l.onLand.has(v.id)) {
      l.onLand.add(v.id);
      fail(
        l,
        'on-land',
        v.id,
        `ground ${r2(ground)} m above the sea at ${latLon(at)}`
      );
    } else if (ground <= 0) l.onLand.delete(v.id);
    const h = l.state.crew(v.id)?.health;
    if (
      h &&
      !(
        Number.isFinite(h.hull) &&
        Number.isFinite(h.shield) &&
        h.hull >= 0 &&
        h.shield >= 0
      )
    )
      fail(l, 'health', v.id, `hull ${h.hull}, shield ${h.shield}`);
  }
}

function lap(l: Log, part: Part) {
  l.parts.get(part)!.push(l.watch.lap());
}

function before(l: Log) {
  l.watch = stopwatch();
}

function after(l: Log, did: Stepped) {
  l.parts.get('step')!.push(l.watch.took());
  l.step++;
  const now = l.state.time();
  shotsOf(l, did);
  strikesOf(l, did, now);
  splashesOf(l, did);
  lootOf(l, did, now);
  stormOf(l);
  sinkingsOf(l);
  healsOf(l, now);
  mindsOf(l);
  checked(l, now);
}

function second(l: Log) {
  const { ships, state } = l;
  if (!ships) return;
  const now = timeOf(l);
  for (const v of state.vessels()) {
    const c = state.crew(v.id),
      m = mindOf(l.sim, v.id);
    ships.write({
      t: now,
      id: v.id,
      at: latLon(v.ship.at),
      heading: compass(v.ship.at, v.ship.heading),
      speed: r2(v.ship.speed),
      turn: r4(v.ship.turn),
      hull: r1(c.health.hull),
      shield: r1(c.health.shield),
      gun: { kind: c.gun.kind, rounds: c.gun.rounds },
      hold: c.hold.items,
      using: c.hold.using,
      share: r4(state.share(v.id)),
      mode: m?.mode ?? null,
      foe: m && m.foe >= 0 ? m.foe : null,
      goal: m ? r1(distance(v.ship.at, m.goal)) : null,
      avoid: m ? m.avoid > 0 : null,
      backing: m ? m.backT !== 0 : null,
      engaged: v.engaged,
    });
  }
}

const end = (l: Log): Kept => ({
  invariants: { broken: l.broken, first: l.breaks },
  cost: Object.fromEntries([...l.parts].map(([k, xs]) => [k, costOf(xs)])),
});

export function record(
  state: MatchView,
  sim: SimState,
  height: (p: Vec3) => number,
  events: Lines | null,
  ships: Lines | null
): Recorder {
  const l: Log = {
    state,
    sim,
    height,
    events,
    ships,
    minds: new Map(),
    using: new Map(),
    firstBlow: new Map(),
    breaks: [],
    onLand: new Set(),
    parts: new Map([...PARTS, 'step' as const].map((k) => [k, []])),
    step: 0,
    storm: { phase: -1, closing: false, final: false },
    sunk: 0,
    laid: state.loot().next,
    alive: state.alive().length,
    last: state.time(),
    broken: 0,
    watch: stopwatch(),
  };
  return {
    start: (seed, rules) => start(l, seed, rules),
    lap: (part) => lap(l, part),
    before: () => before(l),
    after: (did) => after(l, did),
    second: () => second(l),
    end: () => end(l),
  };
}
