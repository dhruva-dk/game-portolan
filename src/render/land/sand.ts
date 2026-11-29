import { dot, float, fract, max, mix, vec3 } from 'three/tsl';
import {
  ROCK,
  SAND,
  SAND_DRY,
  SAND_DUNE,
  SAND_LOAM,
  SAND_SHORE,
  SEABED_SAND,
  SEABED_STONE,
  SEABED_WEED,
  STRATUM,
  type Tones,
} from '../palette.ts';
import { BANDS } from '../../planet/land/land.ts';
import type { View } from '../view/view.ts';
import type { Ground } from './ground.ts';
import type { Light } from '../sky/light.ts';
import { createStrewn } from './strewn.ts';
import { cut, type FloatNode, type Vec3Node } from '../tsl.ts';
import { GRASS, BARE, STRATA, STRATUM_SHARE } from './tuning.ts';

const MOTTLE_RUBBLE = 0.3;
const WEED_SPREAD = 0.3;
const LOAM_SPREAD = 0.25;
const DUNE_RAGGED = 6;

const {
  shore: SHORE,
  beach: BEACH,
  dry: DRY,
  loam: LOAM_AT,
  rubble: RUBBLE,
  ragged: RAGGED,
} = BANDS;

export type Sand = (p: Vec3Node, n: Vec3Node) => Vec3Node;

interface Toned {
  readonly lit: Vec3Node;
  readonly shadow: Vec3Node;
}

const laid = (tone: Toned, t: Tones, share: FloatNode): Toned => ({
  lit: mix(tone.lit, vec3(...t.lit), share),
  shadow: mix(tone.shadow, vec3(...t.shadow), share),
});

export function createSand(
  view: View,
  ground: Ground,
  light: Light,
  dune: number
): Sand {
  const strewn = createStrewn();
  return (p, n) => {
    const height = view.altitude(p),
      cover = ground.cover(p);
    const mottle = cover.z.sub(0.5);
    const level = height.add(mottle.mul(RAGGED));
    let tone: Toned = {
      lit: vec3(...SEABED_SAND.lit),
      shadow: vec3(...SEABED_SAND.shadow),
    };
    tone = laid(
      tone,
      SEABED_STONE,
      cut(cover.y.add(mottle.mul(MOTTLE_RUBBLE)), RUBBLE)
    );
    tone = laid(
      tone,
      SEABED_WEED,
      cut(cover.x.add(cover.w.sub(0.5).mul(WEED_SPREAD)), GRASS)
    );
    const strewed = strewn(p, height, cover);
    tone = laid(tone, SEABED_STONE, strewed.x);
    tone = laid(tone, SEABED_WEED, strewed.y);
    tone = laid(tone, SAND_SHORE, cut(level, SHORE));
    tone = laid(tone, SAND, cut(level, BEACH));
    tone = laid(tone, SAND_DRY, cut(level, DRY));
    tone = laid(
      tone,
      SAND_LOAM,
      cut(cover.x.add(cover.w.sub(0.5).mul(LOAM_SPREAD)), LOAM_AT).mul(
        cut(level, DRY)
      )
    );
    tone = laid(
      tone,
      SAND_DUNE,
      cut(level.add(mottle.mul(RAGGED * DUNE_RAGGED)), dune)
    );
    const cliff = cut(float(1).sub(dot(n, view.up(p))), 1 - BARE);
    const tops = cut(cover.y.add(mottle.mul(MOTTLE_RUBBLE)), RUBBLE).mul(
      cut(level, DRY)
    );
    const bare = max(cliff, tops).mul(cut(height, SHORE));
    tone = laid(tone, ROCK, bare);
    tone = laid(
      tone,
      STRATUM,
      bare.mul(cut(fract(level.div(STRATA)), 1 - STRATUM_SHARE))
    );
    return light.toon(p, n, tone.lit, tone.shadow);
  };
}
