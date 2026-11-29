import {
  Float32BufferAttribute,
  IcosahedronGeometry,
  Vector3,
  type BufferGeometry,
} from 'three/webgpu';
import {
  mergeVertices,
  toCreasedNormals,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createNoise3 } from '../../math/noise3.ts';
import { random } from '../../math/random.ts';
import { smoothstep } from '../../math/scalar.ts';
import { CREASE } from './tuning.ts';

const ROCK_SALT = 131;
const ROCK_OFFSET = 7;
const BIG_LAYERS = 7;
const SMALL_LAYERS = 6;
const LAYER_SPREAD = 4;
const TILT_SPREAD = 1.4;
const TILT_LOW = 0.3;
const BIG_AT = 0.72;
const SMALL_AT = 0.6;
const AT_SPREAD = 0.22;
const DIP_SPREAD = 0.6;
const DIP_LOW = 0.3;
const BIG_BED = 0.3;
const BED_SPREAD = 0.15;
const SMALL_BED = 0.35;
const BIG_HEIGHT = 0.85;
const BIG_HEIGHT_SPREAD = 0.3;
const BIG_DEPTH = 0.75;
const BIG_DEPTH_SPREAD = 0.3;
const SMALL_HEIGHT = 0.55;
const SMALL_HEIGHT_SPREAD = 0.3;
const SMALL_DEPTH = 0.7;
const SMALL_DEPTH_SPREAD = 0.4;
const NOISE_X_SALT = 17.1;
const NOISE_Y_SALT = 5.3;
const NOISE_Z_SALT = 11.7;
const COARSE_BUMP = 0.28;
const COARSE_RATE = 0.8;
const MIDDLE_BUMP = 0.12;
const MIDDLE_RATE = 1.9;
const FINE_BUMP = 0.04;
const FINE_RATE = 4.5;
const BED_WOBBLE = 0.25;
const BED_RATE = 2.2;
const BED_DRAW = 3;
const CRACK_WIDTH = 0.2;
const CRACK_RATE = 1.3;
const CRACK_DRAW = 4;
const FINE_CRACK = 0.7;
const FINE_CRACK_WIDTH = 0.12;
const FINE_CRACK_RATE = 2.6;
const FINE_CRACK_DRAW = 5;
const LEDGE = 0.12;
const CRACK_INWARD = 0.16;
const CRACK_SQUASH = 0.08;
const CAVITY = 0.6;
const CAVITY_CURVE = 3;

export function rockShape(
  seed: number,
  detail: number,
  big: boolean
): BufferGeometry {
  const rand = random(seed * ROCK_SALT + ROCK_OFFSET),
    noise = createNoise3(seed);
  let g: BufferGeometry = new IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);

  const joints = Array.from(
    {
      length:
        (big ? BIG_LAYERS : SMALL_LAYERS) + Math.floor(rand() * LAYER_SPREAD),
    },
    () => {
      const a = rand() * 2 * Math.PI,
        up = rand() * TILT_SPREAD - TILT_LOW;
      return {
        n: new Vector3(Math.cos(a), up, Math.sin(a)).normalize(),
        at: (big ? BIG_AT : SMALL_AT) + rand() * AT_SPREAD,
      };
    }
  );
  const dip = new Vector3(
    rand() * DIP_SPREAD - DIP_LOW,
    1,
    rand() * DIP_SPREAD - DIP_LOW
  ).normalize();
  const bed = big ? BIG_BED + rand() * BED_SPREAD : SMALL_BED;
  const stretch = big
    ? new Vector3(
        1,
        BIG_HEIGHT + rand() * BIG_HEIGHT_SPREAD,
        BIG_DEPTH + rand() * BIG_DEPTH_SPREAD
      )
    : new Vector3(
        1,
        SMALL_HEIGHT + rand() * SMALL_HEIGHT_SPREAD,
        SMALL_DEPTH + rand() * SMALL_DEPTH_SPREAD
      );

  const pos = g.getAttribute('position'),
    cavity = new Float32Array(pos.count),
    p = new Vector3();
  const v = (q: Vector3, f: number, k: number) =>
    noise.value(
      q.x * f + k * NOISE_X_SALT,
      q.y * f + k * NOISE_Y_SALT,
      q.z * f + k * NOISE_Z_SALT
    );
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.multiplyScalar(
      1 +
        COARSE_BUMP * v(p, COARSE_RATE, 0) +
        MIDDLE_BUMP * v(p, MIDDLE_RATE, 1) +
        FINE_BUMP * v(p, FINE_RATE, 2)
    );
    for (const { n, at } of joints) {
      const over = p.dot(n) - at;
      if (over > 0) p.addScaledVector(n, -over);
    }
    const s = p.dot(dip) / bed + BED_WOBBLE * v(p, BED_RATE, BED_DRAW);
    const under = s - Math.floor(s);
    const crack = Math.max(
      smoothstep(CRACK_WIDTH, 0, Math.abs(v(p, CRACK_RATE, CRACK_DRAW))),
      FINE_CRACK *
        smoothstep(
          FINE_CRACK_WIDTH,
          0,
          Math.abs(v(p, FINE_CRACK_RATE, FINE_CRACK_DRAW))
        )
    );
    const ledge = big ? LEDGE * under * under : 0;
    const inward = 1 - ledge - CRACK_INWARD * crack;
    p.x *= inward;
    p.z *= inward;
    p.y *= 1 - CRACK_SQUASH * crack;
    p.multiply(stretch);
    pos.setXYZ(i, p.x, p.y, p.z);
    cavity[i] = Math.max(crack, big ? CAVITY * under ** CAVITY_CURVE : 0);
  }
  g.setAttribute('cavity', new Float32BufferAttribute(cavity, 1));
  return toCreasedNormals(g, CREASE);
}
