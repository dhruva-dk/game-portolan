import { LOOT_DRAWN } from './tuning.ts';
import { R, distance, dot, type Vec3 } from '../math/sphere.ts';
import type { Loot } from '../sim/read.ts';
import type { LootDraw } from '../render/snapshot.ts';

const LONG_AGO = 1e3;

interface LootSea {
  rise: (at: Vec3, time: number) => number;
  born: (id: number) => number | undefined;
}

export interface LootDrawn {
  readonly sea: LootSea;
  readonly drawn: LootDraw[];
  readonly floating: LootDraw[];
  readonly spots: [number, number, number][];
}

export const lootDrawnOf = (sea: LootSea): LootDrawn => ({
  sea,
  drawn: [],
  floating: [],
  spots: [],
});

export function drawLoot(
  ld: LootDrawn,
  pieces: readonly Loot[],
  eye: Vec3,
  near: Vec3,
  time: number
): LootDraw[] {
  const { sea, drawn, floating, spots } = ld;
  let n = 0;
  for (const l of pieces) {
    if (distance(eye, l.at) > LOOT_DRAWN.within) continue;
    const up =
        dot(near, l.at) > Math.cos(LOOT_DRAWN.riding / R)
          ? sea.rise(l.at, time)
          : 0,
      k = R + up;
    const at = (spots[n] ??= [0, 0, 0]),
      d = (floating[n] ??= { id: 0, at, heal: 'common', born: 0 });
    at[0] = l.at[0] * k;
    at[1] = l.at[1] * k;
    at[2] = l.at[2] * k;
    d.id = l.id;
    d.heal = l.heal;
    d.born = sea.born(l.id) ?? -LONG_AGO;
    drawn[n++] = d;
  }
  drawn.length = n;
  return drawn;
}
