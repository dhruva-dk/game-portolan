import {
  Fn,
  If,
  cameraPosition,
  float,
  floor,
  fract,
  length,
  mix,
  mx_cell_noise_float,
  select,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import type { FloatNode, Vec2Node, Vec3Node, Vec4Node } from '../tsl.ts';
import { STONE, TUFT, CRISP, STREWN_NEAR, FAR, SHALLOWEST } from './tuning.ts';

const CENTER_DRAWS = [1, 2, 3] as const;
const CELL_SALT = 7.31;
const SHARE_DRAW = 4;
const PACKING = 0.55;
const STONE_GAIN = 0.85;
const STONE_FLOOR = 0.15;
const TUFT_FROM = 0.02;
const TUFT_TO = 0.4;
const TUFT_GAIN = 0.8;
const TUFT_FLOOR = 0.2;
const THICK_GAIN = 0.6;
const THICK_FLOOR = 0.4;
const TUFT_SALT = 101;

const ball = (
  p: Vec3Node,
  share: number,
  radius: number[],
  k: number
): FloatNode => {
  const cell = floor(p),
    f = fract(p);
  const h = (o: number): FloatNode =>
    mx_cell_noise_float(cell.add(k + o * CELL_SALT));
  const r = mix(float(radius[0]), float(radius[1]), h(0));
  const center = vec3(
    h(CENTER_DRAWS[0]),
    h(CENTER_DRAWS[1]),
    h(CENTER_DRAWS[2])
  )
    .mul(float(1).sub(r.mul(2)))
    .add(r);
  const inside = float(1)
    .sub(length(f.sub(center)).div(r))
    .clamp(0, 1);
  return inside.mul(select(h(SHARE_DRAW).lessThan(share), float(1), float(0)));
};

export function createStrewn() {
  const mean = (s: typeof STONE) =>
    s.share * Math.PI * ((s.radius[0] + s.radius[1]) / 2) ** 2 * PACKING;
  return Fn(([p, height, cover]: [Vec3Node, FloatNode, Vec4Node]): Vec2Node => {
    const deep = smoothstep(-SHALLOWEST, -SHALLOWEST - 0.5, height);
    const stones = deep.mul(cover.y.mul(STONE_GAIN).add(STONE_FLOOR)),
      tufts = deep.mul(
        smoothstep(TUFT_FROM, TUFT_TO, cover.x).mul(TUFT_GAIN).add(TUFT_FLOOR)
      );
    const s = stones.mul(mean(STONE)).toVar(),
      t = tufts.mul(mean(TUFT)).toVar();
    const far = length(p.sub(cameraPosition));
    If(far.lessThan(FAR).and(deep.greaterThan(0)), () => {
      const fade = smoothstep(STREWN_NEAR, FAR, far);
      const shape = (
        lattice: typeof STONE,
        thick: FloatNode,
        k: number
      ): FloatNode => {
        const into = ball(
          p.div(lattice.cell),
          lattice.share,
          lattice.radius,
          k
        ).mul(thick.mul(THICK_GAIN).add(THICK_FLOOR));
        return smoothstep(lattice.rim, lattice.rim + CRISP, into);
      };
      s.assign(mix(shape(STONE, stones, 0), s, fade));
      t.assign(mix(shape(TUFT, tufts, TUFT_SALT), t, fade));
    });
    return vec2(s, t);
  });
}
