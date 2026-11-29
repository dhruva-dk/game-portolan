import {
  Euler,
  Matrix4,
  MeshBasicNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import {
  Fn,
  attribute,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  length,
  max,
  mix,
  normalWorld,
  positionWorld,
  select,
  vec3,
} from 'three/tsl';
import { ROCK } from '../palette.ts';
import type { View } from '../view/view.ts';
import type { Rock } from '../../planet/land/land.ts';
import type { Chart } from '../../math/sphere.ts';
import type { Light } from '../sky/light.ts';
import { rockShape } from './rock-shape.ts';
import { createInstances, standing, type Placed } from './site.ts';
import { cut } from '../tsl.ts';
import { ROCKS_LEVELS, WET_TO, WET, CAVITY } from './tuning.ts';

const VANISHING = 1e-12;
const SWAY_X_RATE = 3;
const SWAY = 0.12;
const SWAY_Z_RATE = 5;
const BOULDER_SALT = 51;

export const KINDS = { big: { shapes: 4 }, boulder: { shapes: 4 } };

export function createRocks(
  rocks: Rock[][],
  charts: Chart[],
  view: View,
  light: Light
) {
  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const p = positionWorld;
    const across = cross(dFdx(p), dFdy(p));
    const face = across.div(max(length(across), VANISHING));
    const n = face.mul(
      select(dot(face, normalWorld).lessThan(0), float(-1), float(1))
    );
    const wet = mix(float(WET), float(1), cut(view.altitude(p), WET_TO));
    const shadow = vec3(...ROCK.shadow).mul(wet);
    return light.toon(
      p,
      n,
      mix(
        vec3(...ROCK.lit).mul(wet),
        shadow,
        cut(attribute('cavity', 'float'), CAVITY)
      ),
      shadow
    );
  })();

  const m = new Matrix4(),
    q = new Quaternion(),
    e = new Euler(),
    s = new Vector3(),
    zero = new Vector3();
  const place = (r: Rock, chart: Chart): Placed => {
    e.set(
      Math.sin(r.yaw * SWAY_X_RATE) * SWAY,
      r.yaw,
      Math.cos(r.yaw * SWAY_Z_RATE) * SWAY
    );
    m.compose(zero, q.setFromEuler(e), s.setScalar(r.size));
    return { matrix: standing(chart, r.x, r.y, r.z, m, new Matrix4()) };
  };
  const all = rocks.map((on, i) =>
    on.map((r) => ({ ...place(r, charts[i]), big: r.big, shape: r.shape }))
  );
  return ROCKS_LEVELS.map((level) =>
    [true, false].flatMap((big) =>
      Array.from({ length: level.shapes }, (_, k) =>
        createInstances(
          `${level.name} ${k + (big ? 0 : level.shapes)}`,
          rockShape(
            k + (big ? 1 : BOULDER_SALT),
            big ? level.big : level.boulder,
            big
          ),
          material,
          all.map((on) =>
            on.filter((r) => r.big === big && r.shape % level.shapes === k)
          )
        )
      )
    )
  );
}
