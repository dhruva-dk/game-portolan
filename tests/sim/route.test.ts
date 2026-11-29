import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshMemory, think, type Memory } from '../../src/sim/bot/bot.ts';
import { ROAMING } from '../../src/sim/bot/tuning.ts';
import { afloat, type Vessel } from '../../src/sim/collision.ts';
import { stepFleet } from '../../src/sim/fleet-step.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import {
  cellCenter,
  navGridOf,
  openAt,
  type NavGrid,
} from '../../src/sim/nav-grid.ts';
import { course } from '../../src/sim/route.ts';
import { findPath } from '../../src/sim/path-search.ts';
import { ROUTE } from '../../src/sim/tuning.ts';
import { clearance, type Depth } from '../../src/sim/grounding.ts';
import { shipAt } from '../../src/sim/ship.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import {
  add,
  along,
  bearingAt,
  distance,
  frameAt,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';
import { fromLatLon } from '../../tools/math/lat-lon.ts';
import { random } from '../../src/math/random.ts';
import { EVEN_SHIP, ownOf, botOf } from './setups.ts';

const start = fromLatLon(0.2, 0.3);
const { east, north } = frameAt(start);
const at = (x: number, y: number): Vec3 =>
  along(
    start,
    add(
      scale(east, x / Math.hypot(x, y) || 0),
      north,
      y / Math.hypot(x, y) || 0
    ),
    Math.hypot(x, y)
  ).p;

const island = (c: Vec3, r: number) => (p: Vec3) => (distance(p, c) - r) / 3;
const sea =
  (...parts: ((p: Vec3) => number)[]): Depth =>
  (p) =>
    Math.min(30, ...parts.map((f) => f(p)));

const length = (cells: readonly number[]) =>
  cells
    .slice(1)
    .reduce((s, c, i) => s + distance(cellCenter(cells[i]), cellCenter(c)), 0);
const allOpen = (ch: NavGrid, cells: readonly number[]) =>
  cells.every((c) => ch.open[c] === 1);
const stepsOpen = (ch: NavGrid, cells: readonly number[]) =>
  cells.slice(1).every((c, i) => {
    const a = cellCenter(cells[i]),
      b = cellCenter(c);
    return distance(a, b) < 12 && openAt(ch, normalize(add(a, b)));
  });

const round = sea(island(start, 70));
const roundChart = navGridOf(round);

test('a route is found round a round island, all open water, not much longer than the way round', () => {
  const a = at(-110, 0),
    b = at(110, 0);
  const r = findPath(roundChart, a, b);
  assert.ok(
    r.found && allOpen(roundChart, r.cells) && stepsOpen(roundChart, r.cells)
  );
  const rc = 77.5,
    tangent = Math.sqrt(110 * 110 - rc * rc),
    arc = rc * (Math.PI - 2 * Math.acos(rc / 110));
  const least = 2 * tangent + arc,
    got = length(r.cells);
  assert.ok(got < 1.15 * least, `${got} m`);
  assert.ok(
    Math.min(...r.cells.map((c) => distance(cellCenter(c), start))) > 77.5
  );
});

test('ships in open water wanting a route in one step look for it over the next few, not all in that step', () => {
  const ships = Array.from({ length: 20 }, (_, i) => at(-130, -95 + 10 * i)),
    mark = at(130, 0);
  const routes = ships.map(() => null as ReturnType<typeof course>['route']);
  const looked: number[] = [];
  for (let step = 0; step < ROUTE.spread; step++) {
    let n = 0;
    ships.forEach((p, i) => {
      const had = routes[i]?.cells.length ?? 0;
      routes[i] = course(roundChart, p, mark, routes[i], STEP).route;
      if (had === 0 && (routes[i]?.cells.length ?? 0) > 0) n++;
    });
    looked.push(n);
  }
  assert.ok(routes.every((r) => r && r.cells.length > 0 && r.found));
  assert.ok(Math.max(...looked) <= ships.length / 2, `${looked}`);
});

test('a route goes through a strait rather than round', () => {
  const depth = sea(island(at(-100, 0), 70), island(at(100, 0), 70)),
    ch = navGridOf(depth);
  const r = findPath(ch, at(0, -120), at(0, 120));
  assert.ok(r.found && allOpen(ch, r.cells) && stepsOpen(ch, r.cells));
  const through = Math.min(
    ...r.cells.map((c) => distance(cellCenter(c), start))
  );
  assert.ok(through < 10 && length(r.cells) < 1.2 * 240);
});

test('no route into enclosed water: the route runs to the nearest it can reach', () => {
  const depth = sea((p) => (Math.abs(distance(p, start) - 75) - 15) / 3),
    ch = navGridOf(depth);
  assert.ok(openAt(ch, start));
  const r = findPath(ch, at(0, -200), start);
  assert.equal(r.found, false);
  assert.ok(allOpen(ch, r.cells));
  const end = cellCenter(r.cells.at(-1)!);
  assert.ok(
    distance(end, start) > 90 && distance(end, start) < 110,
    `${distance(end, start)} m`
  );
  assert.equal(findPath(ch, start, at(0, -200)).found, false);
});

function voyage(
  depth: Depth,
  ch: NavGrid | null,
  from: Vessel,
  mark: Vec3,
  seed: number,
  most = 90
) {
  let fleet = [from],
    m: Memory = freshMemory(seed, from.ship.at),
    least = Infinity;
  for (let n = 1; n <= most / STEP; n++) {
    m = { ...m, goal: mark, since: 0 };
    const r = think(ownOf(fleet[0]), [], { depth, chart: ch }, m, botOf(seed));
    m = r.memory;
    fleet = stepFleet(
      fleet,
      [r.helm],
      STEP,
      depth,
      fleet.map(() => EVEN_SHIP)
    ).fleet;
    least = Math.min(
      least,
      clearance(fleet[0].ship.at, fleet[0].ship.heading, depth).least
    );
    if (distance(fleet[0].ship.at, mark) < ROAMING.arrive)
      return { seconds: n * STEP, least, memory: m };
  }
  return { seconds: Infinity, least, memory: m };
}

test('a bot reaches a mark behind an island in near the least time, which without routes it takes far longer to', () => {
  const mark = at(130, 0),
    rc = 77.5;
  for (const y of [-25, 0, 25]) {
    const from = at(-130, y),
      ship = afloat(1, shipAt(from, east)),
      d = Math.hypot(130, y);
    const tangent = Math.sqrt(d * d - rc * rc),
      arc = rc * (Math.PI - Math.acos(rc / d) - Math.acos(rc / 130));
    const least =
      (tangent + arc + Math.sqrt(130 * 130 - rc * rc) - ROAMING.arrive) /
      EVEN_SHIP.topSpeed;
    const routed = voyage(round, roundChart, ship, mark, 3),
      felt = voyage(round, null, ship, mark, 3);
    assert.ok(routed.least >= 0);
    assert.ok(routed.seconds < 1.3 * least + 4, `${y}: ${routed.seconds} s`);
    assert.ok(
      felt.seconds > 1.2 * routed.seconds,
      `${y}: ${felt.seconds} s without`
    );
  }
  const bay = at(0, 0),
    mouth = at(-75, 0);
  const depth: Depth = (p) =>
    Math.min(
      30,
      Math.max(
        (Math.abs(distance(p, bay) - 75) - 15) / 3,
        (45 - distance(p, mouth)) / 3
      )
    );
  const ch = navGridOf(depth),
    ship = afloat(1, shipAt(at(-160, 0), east));
  const routed = voyage(depth, ch, ship, at(160, 0), 3),
    felt = voyage(depth, null, ship, at(160, 0), 3);
  assert.ok(
    routed.least >= 0 &&
      routed.seconds < 40 &&
      felt.seconds > 2 * routed.seconds
  );
});

test('routed bots sail the same voyage from the same places, to the bit', () => {
  const run = () =>
    [1, 2].map((seed) =>
      voyage(
        round,
        roundChart,
        afloat(1, shipAt(at(-130, 10 * seed), east)),
        at(130, 0),
        seed
      )
    );
  assert.deepEqual(run(), run());
});

test('on the real planet: the chart, a route and 16 routed bots', () => {
  const planet = planetOf(SEED, landOf(SEED)),
    depth: Depth = (p) => -planet.height(p);
  const ch = navGridOf(depth);
  const rand = random(17),
    pairs: { p: Vec3; q: Vec3; d: number }[] = [];
  while (pairs.length < 300) {
    const z = 2 * rand() - 1,
      a = 2 * Math.PI * rand(),
      s = Math.sqrt(1 - z * z),
      p: Vec3 = [s * Math.cos(a), z, s * Math.sin(a)];
    const bearing = 2 * Math.PI * rand(),
      d = 150 + 250 * rand();
    const q = along(p, bearingAt(p, bearing), d).p,
      n = Math.ceil(d / 6);
    const line = Array.from({ length: n }, (_, k) =>
      normalize(add(scale(p, 1 - k / n), q, k / n))
    );
    if (openAt(ch, p) && openAt(ch, q) && !line.every((x) => openAt(ch, x)))
      pairs.push({ p, q, d });
  }
  const across = pairs.filter((r) => r.d < 250).slice(0, 24);
  let found = 0;
  for (const { p: a, q: b } of across) {
    const r = findPath(ch, a, b);
    found += +r.found;
    assert.ok(distance(cellCenter(r.cells.at(-1)!), b) < distance(a, b));
    assert.ok(stepsOpen(ch, r.cells));
  }
  assert.ok(across.length === 24 && found >= 20);

  const tally = { near: [0, 0], far: [0, 0] };
  for (const { p, q, d } of pairs) {
    const wide = findPath(ch, p, q, ROUTE.work * 4);
    if (!wide.found || length(wide.cells) > 1.5 * d) continue;
    const t = d < 250 ? tally.near : tally.far;
    t[0]++;
    t[1] += +findPath(ch, p, q).found;
  }
  assert.ok(
    tally.near[1] >= 0.95 * tally.near[0] && tally.far[1] >= 0.8 * tally.far[0]
  );

  const home = planet.start.at;
  const ring = (bearing: number, meters: number) =>
    along(home, bearingAt(home, bearing), meters).p;
  const ringed: Vessel[] = [];
  for (let k = 0; ringed.length < 16; k++) {
    const p = ring(k * 0.7, 20 + 6 * k);
    if (openAt(ch, p) && depth(p) > 6)
      ringed.push(afloat(ringed.length, shipAt(p, frameAt(p).east)));
  }
  let fleet = ringed;
  const minds = fleet.map((v) => freshMemory(v.id + 1, v.ship.at));
  for (let n = 0; n < 20 / STEP; n++) {
    const helms = fleet.map((v, i) => {
      const r = think(
        ownOf(v),
        fleet.filter((o) => o.id !== v.id).map((o) => ownOf(o)),
        { depth, chart: ch },
        minds[i],
        botOf(v.id + 1)
      );
      minds[i] = r.memory;
      return r.helm;
    });
    fleet = stepFleet(
      fleet,
      helms,
      STEP,
      depth,
      fleet.map(() => EVEN_SHIP)
    ).fleet;
  }
  for (const v of fleet)
    assert.ok(clearance(v.ship.at, v.ship.heading, depth).least >= 0);
});
