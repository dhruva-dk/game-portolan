import {
  Vector4,
  type StorageBufferAttribute,
  type StorageBufferNode,
  type StorageInstancedBufferAttribute,
  type UniformArrayNode,
  type UniformNode,
} from 'three/webgpu';
import {
  Fn,
  If,
  Return,
  abs,
  cos,
  cross,
  dot,
  float,
  instanceIndex,
  int,
  length,
  max,
  normalize,
  select,
  sin,
  uniform,
  uniformArray,
  vec3,
  vec4,
  instancedArray,
} from 'three/tsl';
import type { Compute } from '../gpu.ts';
import type { Vec3 } from '../../math/sphere.ts';
import { PLACES } from './places.ts';
import { cutCanvas } from './canvas.ts';
import type { ShipMesh } from './build.ts';
import { CLOTH } from './kit.ts';
import {
  maxInt,
  minInt,
  type FloatNode,
  type IntNode,
  type Vec3Node,
  VANISHING,
} from '../tsl.ts';
import {
  SUBSTEPS,
  LONGEST,
  PRESS_SAIL,
  PRESS_FLAG,
  DRAG_SAIL,
  DRAG_FLAG,
  EDDY,
  LUFF_SAIL,
  LUFF_FLAG,
  EDDY_WAVES,
  BUCKLE,
  OMEGA,
  DAMPING,
  FASTEST,
  CLEAR,
} from './tuning.ts';
import { WORKGROUP } from '../gpu.ts';

const FIRST_BREATH = 0.83;
const FIRST_BREATH_DEPTH = 0.12;
const SECOND_BREATH = 2.1;
const SECOND_BREATH_PHASE = 2.3;
const SECOND_BREATH_DEPTH = 0.07;
const SUBSTEPS_PER_SECOND = 240;
const SPIN_AT = 3;
const SPINNING_AT = 4;
const STILLEST = 1e-3;
const RIPPLE_SLANT = 0.9;
const RIPPLE_PACE = 0.7;
const LUFF_SLANT = 1.4;
const LUFF_PACE = 0.8;
export const LUFF_PHASE = 1.7;
const TETHER_GIVE = 1.01;
const NEAR_MAST = 1e-5;

const STENCIL: readonly (readonly [number, number, number, boolean])[] = [
  [1, 0, 1e-8, true],
  [-1, 0, 1e-8, true],
  [0, 1, 1e-8, true],
  [0, -1, 1e-8, true],
  [1, 1, 2e-6, true],
  [-1, -1, 2e-6, true],
  [1, -1, 2e-6, true],
  [-1, 1, 2e-6, true],
  [2, 0, 1e-4, false],
  [-2, 0, 1e-4, false],
  [0, 2, 1e-4, false],
  [0, -2, 1e-4, false],
];
const PARAMS = 5;

export const breath = (clock: FloatNode, phase: FloatNode): FloatNode =>
  float(1)
    .add(sin(clock.mul(FIRST_BREATH).add(phase)).mul(FIRST_BREATH_DEPTH))
    .add(
      sin(clock.mul(SECOND_BREATH).add(phase.mul(SECOND_BREATH_PHASE))).mul(
        SECOND_BREATH_DEPTH
      )
    );

export const braced = (v: Vec3Node, angle: FloatNode): Vec3Node => {
  const c = cos(angle),
    s = sin(angle);
  return vec3(
    v.x.mul(c).add(v.z.mul(s)),
    v.y,
    v.x.negate().mul(s).add(v.z.mul(c))
  );
};
export const bracedAbout = (
  p: Vec3Node,
  angle: FloatNode,
  pivot: FloatNode | number
): Vec3Node => braced(p.sub(vec3(0, 0, pivot)), angle).add(vec3(0, 0, pivot));

export interface Felt {
  brace: number;
  phase: number;
  wind: Vec3;
  weight: Vec3;
  spin: Vec3;
  spinning: Vec3;
}

type Shared = StorageBufferAttribute | StorageInstancedBufferAttribute;

export interface Cloth {
  count: number;
  positions: Shared;
  normals: Shared;
  grids: UniformArrayNode<'vec4'>;
  clock: UniformNode<'float', number>;
  readonly values: Vector4[];
  readonly h: UniformNode<'float', number>;
  readonly due: Compute[];
  readonly idle: Compute[];
  live: boolean;
}

export function createCloth(ship: ShipMesh): Cloth {
  const canvas = cutCanvas(ship),
    n = canvas.count,
    total = PLACES * n;
  const X = instancedArray(total, 'vec4'),
    Vel = instancedArray(total, 'vec4'),
    P = instancedArray(total, 'vec4');
  const Nrm = instancedArray(total, 'vec4');
  const [tRest, tGrid, tCell, tMast] = [
    canvas.rest,
    canvas.grid,
    canvas.cell,
    canvas.mast,
  ].map((a) => instancedArray(a, 'vec4').toReadOnly());
  const values = Array.from({ length: PLACES * PARAMS }, () => new Vector4());
  const params = uniformArray<'vec4'>(values, 'vec4');
  const h = uniform(1 / SUBSTEPS_PER_SECOND);
  const clock = uniform(0);
  const grids = uniformArray<'vec4'>(
    canvas.grids.map((g) => new Vector4(g.first, g.columns, g.rows, g.kind)),
    'vec4'
  );

  const where = () => {
    const id = int(instanceIndex);
    const slot = id.div(n);
    const t = id.sub(slot.mul(n));
    return {
      id,
      slot,
      t,
      base: slot.mul(n),
      p0: params.element(slot.mul(PARAMS)),
    };
  };
  const at = (
    B: StorageBufferNode<'vec4'>,
    base: IntNode,
    g0: IntNode,
    row: IntNode,
    i: IntNode,
    j: IntNode
  ): Vec3Node => B.element(base.add(g0).add(i).add(j.mul(row))).xyz;

  const predict = Fn(() => {
    const { id, slot, t, base, p0 } = where();
    If(p0.x.lessThan(0.5), () => {
      Return();
    });
    const rest = tRest.element(t);
    If(p0.y.greaterThan(0.5), () => {
      X.element(id).assign(vec4(rest.xyz, 1));
      Vel.element(id).assign(vec4(0));
      P.element(id).assign(vec4(rest.xyz, 1));
      Return();
    });
    If(rest.w.lessThan(0.5), () => {
      P.element(id).assign(vec4(rest.xyz, 1));
      Return();
    });
    const g = tGrid.element(t),
      c = tCell.element(t),
      m = tMast.element(t);
    const g0 = int(g.x),
      nu = int(g.y),
      nv = int(g.z),
      row = nu.add(1),
      kind = g.w;
    const i = int(c.x),
      j = int(c.y);
    const x = X.element(id).xyz,
      v = Vel.element(id).xyz;
    const tu = at(X, base, g0, row, minInt(i.add(1), nu), j).sub(
      at(X, base, g0, row, maxInt(i.sub(1), 0), j)
    );
    const tv = at(X, base, g0, row, i, minInt(j.add(1), nv)).sub(
      at(X, base, g0, row, i, maxInt(j.sub(1), 0))
    );
    const nn = cross(tu, tv);
    const normal = nn.div(max(length(nn), VANISHING));
    const p1 = params.element(slot.mul(PARAMS).add(1)),
      p2 = params.element(slot.mul(PARAMS).add(2));
    const spin = params.element(slot.mul(PARAMS).add(SPIN_AT)).xyz,
      spinning = params.element(slot.mul(PARAMS).add(SPINNING_AT)).xyz;
    const square = kind.lessThan(CLOTH.lateen - 0.5);
    const angle = select(square, p0.z, float(0));
    const r = bracedAbout(x, angle, m.z);
    const swing = cross(spinning, r).add(cross(spin, cross(spin, r)));
    const weight = braced(p2.xyz.sub(swing), angle.negate());
    const wind = braced(
      p1.xyz.mul(breath(clock, p0.w)).sub(cross(spin, r)),
      angle.negate()
    );
    const flag = kind.greaterThan(CLOTH.pennant - 0.5),
      speed = length(wind),
      down = wind.div(max(speed, STILLEST));
    const along = length(wind.sub(normal.mul(dot(wind, normal))));
    const eddy = speed
      .mul(EDDY)
      .add(along.mul(select(flag, float(LUFF_FLAG), float(LUFF_SAIL))));
    const [k1, k2] = EDDY_WAVES.map((l) => (2 * Math.PI) / l),
      s = dot(x, down),
      ph = p0.w;
    const swirl = normal.mul(
      eddy.mul(
        sin(
          s
            .mul(k1)
            .add(x.y.mul(RIPPLE_SLANT))
            .sub(clock.mul(speed).mul(k1 * RIPPLE_PACE))
            .add(ph)
        ).add(
          sin(
            s
              .mul(k2)
              .sub(x.y.mul(LUFF_SLANT))
              .sub(clock.mul(speed).mul(k2 * LUFF_PACE))
              .add(ph.mul(LUFF_PHASE))
          ).mul(0.5)
        )
      )
    );
    const air = wind.add(swirl).sub(v);
    const through = dot(air, normal);
    const push = normal
      .mul(
        through
          .mul(abs(through))
          .mul(select(flag, float(PRESS_FLAG), float(PRESS_SAIL)))
      )
      .add(
        air
          .mul(length(air))
          .mul(select(flag, float(DRAG_FLAG), float(DRAG_SAIL)))
      );
    const v1 = v.add(push.add(weight).mul(h)).mul(float(1).sub(h.mul(DAMPING)));
    const fast = length(v1);
    const v2 = select(
      fast.greaterThan(FASTEST),
      v1.mul(float(FASTEST).div(fast)),
      v1
    );
    P.element(id).assign(vec4(x.add(v2.mul(h)), 1));
  })().compute(total, [WORKGROUP]);

  const solve = Fn(() => {
    const { id, t, base, p0 } = where();
    If(p0.x.lessThan(0.5).or(p0.y.greaterThan(0.5)), () => {
      Return();
    });
    const rest = tRest.element(t);
    const p = P.element(id).xyz.toVar();
    const before = X.element(id).xyz;
    If(rest.w.lessThan(0.5), () => {
      Vel.element(id).assign(vec4(p.sub(before).div(h), 0));
      X.element(id).assign(vec4(p, 1));
      Return();
    });
    const g = tGrid.element(t),
      c = tCell.element(t),
      m = tMast.element(t);
    const g0 = int(g.x),
      nu = int(g.y),
      nv = int(g.z),
      row = nu.add(1);
    const i = int(c.x),
      j = int(c.y);
    const sum = vec3(0).toVar(),
      count = float(0).toVar();
    const h2 = h.mul(h);
    for (const [di, dj, alpha, counts] of STENCIL) {
      const ii = i.add(di),
        jj = j.add(dj);
      If(
        ii
          .greaterThanEqual(0)
          .and(ii.lessThanEqual(nu))
          .and(jj.greaterThanEqual(0))
          .and(jj.lessThanEqual(nv)),
        () => {
          const tq = g0.add(ii).add(jj.mul(row));
          const q = P.element(base.add(tq)).xyz;
          const restLength = length(tRest.element(tq).xyz.sub(rest.xyz));
          const dv = p.sub(q);
          const len = max(length(dv), VANISHING);
          const C = len.sub(restLength);
          const compliance = select(
            C.lessThan(0),
            float(alpha * (counts ? BUCKLE : 1)),
            float(alpha)
          ).div(h2);
          const dl = C.negate().div(
            float(1).add(tRest.element(tq).w).add(compliance)
          );
          sum.addAssign(dv.div(len).mul(dl));
          if (counts) count.addAssign(1);
        }
      );
    }
    const x = p.add(sum.mul(float(OMEGA).div(max(count, 1)))).toVar();
    const pin = int(c.z);
    If(pin.greaterThanEqual(0), () => {
      const anchor = P.element(base.add(pin)).xyz;
      const off = x.sub(anchor),
        far = length(off),
        most = c.w.mul(TETHER_GIVE);
      If(far.greaterThan(most), () => {
        x.assign(anchor.add(off.mul(most.div(far))));
      });
    });
    If(m.y.greaterThan(0), () => {
      const square = g.w.lessThan(CLOTH.lateen - 0.5);
      const mast = bracedAbout(
        vec3(0, 0, m.x),
        select(square, p0.z.negate(), float(0)),
        m.z
      );
      const dx = x.x.sub(mast.x),
        dz = x.z.sub(mast.z),
        d = max(dx.mul(dx).add(dz.mul(dz)).sqrt(), NEAR_MAST),
        keep = m.y.add(CLEAR);
      If(d.lessThan(keep), () => {
        x.assign(
          vec3(
            mast.x.add(dx.mul(keep.div(d))),
            x.y,
            mast.z.add(dz.mul(keep.div(d)))
          )
        );
      });
    });
    Vel.element(id).assign(vec4(x.sub(before).div(h), 0));
    X.element(id).assign(vec4(x, 1));
  })().compute(total, [WORKGROUP]);

  const normals = Fn(() => {
    const { id, t, base, p0 } = where();
    If(p0.x.lessThan(0.5), () => {
      Return();
    });
    const g = tGrid.element(t),
      c = tCell.element(t),
      m = tMast.element(t);
    const g0 = int(g.x),
      nu = int(g.y),
      nv = int(g.z),
      row = nu.add(1),
      kind = g.w;
    const i = int(c.x),
      j = int(c.y);
    const ju = select(
      kind
        .greaterThan(CLOTH.lateen - 0.5)
        .and(kind.lessThan(CLOTH.lateen + 0.5))
        .and(j.equal(nv)),
      nv.sub(1),
      j
    );
    const iv = select(
      kind.greaterThan(CLOTH.pennant - 0.5).and(i.equal(nu)),
      nu.sub(1),
      i
    );
    const du = at(X, base, g0, row, minInt(i.add(1), nu), ju).sub(
      at(X, base, g0, row, maxInt(i.sub(1), 0), ju)
    );
    const dv = at(X, base, g0, row, iv, minInt(j.add(1), nv)).sub(
      at(X, base, g0, row, iv, maxInt(j.sub(1), 0))
    );
    Nrm.element(id).assign(vec4(normalize(cross(dv, du)).mul(m.w), 0));
  })().compute(total, [WORKGROUP]);

  const steps = [
    ...Array.from({ length: SUBSTEPS }, () => [predict, solve]).flat(),
    normals,
  ];
  return {
    count: n,
    positions: X.value,
    normals: Nrm.value,
    grids,
    clock,
    values,
    h,
    due: [steps],
    idle: [],
    live: false,
  };
}

const put = (values: Vector4[], k: number, v: Vec3) =>
  values[k].set(v[0], v[1], v[2], 0);

export function clothSet(
  c: Cloth,
  k: number,
  felt: Felt | null,
  fresh = false
): void {
  const { values } = c,
    o = k * PARAMS;
  if (!felt) {
    values[o].set(0, 0, 0, 0);
    return;
  }
  values[o].set(1, fresh ? 1 : 0, felt.brace, felt.phase);
  put(values, o + 1, felt.wind);
  put(values, o + 2, felt.weight);
  put(values, o + SPIN_AT, felt.spin);
  put(values, o + SPINNING_AT, felt.spinning);
  c.live = true;
}

export function clothDue(c: Cloth, dt: number): Compute[] {
  c.clock.value += dt;
  if (!c.live || dt <= 0) return c.idle;
  c.h.value = Math.min(dt, LONGEST) / SUBSTEPS;
  c.live = false;
  return c.due;
}
