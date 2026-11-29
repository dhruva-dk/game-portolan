import {
  abs,
  float,
  max,
  min,
  mix,
  saturate,
  sin,
  smoothstep,
  texture,
} from 'three/tsl';
import type { Read } from '../view/charts.ts';
import { CASCADES } from '../../planet/sea/cascades.ts';
import { FOAMING, type Waves } from './waves.ts';
import type { FloatNode } from '../tsl.ts';
import {
  LOBE,
  BENT,
  SCALLOP,
  CRISP,
  LINE,
  EDGE,
  AIR,
  PLUME,
} from './tuning.ts';

const LINE_SOFT = 0.3;
const FIELD_Y_RATE = 0.7;
const FIELD_Y_RATE_TWO = 0.8;
const FIELD_X_RATE = 0.6;
const FINE_FROM = 0.25;
const FINE_TO = 1.5;
const FINE_FIELD = 0.4;
const FOAM_EDGE = 0.05;

export function createFoam(waves: Waves) {
  return (
    c: Read,
    other: FloatNode,
    thickness: FloatNode,
    footprint: FloatNode
  ): { foam: FloatNode; air: FloatNode } => {
    let whitecap: FloatNode = float(0);
    for (const [k, L] of CASCADES.slice(0, FOAMING).entries())
      whitecap = whitecap.add(
        texture(waves.displacement[k], c.q.div(L)).grad(
          c.dx.div(L),
          c.dy.div(L)
        ).w
      );
    const cover = saturate(whitecap.add(other));
    const swash = smoothstep(0, EDGE, thickness).mul(
      smoothstep(LINE, LINE * LINE_SOFT, thickness)
    );
    const all = saturate(max(cover, swash));
    const u = c.q.mul(Math.PI / LOBE);
    const field = abs(sin(u.x.add(sin(u.y.mul(FIELD_Y_RATE)).mul(BENT)))).mul(
      abs(
        sin(u.y.mul(FIELD_Y_RATE_TWO).add(sin(u.x.mul(FIELD_X_RATE)).mul(BENT)))
      )
    );
    const fine = smoothstep(LOBE * FINE_FROM, LOBE * FINE_TO, footprint);
    const cutAt = all
      .add(mix(field, float(FINE_FIELD), fine).sub(0.5).mul(SCALLOP))
      .sub(0.5);
    const w = min(
      max(mix(float(CRISP), float(0.5), fine), footprint.mul(SCALLOP / LOBE)),
      0.5
    );
    const foam = smoothstep(w.negate(), w, cutAt).mul(
      smoothstep(0, FOAM_EDGE, all)
    );
    return { foam, air: cover.mul(AIR).mul(saturate(thickness.div(PLUME))) };
  };
}
