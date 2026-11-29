import { stopwatch } from '../stopwatch.ts';
import { findPath } from '../../src/sim/path-search.ts';
import { openAt, type NavGrid } from '../../src/sim/nav-grid.ts';
import {
  territoryOf,
  type Move,
  beginTerritory,
  stepTerritory,
} from '../../src/sim/territory.ts';
import type { Cap } from '../../src/sim/storm.ts';
import { random } from '../../src/math/random.ts';
import {
  R,
  add,
  along,
  bearingAt,
  cross,
  dot,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';
import { worldOf } from './world.ts';

const ROUTES = {
  seed: 17,
  crossings: 24,
  least: 150,
  spread: 100,
  sample: 6,
  tries: 5,
} as const;

const FLEET = {
  seed: 7,
  ships: 80,
  steps: 1800,
  rate: 30,
  speed: 12,
  turnEvery: 60,
  turnMost: 0.42,
  pole: 0.9,
} as const;

const DECIMALS = 3;

const ms = (n: number) => n.toFixed(DECIMALS);

function anywhere(rand: () => number): Vec3 {
  const z = 2 * rand() - 1,
    a = 2 * Math.PI * rand(),
    s = Math.sqrt(1 - z * z);
  return [s * Math.cos(a), z, s * Math.sin(a)];
}

interface Crossing {
  p: Vec3;
  q: Vec3;
}

function crossingsOf(ch: NavGrid, rand: () => number): Crossing[] {
  const across: Crossing[] = [];
  while (across.length < ROUTES.crossings) {
    const p = anywhere(rand);
    const d = ROUTES.least + ROUTES.spread * rand(),
      q = along(p, bearingAt(p, 2 * Math.PI * rand()), d).p,
      n = Math.ceil(d / ROUTES.sample);
    const line = Array.from({ length: n }, (_, k) =>
      normalize(add(scale(p, 1 - k / n), q, k / n))
    );
    if (openAt(ch, p) && openAt(ch, q) && !line.every((x) => openAt(ch, x)))
      across.push({ p, q });
  }
  return across;
}

function fastest(ch: NavGrid, { p, q }: Crossing): number {
  const times = Array.from({ length: ROUTES.tries }, () => {
    const t = stopwatch();
    findPath(ch, p, q);
    return t.took();
  });
  return Math.min(...times);
}

export function routes(): string {
  const { waters } = worldOf(),
    ch = waters.chart;
  const across = crossingsOf(ch, random(ROUTES.seed));
  findPath(ch, across[0].p, across[0].q);
  const times = across.map((c) => fastest(ch, c));
  const mean = times.reduce((s, x) => s + x, 0) / times.length;
  return `a route across the land: ${ms(mean)} ms (the most ${ms(Math.max(...times))}), world made in ${worldOf().ms.toFixed(0)} ms`;
}

interface Boat {
  id: number;
  at: Vec3;
  heading: Vec3;
  turn: number;
}

function boatAt(id: number, rand: () => number): Boat {
  const at = anywhere(rand);
  const side: Vec3 = Math.abs(at[0]) < FLEET.pole ? [1, 0, 0] : [0, 0, 1];
  return { id, at, heading: normalize(cross(side, at)), turn: 0 };
}

function moved(b: Boat, rand: () => number): Move {
  if (rand() < 1 / FLEET.turnEvery) b.turn = (rand() * 2 - 1) * FLEET.turnMost;
  const bend = b.turn / FLEET.rate;
  const h = normalize(
    add(
      scale(b.heading, Math.cos(bend)),
      cross(b.at, b.heading),
      Math.sin(bend)
    )
  );
  const to = normalize(add(b.at, h, FLEET.speed / FLEET.rate / R));
  b.heading = normalize(add(h, to, -dot(h, to)));
  return { id: b.id, from: b.at, to };
}

export function territory(
  ships: number = FLEET.ships,
  steps: number = FLEET.steps
): string {
  const whole: Cap = { center: [0, 1, 0], radius: Math.PI };
  const rand = random(FLEET.seed),
    t = territoryOf(ships);
  const boats = Array.from({ length: ships }, (_, i) => boatAt(i, rand));
  beginTerritory(
    t,
    boats.map((b) => b.at),
    0
  );
  const took: number[] = [];
  for (let k = 0; k < steps; k++) {
    const moves = boats.map((b) => moved(b, rand));
    const t0 = stopwatch();
    stepTerritory(t, moves, k / FLEET.rate, whole);
    took.push(t0.took());
    for (const b of boats) b.at = moves[b.id].to;
  }
  const total = took.reduce((s, x) => s + x, 0);
  return `territory, ${ships} ships for ${steps / FLEET.rate} s: ${ms(total / steps)} ms a step, ${ms(Math.max(0, ...took))} at worst`;
}

if (import.meta.main) {
  console.log(routes());
  console.log(territory());
}
