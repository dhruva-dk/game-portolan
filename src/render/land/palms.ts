import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  MeshBasicNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import {
  Fn,
  attribute,
  faceDirection,
  float,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  select,
  uv,
  vec3,
} from 'three/tsl';
import {
  PALM_LEAF,
  PALM_LEAF_OLD,
  PALM_NUT,
  PALM_TRUNK,
  type Rgb,
  type Tones,
} from '../palette.ts';
import { random } from '../../math/random.ts';
import type { Palm } from '../../planet/land/land.ts';
import type { Chart } from '../../math/sphere.ts';
import type { Light } from '../sky/light.ts';
import {
  createInstances,
  standing,
  type Instances,
  type Placed,
} from './site.ts';
import { cut, line, type Vec3Node } from '../tsl.ts';
import {
  HEIGHT,
  STOUT,
  FRONDS,
  NUT,
  PALMS_NEAR,
  PALMS_LEVELS,
  RING,
  SCAR,
  OLD,
  HEART,
  PALMS_SHADED,
} from './tuning.ts';
import type { Detail } from './tuning.ts';
import { XYZ } from '../../math/sphere.ts';

const LEAN_EASE = 0.75;
const TRUNK_THIN = 0.16;
const TRUNK_TAPER = 0.06;
const TRUNK_FLARE = 0.18;
const FLARE_FALL = 30;
const NUTS = 7;
const NUT_RING = 0.24;
const NUT_DROP = 0.35;
const NUT_DROP_SPREAD = 0.25;
const FROND_SALT = 131;
const GOLDEN_ANGLE = 2.39996;
const AZIMUTH_SPREAD = 0.4;
const FROND_RISE = 1.2;
const FROND_DIP = 0.25;
const FROND_DROOP = 1.1;
const FROND_LENGTH = 5.2;
const FROND_YOUNG = 0.7;
const FROND_GROWTH = 0.3;
const FROND_GROWN = 3;
const FROND_LEAST = 0.9;
const FROND_SPREAD = 0.2;
const FROND_ROOT = 0.15;
const RACHIS_LEAST = 0.85;
const RACHIS_SPREAD = 0.3;
const RACHIS_THICK = 0.025;
const RACHIS_TIP = 0.008;
const RACHIS_SHADE = 0.8;
const FAR_REACH = 0.55;
const FAR_SAG = 0.3;
const FAR_SAG_AGE = 0.3;
const FAR_SHADE = 0.35;
const LEAFLET_FROM = 0.1;
const LEAFLET_SPAN = 0.9;
const LEAFLET_LENGTH = 1.15;
const LEAFLET_ARC_FROM = 0.06;
const LEAFLET_ARC = 0.9;
const LEAFLET_SHORTEN = 0.35;
const LEAFLET_WIDTH = 0.11;
const LEAFLET_NARROW = 0.4;
const LEAFLET_OUT = 0.8;
const LEAFLET_FORWARD = 0.45;
const LEAFLET_DROP = 0.15;
const LEAFLET_DROP_AGE = 0.25;
const LEAFLET_SAG = 0.15;
const LEAFLET_SAG_AGE = 0.35;
const LEAFLET_TIP_SAG = 0.3;
const LEAFLET_NARROWING = 0.8;
const SHAPE_SALT = 11;

interface Fronds {
  readonly at: number[];
  readonly normal: number[];
  readonly aged: number[];
}

function tri(
  fronds: Fronds,
  a: Vector3,
  b: Vector3,
  d: Vector3,
  lift: Vector3,
  age: number,
  shade: number
): void {
  const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
  if (n.dot(lift) < 0) n.negate();
  for (const p of [a, b, d]) {
    fronds.at.push(p.x, p.y, p.z);
    fronds.normal.push(n.x, n.y, n.z);
    fronds.aged.push(age, shade);
  }
}

function shape(lean: number, seed: number, detail: Detail): BufferGeometry {
  const {
    along: ALONG,
    around: AROUND,
    rachis: RACHIS,
    leaflets: LEAFLETS,
  } = detail;
  const pos: number[] = [],
    nrm: number[] = [],
    uvs: number[] = [],
    nut: number[] = [];
  const centers: Vector3[] = [],
    tangents: Vector3[] = [];
  const c = new Vector3();
  const fine = PALMS_NEAR.along,
    step = fine / ALONG;
  for (let i = 0; i <= fine; i++) {
    const s = i / fine,
      a = lean * (1 - LEAN_EASE * s);
    if (i % step === 0) {
      centers.push(c.clone());
      tangents.push(new Vector3(Math.sin(a), Math.cos(a), 0));
    }
    c.addScaledVector(new Vector3(Math.sin(a), Math.cos(a), 0), HEIGHT / fine);
  }
  const radius = (s: number) =>
    STOUT *
    (TRUNK_THIN +
      TRUNK_TAPER * (1 - s) +
      TRUNK_FLARE * Math.exp(-s * FLARE_FALL));
  for (let i = 0; i <= ALONG; i++) {
    const s = i / ALONG,
      t = tangents[i],
      u = new Vector3(t.y, -t.x, 0),
      v = new Vector3(0, 0, 1);
    for (let j = 0; j <= AROUND; j++) {
      const f = (j / AROUND) * 2 * Math.PI,
        out = u
          .clone()
          .multiplyScalar(Math.cos(f))
          .addScaledVector(v, Math.sin(f));
      pos.push(...centers[i].clone().addScaledVector(out, radius(s)).toArray());
      nrm.push(...out.toArray());
      uvs.push((j / AROUND) * 2, s * HEIGHT);
      nut.push(0);
    }
  }
  const index: number[] = [];
  const row = AROUND + 1;
  for (let i = 0; i < ALONG; i++)
    for (let j = 0; j < AROUND; j++) {
      const a = i * row + j,
        b = a + 1,
        d = a + row,
        e = d + 1;
      index.push(a, d, b, b, d, e);
    }
  const top = centers[ALONG],
    up = tangents[ALONG];
  const nuts = random(seed);
  for (let k = 0; k < (detail.nut > 0 ? NUTS : 0); k++) {
    const f = nuts() * 2 * Math.PI;
    const ring = NUT_RING * STOUT;
    const at = top
      .clone()
      .addScaledVector(up, -NUT_DROP - nuts() * NUT_DROP_SPREAD)
      .add(new Vector3(Math.cos(f) * ring, 0, Math.sin(f) * ring));
    const base = pos.length / XYZ,
      n = detail.nut;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const th = (i / n) * Math.PI,
          ph = (j / n) * 2 * Math.PI;
        const o = new Vector3(
          Math.sin(th) * Math.cos(ph),
          Math.cos(th),
          Math.sin(th) * Math.sin(ph)
        );
        pos.push(...at.clone().addScaledVector(o, NUT).toArray());
        nrm.push(...o.toArray());
        uvs.push(0, 0);
        nut.push(1);
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const a = base + i * (n + 1) + j,
          b = a + 1,
          d = a + n + 1,
          e = d + 1;
        index.push(a, b, d, b, e, d);
      }
  }
  const fronds: Fronds = { at: [], normal: [], aged: [] };
  const world = new Vector3(0, 1, 0);
  for (let i = 0; i < FRONDS; i++) {
    const rand = random(seed * FROND_SALT + i + 1);
    const azimuth = i * GOLDEN_ANGLE + rand() * AZIMUTH_SPREAD;
    const age = Math.min(1, (i + rand() * 2) / FRONDS);
    const rise = (1 - age) * FROND_RISE - FROND_DIP,
      droop = 0.5 + FROND_DROOP * age,
      length =
        FROND_LENGTH *
        (FROND_YOUNG + FROND_GROWTH * Math.min(age * FROND_GROWN, 1)) *
        (FROND_LEAST + rand() * FROND_SPREAD);
    const out = new Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
    const spine: Vector3[] = [],
      along: Vector3[] = [];
    const p = top.clone().addScaledVector(out, FROND_ROOT);
    for (let k = 0; k <= RACHIS; k++) {
      const u = k / RACHIS,
        e = rise - droop * u * u;
      const t = out
        .clone()
        .multiplyScalar(Math.cos(e))
        .addScaledVector(world, Math.sin(e));
      spine.push(p.clone());
      along.push(t);
      p.addScaledVector(t, length / RACHIS);
    }
    const shadeOf = (u: number) =>
      (RACHIS_LEAST + rand() * RACHIS_SPREAD) * (HEART + (1 - HEART) * u);
    for (let k = 0; detail.stalk && k < RACHIS; k++) {
      const side = along[k]
        .clone()
        .cross(world)
        .normalize()
        .multiplyScalar(RACHIS_THICK * (1 - k / RACHIS) + RACHIS_TIP);
      const lift = side.clone().cross(along[k]).normalize();
      const a = spine[k].clone().add(side),
        b = spine[k].clone().sub(side);
      const d = spine[k + 1].clone().add(side),
        e = spine[k + 1].clone().sub(side);
      tri(fronds, a, b, d, lift, age, RACHIS_SHADE * shadeOf(k / RACHIS));
      tri(fronds, b, e, d, lift, age, RACHIS_SHADE * shadeOf(k / RACHIS));
    }
    if (LEAFLETS === 0) {
      const m = spine[RACHIS >> 1],
        t = along[RACHIS >> 1];
      const side = t.clone().cross(world).normalize(),
        lift = side.clone().cross(t).normalize();
      const reach = FAR_REACH,
        sag = FAR_SAG + FAR_SAG_AGE * age;
      const l = m
          .clone()
          .addScaledVector(side, reach)
          .addScaledVector(lift, -sag),
        r = m.clone().addScaledVector(side, -reach).addScaledVector(lift, -sag);
      const s = shadeOf(FAR_SHADE);
      tri(fronds, spine[0], r, spine[RACHIS], lift, age, s);
      tri(fronds, spine[0], spine[RACHIS], l, lift, age, s);
    }
    for (let l = 0; l < LEAFLETS; l++) {
      const u = LEAFLET_FROM + (LEAFLET_SPAN * (l + 0.5)) / LEAFLETS,
        k = Math.min(Math.floor(u * RACHIS), RACHIS - 1),
        f = u * RACHIS - k;
      const at = spine[k].clone().lerp(spine[k + 1], f),
        t = along[k];
      const side = t.clone().cross(world).normalize(),
        lift = side.clone().cross(t).normalize();
      const len =
          LEAFLET_LENGTH *
          Math.sin(Math.PI * (LEAFLET_ARC_FROM + LEAFLET_ARC * u)) *
          (1 - LEAFLET_SHORTEN * u),
        w =
          LEAFLET_WIDTH *
          (PALMS_NEAR.leaflets / LEAFLETS) *
          (1 - LEAFLET_NARROW * u);
      for (const sign of [-1, 1]) {
        const dir = side
          .clone()
          .multiplyScalar(sign * LEAFLET_OUT)
          .addScaledVector(t, LEAFLET_FORWARD)
          .addScaledVector(lift, -LEAFLET_DROP - LEAFLET_DROP_AGE * age)
          .normalize();
        const across = t.clone().multiplyScalar(w / 2);
        const sag = (LEAFLET_SAG + LEAFLET_SAG_AGE * age) * len;
        const mid = at
          .clone()
          .addScaledVector(dir, len * 0.5)
          .addScaledVector(lift, -sag * LEAFLET_TIP_SAG);
        const tip = at
          .clone()
          .addScaledVector(dir, len)
          .addScaledVector(lift, -sag);
        const s = shadeOf(u),
          narrow = across.clone().multiplyScalar(LEAFLET_NARROWING);
        const foot = at.clone().sub(across),
          midL = mid.clone().sub(narrow),
          midR = mid.clone().add(narrow);
        tri(fronds, foot, at.clone().add(across), midR, lift, age, s);
        tri(fronds, foot, midR, midL, lift, age, s);
        tri(fronds, midL, midR, tip, lift, age, s);
      }
    }
  }
  const trunks = pos.length / XYZ,
    leaves = fronds.at.length / XYZ;
  const none = (n: number): number[] => new Array<number>(n).fill(0);
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    new Float32BufferAttribute(pos.concat(fronds.at), XYZ)
  );
  g.setAttribute(
    'normal',
    new Float32BufferAttribute(nrm.concat(fronds.normal), XYZ)
  );
  g.setAttribute(
    'uv',
    new Float32BufferAttribute(uvs.concat(none(2 * leaves)), 2)
  );
  g.setAttribute(
    'nut',
    new Float32BufferAttribute(nut.concat(none(leaves)), 1)
  );
  g.setAttribute(
    'leaf',
    new Float32BufferAttribute(none(2 * trunks).concat(fronds.aged), 2)
  );
  g.setAttribute(
    'crown',
    new Float32BufferAttribute(none(trunks).concat(none(leaves).fill(1)), 1)
  );
  g.setIndex(
    index.concat(Array.from({ length: leaves }, (_, i) => trunks + i))
  );
  return g;
}

export function createPalms(
  palms: Palm[][],
  charts: Chart[],
  light: Light
): Instances[][] {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.colorNode = Fn(() => {
    const p = positionWorld,
      crown = attribute('crown', 'float');
    const n = normalize(normalWorld).mul(faceDirection);

    const nut = attribute('nut', 'float');
    const scar = float(1)
      .sub(line(uv().y, 1 / RING).mul(SCAR))
      .mul(float(1).sub(nut))
      .add(nut);
    const bark = (of: (t: Tones) => Rgb): Vec3Node =>
      mix(vec3(...of(PALM_TRUNK)).mul(scar), vec3(...of(PALM_NUT)), nut);

    const leaf = attribute('leaf', 'vec2');
    const old = cut(leaf.x, OLD);
    const green = (of: (t: Tones) => Rgb): Vec3Node =>
      mix(vec3(...of(PALM_LEAF)), vec3(...of(PALM_LEAF_OLD)), old);
    const leafShadow = green((t) => t.shadow);
    const leafLit = mix(
      leafShadow,
      green((t) => t.lit),
      cut(leaf.y, PALMS_SHADED)
    );

    const isCrown = crown.greaterThan(0.5);
    return light.leaf(
      p,
      n,
      select(
        isCrown,
        leafLit,
        bark((t) => t.lit)
      ),
      select(
        isCrown,
        leafShadow,
        bark((t) => t.shadow)
      ),
      crown
    );
  })();

  const m = new Matrix4(),
    q = new Quaternion(),
    s = new Vector3(),
    zero = new Vector3(),
    up = new Vector3(0, 1, 0);
  const matrices = palms.map((on, i) =>
    on.map((p) => {
      q.setFromAxisAngle(up, -p.heading);
      return standing(
        charts[i],
        p.x,
        p.y,
        p.z,
        m.compose(zero, q, s.setScalar(p.height / HEIGHT)),
        new Matrix4()
      );
    })
  );
  const placed = (leans: readonly number[]) => {
    const nearest = (p: Palm) =>
      leans.reduce(
        (best, l, j) =>
          Math.abs(l - p.lean) < Math.abs(leans[best] - p.lean) ? j : best,
        0
      );
    return leans.map((_, k) =>
      palms.map((on, i) =>
        on.flatMap((p, j): Placed[] =>
          nearest(p) === k ? [{ matrix: matrices[i][j] }] : []
        )
      )
    );
  };
  return PALMS_LEVELS.map(({ name, detail, leans }) => {
    const by = placed(leans);
    return leans.map((lean, k) =>
      createInstances(
        `${name} ${k}`,
        shape(lean, k + SHAPE_SALT, detail),
        material,
        by[k]
      )
    );
  });
}
