import {
  abs,
  clamp,
  exp,
  float,
  length,
  luminance,
  max,
  min,
  mix,
  mod,
  pow,
  screenUV,
  select,
  smoothstep,
  step,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { type Rgb } from '../palette.ts';
import type { FloatNode, Vec3Node } from '../tsl.ts';
import * as scalar from '../../math/scalar.ts';
import { DAY, DAWN, STORM, GRADE_KNEE, BURNT, WHITENED } from './tuning.ts';
import type { Look } from './tuning.ts';
import {
  SRGB_SLOPE,
  SRGB_GAMMA,
  SRGB_SCALE,
  SRGB_OFFSET,
  LINEAR_KNEE,
} from '../../math/color.ts';
import { DEGREES_PER_TURN } from '../../math/turn.ts';

const DARKEST = 1e-6;
const TEMP_SHIFT = 0.09;
const TINT_SHIFT = 0.02;
const TINT_GREEN = 0.05;
const MIDDLE_GREY = 0.18;
const SEXTANTS = 6;
const BLUE_SEXTANT = 4;
const DEGREES_PER_SEXTANT = DEGREES_PER_TURN / SEXTANTS;
const HUE_WRAP = DEGREES_PER_TURN * 1.5;
const WARM_HUE = 35;
const WARM_WIDTH = 50;
const SEA_HUE = 175;
const SEA_WIDTH = 45;
const SKY_HUE = 220;
const SKY_WIDTH = 40;
const DARKEST_OPEN = 1e-4;
const VIGNETTE_X = 1.4;
const VIGNETTE_Y = 1.1;
const VIGNETTE_FROM = 0.15;
const VIGNETTE_TO = 0.8;

type Amount = Exclude<keyof Look, 'fadeTo'>;
const amounts = <T>(each: (k: Amount) => T): { [K in Amount]: T } => ({
  exposure: each('exposure'),
  temp: each('temp'),
  tint: each('tint'),
  contrast: each('contrast'),
  saturation: each('saturation'),
  warm: each('warm'),
  sea: each('sea'),
  sky: each('sky'),
  fade: each('fade'),
  vignette: each('vignette'),
});

function between(a: Look, b: Look, t: number): Look {
  const [u, v] = [a.fadeTo, b.fadeTo];
  const fadeTo: Rgb = [
    scalar.lerp(u[0], v[0], t),
    scalar.lerp(u[1], v[1], t),
    scalar.lerp(u[2], v[2], t),
  ];
  return { ...amounts((k) => scalar.lerp(a[k], b[k], t)), fadeTo };
}

function dayLook(rise: number, rising = false): Look {
  let i = 0;
  while (i < DAY.length - 2 && rise > DAY[i + 1][0]) i++;
  const [e0, a] = DAY[i],
    [e1, b] = DAY[i + 1];
  const day = between(a, b, scalar.smoothstep(e0, e1, rise));
  return rising
    ? between(day, DAWN, 1 - scalar.smoothstep(DAY[0][0], DAY[1][0], rise))
    : day;
}

const curve = (light: Vec3Node): Vec3Node => {
  const c = max(light, vec3(0)),
    top = max(max(c.x, c.y), max(c.z, DARKEST));
  const rolled = float(1)
    .sub(exp(top.sub(GRADE_KNEE).div(GRADE_KNEE - 1)))
    .mul(1 - GRADE_KNEE)
    .add(GRADE_KNEE);
  const held = c.mul(
    select(top.greaterThan(GRADE_KNEE), rolled.div(top), float(1))
  );
  return clamp(
    mix(held, vec3(1), smoothstep(1, BURNT, top).mul(WHITENED)),
    0,
    1
  );
};
export const encode = (c: Vec3Node): Vec3Node =>
  mix(
    c.mul(SRGB_SLOPE),
    pow(max(c, vec3(0)), vec3(1 / SRGB_GAMMA))
      .mul(SRGB_SCALE)
      .sub(SRGB_OFFSET),
    step(vec3(LINEAR_KNEE), c)
  );

type Mixed = { [K in Amount]: FloatNode } & { fadeTo: Vec3Node };
function mixed(a: Look, b: Look, t: FloatNode): Mixed {
  return {
    ...amounts((k) => mix(float(a[k]), float(b[k]), t)),
    fadeTo: mix(vec3(...a.fadeTo), vec3(...b.fadeTo), t),
  };
}

function looked(l: Mixed, color: Vec3Node): Vec3Node {
  const balance = vec3(
    float(1).add(l.temp.mul(TEMP_SHIFT)).sub(l.tint.mul(TINT_SHIFT)),
    float(1).add(l.tint.mul(TINT_GREEN)),
    float(1).sub(l.temp.mul(TEMP_SHIFT)).sub(l.tint.mul(TINT_SHIFT))
  );
  const c = pow(
    max(color.mul(balance), vec3(DARKEST)).div(MIDDLE_GREY),
    vec3(l.contrast)
  ).mul(MIDDLE_GREY);
  const mx = max(max(c.x, c.y), c.z),
    chroma = max(mx.sub(min(min(c.x, c.y), c.z)), DARKEST);
  const hue = select(
    mx.equal(c.x),
    mod(c.y.sub(c.z).div(chroma).add(SEXTANTS), SEXTANTS),
    select(
      mx.equal(c.y),
      c.z.sub(c.x).div(chroma).add(2),
      c.x.sub(c.y).div(chroma).add(BLUE_SEXTANT)
    )
  ).mul(DEGREES_PER_SEXTANT);
  const band = (center: number, width: number) =>
    max(
      float(1).sub(
        abs(
          mod(hue.sub(center - HUE_WRAP), DEGREES_PER_TURN).sub(
            DEGREES_PER_TURN / 2
          )
        ).div(width)
      ),
      0
    );
  const s = l.saturation.mul(
    float(1)
      .add(l.warm.sub(1).mul(band(WARM_HUE, WARM_WIDTH)))
      .add(l.sea.sub(1).mul(band(SEA_HUE, SEA_WIDTH)))
      .add(l.sky.sub(1).mul(band(SKY_HUE, SKY_WIDTH)))
  );
  const saturated = mix(vec3(luminance(c)), c, s);
  return max(mix(saturated, l.fadeTo, l.fade), vec3(0));
}

export function createGrade(rise: number, rising: boolean, open: Vec3Node) {
  const day = dayLook(rise, rising);
  const vignette = uniform(day.vignette);
  const gain = float(2 ** day.exposure).div(max(luminance(open), DARKEST_OPEN));
  const grade = (color: Vec3Node, storm: FloatNode): Vec3Node => {
    const v = length(screenUV.sub(0.5).mul(vec2(VIGNETTE_X, VIGNETTE_Y)));
    const corner = float(1).sub(
      smoothstep(VIGNETTE_FROM, VIGNETTE_TO, v).mul(
        mix(vignette, STORM.vignette, storm)
      )
    );
    const toned = curve(
      color
        .mul(corner)
        .mul(gain)
        .mul(mix(float(1), float(2 ** (STORM.exposure - day.exposure)), storm))
    );
    return looked(mixed(day, STORM, storm), toned);
  };
  return { grade, gain };
}
