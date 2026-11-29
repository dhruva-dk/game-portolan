import { CHART_PREVIEW } from './tuning.ts';
import type { Chart } from './chart.ts';
import { cellOf } from '../planet/cells.ts';
import { coastLines } from '../planet/land/coastline.ts';
import { landOf, planetOf } from '../planet/land/land.ts';
import { seedOf } from '../planet/seeds.ts';
import { GOLDEN_HALF_TURNS } from '../math/scalar.ts';
import { XYZ } from '../math/sphere.ts';

export function charted(name: string): {
  reply: Chart;
  transfer: Transferable[];
} {
  const seed = seedOf(name);
  const land = landOf(seed);
  const lines = coastLines(land.shore);
  const kept: number[] = [],
    runs: number[] = [0];
  for (const line of lines) {
    for (const [i, p] of line.entries())
      if (i % CHART_PREVIEW.every === 0 || i === line.length - 1)
        kept.push(p[0], p[1], p[2]);
    runs.push(kept.length / XYZ);
  }
  const dots: number[] = [];
  for (let i = 0; i < CHART_PREVIEW.dots; i++) {
    const y = 1 - (2 * (i + 0.5)) / CHART_PREVIEW.dots,
      r = Math.sqrt(1 - y * y),
      a = i * Math.PI * GOLDEN_HALF_TURNS;
    const x = r * Math.cos(a),
      z = r * Math.sin(a);
    if ((land.shore[cellOf([x, y, z])] ?? 0) < 0) dots.push(x, y, z);
  }
  const chart: Chart = {
    name,
    points: Float32Array.from(kept),
    runs: Uint32Array.from(runs),
    land: Float32Array.from(dots),
    start: planetOf(seed, land).start.at,
  };
  return {
    reply: chart,
    transfer: [chart.points.buffer, chart.runs.buffer, chart.land.buffer],
  };
}
