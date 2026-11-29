import { stopwatch } from '../stopwatch.ts';
import { findPath, openAt } from '../../src/sim/route.ts';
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

const ms = (n: number) => n.toFixed(3);

export function routes(): string {
  const { waters } = worldOf(),
    ch = waters.chart;
  const rand = random(17),
    across: { p: Vec3; q: Vec3 }[] = [];
  while (across.length < 24) {
    const z = 2 * rand() - 1,
      a = 2 * Math.PI * rand(),
      s = Math.sqrt(1 - z * z),
      p: Vec3 = [s * Math.cos(a), z, s * Math.sin(a)];
    const d = 150 + 100 * rand(),
      q = along(p, bearingAt(p, 2 * Math.PI * rand()), d).p,
      n = Math.ceil(d / 6);
    const line = Array.from({ length: n }, (_, k) =>
      normalize(add(scale(p, 1 - k / n), q, k / n))
    );
    if (openAt(ch, p) && openAt(ch, q) && !line.every((x) => openAt(ch, x)))
      across.push({ p, q });
  }
  findPath(ch, across[0].p, across[0].q);
  const times = across.map(({ p, q }) => {
    let best = Infinity;
    for (let k = 0; k < 5; k++) {
      const t = stopwatch();
      findPath(ch, p, q);
      best = Math.min(best, t.took());
    }
    return best;
  });
  const mean = times.reduce((s, x) => s + x, 0) / times.length;
  return `a route across the land: ${ms(mean)} ms (the most ${ms(Math.max(...times))}), world made in ${worldOf().ms.toFixed(0)} ms`;
}

export function territory(ships = 80, steps = 1800): string {
  const whole: Cap = { center: [0, 1, 0], radius: Math.PI };
  const rand = random(7),
    t = territoryOf(ships),
    stride = 12 / 30;
  const at: Vec3[] = [],
    heading: Vec3[] = [];
  for (let i = 0; i < ships; i++) {
    const z = 2 * rand() - 1,
      a = 2 * Math.PI * rand(),
      s = Math.sqrt(1 - z * z),
      p: Vec3 = [s * Math.cos(a), z, s * Math.sin(a)];
    at.push(p);
    heading.push(
      normalize(cross(Math.abs(p[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], p))
    );
  }
  beginTerritory(t, at, 0);
  const turn = new Float64Array(ships);
  let worst = 0,
    total = 0;
  for (let k = 0; k < steps; k++) {
    const moves: Move[] = at.map((p, i) => {
      if (rand() < 1 / 60) turn[i] = (rand() * 2 - 1) * 0.42;
      const h = normalize(
        add(
          scale(heading[i], Math.cos(turn[i] / 30)),
          cross(p, heading[i]),
          Math.sin(turn[i] / 30)
        )
      );
      const to = normalize(add(p, h, stride / R));
      heading[i] = normalize(add(h, to, -dot(h, to)));
      return { id: i, from: p, to };
    });
    const t0 = stopwatch();
    stepTerritory(t, moves, k / 30, whole);
    const took = t0.took();
    worst = Math.max(worst, took);
    total += took;
    moves.forEach((m, i) => (at[i] = m.to));
  }
  return `territory, ${ships} ships for ${steps / 30} s: ${ms(total / steps)} ms a step, ${ms(worst)} at worst`;
}

if (import.meta.main) {
  console.log(routes());
  console.log(territory());
}
