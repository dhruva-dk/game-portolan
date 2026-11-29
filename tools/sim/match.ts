import { lapped, type Sighter } from './step.ts';
import { join } from 'node:path';
import { shipValues, type FittedLevels } from '../../src/career/fit.ts';
import { RIDE, MATCH_END, FLEET_SIZE } from '../../src/sim/tuning.ts';
import { createMatch } from '../../src/sim/engine.ts';
import type { MatchView } from '../../src/sim/sim-view.ts';
import { evenSetup } from '../../src/sim/even-setup.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import { STILL } from '../../src/sim/controls.ts';
import { rulesOf } from '../../src/sim/rules.ts';
import type { MatchResult } from '../../src/sim/result.ts';
import type {
  DriverStats,
  MatchSetup,
  ShipValues,
} from '../../src/sim/setup.ts';
import type { GunKind } from '../../src/sim/gun-kinds.ts';
import { closedBy } from '../../src/sim/storm.ts';
import { berths } from '../../src/sim/spawn.ts';
import type { Waters } from '../../src/sim/depths.ts';
import { CASCADES } from '../../src/planet/sea/cascades.ts';
import { FREQUENCY, anchors, icosphere } from '../../src/planet/lattice.ts';
import { STRIDE, hash } from '../../src/math/random.ts';
import { createSwell, type Hull } from '../../src/planet/sea/swell.ts';
import { distance, type Vec3 } from '../../src/math/sphere.ts';
import { MEAN } from '../../src/planet/sky/weather.ts';
import { createWind } from '../../src/planet/sky/wind.ts';
import { lines, writeJson } from '../out.ts';
import { firstRace } from '../career/career.ts';
import { record } from './log.ts';
import { aimOf, matchFigures } from './figures.ts';
import { watch, type MatchResult as Account } from './metrics.ts';
import { standIn, type Thumb } from './player.ts';
import { worldOf, type World } from '../planet/world.ts';

export interface MatchScenario {
  kind: 'match';
  planet?: number;
  match?: number;
  teams?: number;
  perTeam?: 1 | 2;
  close?: boolean;
  players?: number;
  thumb?: Thumb;
  seconds?: number;
  sea?: 'flat' | 'swell';
  career?: boolean;
  seed?: string;
  gunnery?: readonly [number, number];
}

export type State = MatchView;

const LEVEL = 50,
  STAT = 10,
  RATING = 3;

export type Levels = number | Partial<FittedLevels>;

export function valuesAt(levels: Levels, gun: GunKind = 'cannon'): ShipValues {
  const at = (line: keyof FittedLevels) =>
    typeof levels === 'number' ? levels : (levels[line] ?? LEVEL);
  return shipValues(
    {
      sails: at('sails'),
      rigging: at('rigging'),
      rudder: at('rudder'),
      hull: at('hull'),
      keel: at('keel'),
      mounts: at('mounts'),
      gun: at('gun'),
    },
    gun,
    { shield: STAT, healSpeed: STAT, healAmount: STAT }
  );
}

export type Stats = number | Partial<DriverStats>;

export function statsAt(stats: Stats): DriverStats {
  const at = (stat: keyof DriverStats) =>
    typeof stats === 'number' ? stats : (stats[stat] ?? STAT);
  return {
    gunnery: at('gunnery'),
    helm: at('helm'),
    nerve: at('nerve'),
    territory: at('territory'),
    stormcraft: at('stormcraft'),
    lookout: at('lookout'),
  };
}

function swellOf(seed: number, height: (p: Vec3) => number): Hull {
  const sea = anchors(icosphere(FREQUENCY), createWind(seed), CASCADES[0]);
  return createSwell(sea, height, MEAN.wind, { shortest: RIDE.shortest }).hull;
}

export function closeBerths(w: World, seed: number, count: number): Waters {
  const all = berths(w.waters.water, seed, FLEET_SIZE.most, w.depth),
    first = all[0].at;
  const near = [...all].sort(
    (x, y) => distance(x.at, first) - distance(y.at, first)
  );
  return {
    ...w.waters,
    berthed: { match: seed, spawns: near.slice(0, count) },
  };
}

export type Summary = ReturnType<typeof summaryOf>;

export function matchSeed(w: World, match: number): number {
  return w.seed + STRIDE * match;
}

export function runMatch(sc: MatchScenario, dir?: string): Summary {
  if (sc.career) {
    const race = firstRace(sc.seed ?? String(sc.match ?? 1));
    return sail(race.setup, race.waters, sc, dir);
  }
  const w = worldOf(sc.planet),
    seed = matchSeed(w, sc.match ?? 1);
  const even = evenSetup({
    planet: String(w.seed),
    match: seed,
    storm: RATING,
    heals: RATING,
    teams: sc.teams,
    perTeam: sc.perTeam,
    values: valuesAt(LEVEL),
    stats: statsAt(STAT),
  });
  const { gunnery } = sc;
  const setup: MatchSetup = gunnery
    ? {
        ...even,
        ships: even.ships.map((s) =>
          s.hands === 'player'
            ? s
            : { ...s, hands: { ...s.hands, gunnery: gunnery[s.team % 2] } }
        ),
      }
    : even;
  const waters: Waters = {
    ...(sc.close ? closeBerths(w, seed, setup.ships.length) : w.waters),
    ...(sc.sea === 'swell' && { sea: swellOf(w.seed, w.planet.height) }),
  };
  return sail(setup, waters, sc, dir);
}

export function sail(
  setup: MatchSetup,
  waters: Waters,
  sc: Pick<
    MatchScenario,
    'match' | 'players' | 'thumb' | 'seconds' | 'gunnery'
  >,
  dir: string | undefined
) {
  const m = createMatch(setup, waters),
    state = m.view,
    seed = setup.match;
  const players = new Set<number>(),
    sights = new Map<number, Sighter>();
  if (sc.players)
    for (const k of state.ships())
      if ((k.id + (sc.match ?? 1)) % sc.players === 0) {
        players.add(k.id);
        if (m.state.aboard.get(k.id)?.mind)
          sights.set(k.id, standIn(hash(seed, k.id), sc.thumb));
      }
  const rules = rulesOf(setup.storm),
    end = sc.seconds ?? closedBy(rules.storm) + MATCH_END.overtime + 60;
  const events = dir ? lines(join(dir, 'events.jsonl')) : null,
    ships = dir ? lines(join(dir, 'ships.jsonl')) : null;
  const seen = watch(state, m.state, waters.depth, players),
    log = record(state, m.state, (p) => -waters.depth(p), events, ships);
  log.start(seed, rules);
  const each = Math.round(1 / STEP);
  let steps = 0;
  const began = performance.now();
  log.second();
  while (!m.done && state.time() < end) {
    log.before();
    lapped(m.state, STILL, log.lap, sights);
    const did = state.last();
    log.after(did);
    seen.step(did);
    if (++steps % each === 0) {
      seen.second(steps / each);
      log.second();
    }
  }
  const ms = performance.now() - began;
  const account = seen.end(steps, ms),
    kept = log.end(),
    why = m.done ? 'race decided' : 'out of time',
    result = m.result();
  events?.write({
    t: r2(state.time()),
    step: steps,
    type: 'end',
    why,
    left: state.alive(),
    hash: result.hash,
  });
  const summary = summaryOf(seed, account, kept, {
    why,
    hash: result.hash,
    wallMs: ms,
    result,
    setup,
    gunnery: sc.gunnery,
  });
  if (dir) {
    events?.close();
    ships?.close();
    writeJson(join(dir, 'summary.json'), {
      scenario: sc,
      ...summary,
      files: { events: events?.count(), ships: ships?.count() },
    });
  }
  return summary;
}

const r2 = (x: number) => Math.round(x * 100) / 100,
  rate = (hits: number, shots: number) => (shots ? r2(hits / shots) : null);

function summaryOf(
  seed: number,
  a: Account,
  kept: ReturnType<ReturnType<typeof record>['end']>,
  end: {
    why: string;
    hash: string;
    wallMs: number;
    result: MatchResult;
    setup: MatchSetup;
    gunnery?: readonly [number, number];
  }
) {
  const ships = a.ships,
    afloat = ships.filter((s) => s.afloat > 0),
    { result, setup } = end;
  const dps = afloat
    .map((s) => s.fighting.dealt / s.afloat)
    .sort((x, y) => x - y);
  const figures = matchFigures({
    ships: setup.ships,
    result,
    shots: a.fired,
    fights: a.sunk.flatMap((k) => (k.fight === null ? [] : [k.fight])),
    heals: a.heals,
  });
  return {
    seed,
    end: end.why,
    hash: end.hash,
    seconds: r2(a.seconds),
    steps: a.steps,
    wallMs: Math.round(end.wallMs),
    left: ships.filter((s) => s.sunk === null).map((s) => s.id),
    figures,
    placements: ships
      .map((s) => ({
        place: result.ships[s.id].place,
        id: s.id,
        team: setup.ships[s.id].team,
        standing: setup.ships[s.id].standing,
        player: s.player,
        sunk: s.sunk,
        afloat: s.afloat,
        kills: s.fighting.kills,
        dealt: r2(s.fighting.dealt),
        taken: r2(s.fighting.taken),
        shots: Object.values(s.fighting.shots).reduce(
          (n, k) => n + (k ?? 0),
          0
        ),
        hits: s.fighting.hits,
        heals: { taken: s.took, healed: r2(s.healed) },
        pinned: s.pinned,
      }))
      .sort((x, y) => x.place - y.place || x.id - y.id),
    combat: {
      byGun: Object.fromEntries(
        Object.entries(a.shots.kind).map(([g, c]) => [
          g,
          {
            shots: c.shots,
            hits: c.hits,
            rate: rate(c.hits, c.shots),
            dealt: r2(c.dealt),
            balls: c.balls,
            short: c.fell,
          },
        ])
      ),
      dps: {
        median: dps.length ? r2(dps[dps.length >> 1]) : null,
        mean: dps.length
          ? r2(dps.reduce((x, y) => x + y, 0) / dps.length)
          : null,
      },
      causes: a.causes,
      quiet: r2(a.quiet),
      lull: r2(a.lull),
    },
    movement: {
      pinned: ships.reduce((n, s) => n + s.pinned, 0),
      aground: ships.reduce((n, s) => n + s.aground, 0),
      worst: [...ships]
        .sort((x, y) => y.pinned - x.pinned)
        .slice(0, 5)
        .filter((s) => s.pinned > 0)
        .map((s) => ({
          id: s.id,
          pinned: s.pinned,
          why: s.why,
          episodes: s.episodes,
        })),
    },
    loot: a.loot,
    cost: { msPerStep: r2(a.msPerStep), parts: kept.cost },
    invariants: kept.invariants,
    result,
    account: a,
    sides: end.gunnery
      ? end.gunnery.map((gunnery, side) => ({
          gunnery,
          ...aimOf(
            a.fired.filter((k) => setup.ships[k.ship].team % 2 === side)
          ),
        }))
      : null,
  };
}
