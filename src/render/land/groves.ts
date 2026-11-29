import { Sphere, Vector3, type InstancedMesh } from 'three/webgpu';
import type { Eye, View } from '../view/view.ts';
import type { World } from '../../planet/world.ts';
import {
  R,
  distance,
  horizonDistance,
  place,
  type Vec3,
} from '../../math/sphere.ts';
import { scatterTerrain } from '../../planet/land/land.ts';
import type { Light } from '../sky/light.ts';
import { createPalms } from './palms.ts';
import { KINDS, createRocks } from './rocks.ts';
import type { Shade } from './shadow.ts';
import { SHAPES, createShrubs } from './shrubs.ts';
import { castBy, showTiles, type Instances } from './site.ts';
import { TOPS, GROVES_LEANS, FOOT, SHADE, REACH } from './tuning.ts';

interface Tile {
  readonly at: Vec3;
  readonly reach: number;
  readonly top: number;
}

interface Level {
  readonly drawn: Instances[];
  readonly from: number;
  readonly to: number;
}

export interface Groves {
  readonly meshes: InstancedMesh[];
  readonly casters: Instances[];
  readonly tiles: readonly Tile[];
  readonly bounds: readonly Sphere[];
  readonly shades: readonly Shade[];
  readonly levels: readonly Level[];
  readonly reaches: readonly number[];
  readonly off: Float64Array;
  readonly order: Int32Array;
  readonly seen: Int32Array;
  readonly shown: Int32Array;
  readonly covered: Int32Array;
  saw: number;
  showed: number;
  cast: number;
  readonly cuts: Int32Array;
  readonly was: Int32Array;
}

export function createGroves(
  world: Pick<World, 'land' | 'planet' | 'seed'>,
  view: View,
  light: Light
): Groves {
  const { planet } = world;
  const tiles = scatterTerrain(world.land, planet, world.seed, {
    shrubs: SHAPES,
    big: KINDS.big.shapes,
    boulders: KINDS.boulder.shapes,
  });
  const charts = tiles.map((t) => t.chart);
  const rocks = createRocks(
    tiles.map((t) => t.rocks),
    charts,
    view,
    light
  );
  const palms = createPalms(
    tiles.map((t) => t.palms),
    charts,
    light
  );
  const shrubs = createShrubs(
    tiles.map((t) => t.shrubs),
    charts,
    light
  );
  const casters = [...rocks[0], ...palms[0], ...shrubs[0]];
  const CUTS = [...new Set(Object.values(REACH).flat())].sort((a, b) => a - b);
  const levels = (
    [
      [palms, REACH.palms],
      [shrubs, REACH.shrubs],
      [rocks, REACH.rocks],
    ] as const
  ).flatMap(([kind, reach]) =>
    kind.map((drawn: Instances[], j) => ({
      drawn,
      from: j === 0 ? -1 : CUTS.indexOf(reach[j - 1]),
      to: CUTS.indexOf(reach[j]),
    }))
  );
  const bounds = tiles.map((t) => {
    const low = -FOOT - (t.reach + GROVES_LEANS) ** 2 / (2 * R),
      high = t.top + TOPS;
    return new Sphere(
      new Vector3(...place(t.chart.at, (low + high) / 2)),
      Math.hypot(t.reach + GROVES_LEANS, (high - low) / 2)
    );
  });
  const shades: Shade[] = tiles.map((t) => ({ chart: t.chart, reach: SHADE }));
  const n = tiles.length;
  return {
    meshes: levels.flatMap((l) => l.drawn.map((c) => c.mesh)),
    casters,
    tiles: tiles.map((t) => ({ at: t.chart.at, reach: t.reach, top: t.top })),
    bounds,
    shades,
    levels,
    reaches: CUTS,
    off: new Float64Array(n),
    order: Int32Array.from({ length: n }, (_, i) => i),
    seen: new Int32Array(n),
    shown: new Int32Array(n),
    covered: new Int32Array(n),
    saw: 0,
    showed: -1,
    cast: -1,
    cuts: new Int32Array(CUTS.length),
    was: new Int32Array(CUTS.length),
  };
}

function unchanged(g: Groves): boolean {
  const { cuts, was, seen, shown, saw } = g;
  let same = saw === g.showed;
  for (let k = 0; same && k < cuts.length; k++) same = cuts[k] === was[k];
  for (let k = 0; same && k < saw; k++) same = seen[k] === shown[k];
  if (same) return true;
  shown.set(seen.subarray(0, saw));
  was.set(cuts);
  g.showed = saw;
  return false;
}

export function grovesSeen(g: Groves, eye: Readonly<Eye>): Shade | null {
  const { tiles, off, order, covered, seen, cuts, bounds } = g,
    CUTS = g.reaches,
    n = tiles.length;
  if (n === 0) return null;
  const horizon = horizonDistance(eye.height);
  for (let i = 0; i < n; i++)
    off[i] = distance(eye.position, tiles[i].at) - tiles[i].reach;
  for (let k = 1; k < n; k++) {
    const i = order[k];
    let j = k - 1;
    for (; j >= 0 && off[order[j]] > off[i]; j--) order[j + 1] = order[j];
    order[j + 1] = i;
  }
  const nearest = order[0];
  if (nearest !== g.cast) {
    g.cast = nearest;
    const center = tiles[nearest].at;
    let m = 0;
    for (let i = 0; i < n; i++)
      if (distance(tiles[i].at, center) < SHADE + tiles[i].reach + GROVES_LEANS)
        covered[m++] = i;
    for (const c of g.casters) castBy(c, covered, 0, m);
  }
  let saw = 0;
  let c = 0;
  for (let k = 0; k < n; k++) {
    const i = order[k],
      t = tiles[i];
    if (
      off[i] - GROVES_LEANS < horizon + horizonDistance(t.top + TOPS) &&
      eye.frustum.intersectsSphere(bounds[i])
    ) {
      const d = Math.hypot(Math.max(off[i], 0), eye.height);
      for (; c < CUTS.length && d >= CUTS[c]; c++) cuts[c] = saw;
      seen[saw++] = i;
    }
  }
  for (; c < CUTS.length; c++) cuts[c] = saw;
  g.saw = saw;
  if (!unchanged(g))
    for (const { drawn, from, to } of g.levels)
      for (const d of drawn)
        showTiles(d, seen, from < 0 ? 0 : cuts[from], cuts[to]);
  return g.shades[nearest];
}
