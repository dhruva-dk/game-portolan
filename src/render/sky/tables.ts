import { NearestFilter, type UniformNode } from 'three/webgpu';
import {
  Fn,
  If,
  abs,
  acos,
  clamp,
  cos,
  dot,
  exp,
  float,
  instanceIndex,
  length,
  max,
  normalize,
  pow,
  select,
  sin,
  sqrt,
  texture,
  textureStore,
  uniform,
  uvec2,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { storageTable, type Compute, WORKGROUP } from '../gpu.ts';
import {
  loop,
  toFloat,
  type FloatNode,
  type Vec2Node,
  type Vec3Node,
  PHASE_POWER,
} from '../tsl.ts';
import * as A from './atmosphere.ts';
import { T_W, T_H, M_N, V_W, V_H, HAZE_STEP } from './tuning.ts';
import { SOLID_ANGLE } from '../../math/sphere.ts';
import { GOLDEN_ANGLE } from '../../math/scalar.ts';

const RAYLEIGH_PHASE = 3 / (16 * Math.PI);
const MIE_PHASE = 3 / (8 * Math.PI);
const AMBIENT_BANDS = 3;
const SCATTER_DIRS = 64;
const SCATTER_STEPS = 20;
const VIEW_STEPS = 30;
const FIRST_SHARE = 0.3;
const VANISHING = 1e-4;
const AZIMUTHS = 16;
const ELEVATIONS = 8;
export const HORIZON_LIFT = 0.02;
const SAME_SUN = 1e-4;

const H = Math.sqrt(A.TOP * A.TOP - A.BOTTOM * A.BOTTOM);
export const RAYLEIGH = vec3(...A.RAYLEIGH_SCATTERING);
const OZONE = vec3(...A.OZONE_ABSORPTION);

const raySphere = Fn(([o, d, r]: [Vec3Node, Vec3Node, FloatNode]) => {
  const b = dot(o, d),
    c = dot(o, o).sub(r.mul(r));
  const disc = b.mul(b).sub(c);
  const out = vec2(-1, -1).toVar();
  If(disc.greaterThanEqual(0), () => {
    const s = sqrt(disc);
    out.assign(vec2(b.negate().sub(s), b.negate().add(s)));
  });
  return out;
});

const extinctionOf = (dens: Vec3Node): Vec3Node =>
  RAYLEIGH.mul(dens.x)
    .add(float(A.MIE_EXTINCTION).mul(dens.y))
    .add(OZONE.mul(dens.z));

const rayleighPhase = (c: FloatNode): FloatNode =>
  float(RAYLEIGH_PHASE).mul(c.mul(c).add(1));

const miePhase = (c: FloatNode): FloatNode => {
  const g = A.MIE_G,
    g2 = g * g;
  const k = (MIE_PHASE * (1 - g2)) / (2 + g2);
  return float(k)
    .mul(c.mul(c).add(1))
    .div(pow(float(1 + g2).sub(c.mul(2 * g)), PHASE_POWER));
};

const transmittanceUV = (r: FloatNode, mu: FloatNode): Vec2Node => {
  const rho = sqrt(max(r.mul(r).sub(A.BOTTOM * A.BOTTOM), 0));
  const d = max(
    r
      .negate()
      .mul(mu)
      .add(
        sqrt(
          max(
            r
              .mul(r)
              .mul(mu.mul(mu).sub(1))
              .add(A.TOP * A.TOP),
            0
          )
        )
      ),
    0
  );
  const dMin = float(A.TOP).sub(r),
    dMax = rho.add(H);
  return vec2(d.sub(dMin).div(dMax.sub(dMin)), rho.div(H));
};

const VIEW_R = A.BOTTOM + A.VIEW_HEIGHT;
const COS_BETA = Math.sqrt(VIEW_R * VIEW_R - A.BOTTOM * A.BOTTOM) / VIEW_R;
const BETA = Math.acos(COS_BETA);
const ZENITH_HORIZON = Math.PI - BETA;

export const VIEW_RADIUS = VIEW_R;

export interface Tables {
  haze: UniformNode<'float', number>;
  sunTransmittance(radius: FloatNode | number, mu: FloatNode): Vec3Node;
  skyRadiance(dir: Vec3Node, sunDir: Vec3Node): Vec3Node;
  skyAmbientUp: Vec3Node;
  skyHorizon: Vec3Node;
  skyZenith: Vec3Node;
  bake: Bake<Compute>;
}

export function createTables(): Tables {
  const transmittanceTable = storageTable(T_W, T_H);
  const multipleTable = storageTable(M_N, M_N);
  const skyViewTable = storageTable(V_W, V_H);
  const ambientTable = storageTable(AMBIENT_BANDS, 1, {
    filter: NearestFilter,
  });

  const haze = uniform(1);
  const sunCosZenith = uniform(1);

  const densities = (h: FloatNode): Vec3Node =>
    vec3(
      exp(h.negate().div(A.RAYLEIGH_SCALE_HEIGHT)),
      exp(h.negate().div(A.MIE_SCALE_HEIGHT)).mul(haze),
      max(float(1).sub(abs(h.sub(A.OZONE_CENTER)).div(A.OZONE_HALF_WIDTH)), 0)
    );

  const sunTransmittance = (
    radius: FloatNode | number,
    mu: FloatNode
  ): Vec3Node => {
    const r = toFloat(radius);
    const horizon = sqrt(
      max(float(1).sub(float(A.BOTTOM * A.BOTTOM).div(r.mul(r))), 0)
    ).negate();
    const t = texture(transmittanceTable)
      .sample(transmittanceUV(r, mu))
      .level(float(0)).rgb;
    return select(mu.lessThan(horizon), vec3(0), t);
  };

  const multipleScattering = (r: FloatNode, muS: FloatNode): Vec3Node =>
    texture(multipleTable)
      .sample(
        vec2(muS.mul(0.5).add(0.5), r.sub(A.BOTTOM).div(A.TOP - A.BOTTOM))
      )
      .level(float(0)).rgb;

  const transmittanceKernel = Fn(() => {
    const x = instanceIndex.mod(T_W),
      y = instanceIndex.div(T_W);
    const u = float(x).add(0.5).div(T_W),
      v = float(y).add(0.5).div(T_H);
    const rho = v.mul(H),
      r = sqrt(rho.mul(rho).add(A.BOTTOM * A.BOTTOM));
    const dMin = float(A.TOP).sub(r),
      dMax = rho.add(H),
      d = dMin.add(u.mul(dMax.sub(dMin)));
    const mu = clamp(
      float(H * H)
        .sub(rho.mul(rho))
        .sub(d.mul(d))
        .div(r.mul(d).mul(2)),
      -1,
      1
    );
    const o = vec3(0, r, 0),
      dir = vec3(sqrt(max(float(1).sub(mu.mul(mu)), 0)), mu, 0);
    const STEPS = A.TRANSMITTANCE_STEPS;
    const dt = d.div(STEPS);
    const depth = vec3(0).toVar();
    loop('step', STEPS, (i) => {
      const p = o.add(dir.mul(float(i).add(0.5).mul(dt)));
      depth.addAssign(extinctionOf(densities(length(p).sub(A.BOTTOM))).mul(dt));
    });
    textureStore(transmittanceTable, uvec2(x, y), vec4(exp(depth.negate()), 1));
  })().compute(T_W * T_H, [WORKGROUP]);

  const multipleKernel = Fn(() => {
    const x = instanceIndex.mod(M_N),
      y = instanceIndex.div(M_N);
    const muS = float(x).add(0.5).div(M_N).mul(2).sub(1);
    const r = float(A.BOTTOM).add(
      float(y)
        .add(0.5)
        .div(M_N)
        .mul(A.TOP - A.BOTTOM)
    );
    const o = vec3(0, r, 0),
      sun = vec3(sqrt(max(float(1).sub(muS.mul(muS)), 0)), muS, 0);
    const l2 = vec3(0).toVar(),
      fms = vec3(0).toVar();
    const DIRS = SCATTER_DIRS,
      STEPS = SCATTER_STEPS;
    loop('dir', DIRS, (dir) => {
      const k = float(dir).add(0.5);
      const z = float(1).sub(k.mul(2 / DIRS)),
        a = k.mul(GOLDEN_ANGLE);
      const s = sqrt(max(float(1).sub(z.mul(z)), 0));
      const d = vec3(s.mul(cos(a)), z, s.mul(sin(a))).toVar();
      const ground = raySphere(o, d, float(A.BOTTOM)).x.toVar();
      const hitsGround = ground.greaterThan(0);
      const tMax = select(hitsGround, ground, raySphere(o, d, float(A.TOP)).y);
      const dt = tMax.div(STEPS).toVar();
      const T = vec3(1).toVar();
      loop('step', STEPS, (step) => {
        const p = o.add(d.mul(float(step).add(0.5).mul(dt)));
        const rp = length(p);
        const dens = densities(rp.sub(A.BOTTOM));
        const scattering = RAYLEIGH.mul(dens.x).add(
          float(A.MIE_SCATTERING).mul(dens.y)
        );
        const ext = extinctionOf(dens);
        const stepT = exp(ext.negate().mul(dt));
        const sunT = sunTransmittance(rp, dot(p.div(rp), sun));
        const S = scattering.mul(sunT).mul(1 / SOLID_ANGLE);
        l2.addAssign(T.mul(S.sub(S.mul(stepT)).div(ext)));
        fms.addAssign(T.mul(scattering.sub(scattering.mul(stepT)).div(ext)));
        T.mulAssign(stepT);
      });
      If(hitsGround, () => {
        const p = o.add(d.mul(ground));
        const n = normalize(p);
        l2.addAssign(
          T.mul(sunTransmittance(float(A.BOTTOM), dot(n, sun)))
            .mul(max(dot(n, sun), 0))
            .mul(A.GROUND_ALBEDO / Math.PI)
        );
      });
    });
    l2.divAssign(DIRS);
    fms.divAssign(DIRS);
    textureStore(
      multipleTable,
      uvec2(x, y),
      vec4(l2.div(float(1).sub(fms)), 1)
    );
  })().compute(M_N * M_N, [WORKGROUP]);

  const skyViewKernel = Fn(() => {
    const x = instanceIndex.mod(V_W),
      y = instanceIndex.div(V_W);
    const u = float(x).add(0.5).div(V_W),
      v = float(y).add(0.5).div(V_H);
    const zenithAngle = float(0).toVar();
    If(v.lessThan(0.5), () => {
      const c = float(1).sub(v.mul(2));
      zenithAngle.assign(float(ZENITH_HORIZON).mul(float(1).sub(c.mul(c))));
    }).Else(() => {
      const c = v.mul(2).sub(1);
      zenithAngle.assign(float(ZENITH_HORIZON).add(float(BETA).mul(c.mul(c))));
    });
    const cosLight = u.mul(u).mul(2).sub(1).negate();
    const sz = sin(zenithAngle);
    const d = vec3(
      sz.mul(cosLight),
      cos(zenithAngle),
      sz.mul(sqrt(max(float(1).sub(cosLight.mul(cosLight)), 0)))
    );
    const muS = sunCosZenith;
    const sun = vec3(sqrt(max(float(1).sub(muS.mul(muS)), 0)), muS, 0);
    const o = vec3(0, VIEW_R, 0);
    const ground = raySphere(o, d, float(A.BOTTOM)).x;
    const tMax = select(
      ground.greaterThan(0),
      ground,
      raySphere(o, d, float(A.TOP)).y
    );
    const c = dot(d, sun);
    const pR = rayleighPhase(c),
      pM = miePhase(c);
    const L = vec3(0).toVar(),
      T = vec3(1).toVar();
    const STEPS = VIEW_STEPS;
    loop('step', STEPS, (i) => {
      const t0 = float(i).div(STEPS),
        t1 = float(i).add(1).div(STEPS);
      const dt = t1.mul(t1).sub(t0.mul(t0)).mul(tMax);
      const t = t0.add(t1.sub(t0).mul(FIRST_SHARE));
      const p = o.add(d.mul(t.mul(t).mul(tMax)));
      const rp = length(p);
      const dens = densities(rp.sub(A.BOTTOM));
      const sR = RAYLEIGH.mul(dens.x),
        sM = float(A.MIE_SCATTERING).mul(dens.y);
      const ext = extinctionOf(dens);
      const stepT = exp(ext.negate().mul(dt));
      const muP = dot(p.div(rp), sun);
      const S = sR
        .mul(pR)
        .add(sM.mul(pM))
        .mul(sunTransmittance(rp, muP))
        .add(sR.add(sM).mul(multipleScattering(rp, muP)));
      L.addAssign(T.mul(S.sub(S.mul(stepT)).div(ext)));
      T.mulAssign(stepT);
    });
    textureStore(skyViewTable, uvec2(x, y), vec4(L, 1));
  })().compute(V_W * V_H, [WORKGROUP]);

  const skyRadiance = (dir: Vec3Node, sunDir: Vec3Node): Vec3Node => {
    const cosZenith = clamp(dir.y, -1, 1);
    const zenithAngle = acos(cosZenith);
    const v = float(0).toVar();
    If(zenithAngle.lessThan(ZENITH_HORIZON), () => {
      const c = sqrt(float(1).sub(zenithAngle.div(ZENITH_HORIZON)));
      v.assign(float(1).sub(c).mul(0.5));
    }).Else(() => {
      v.assign(
        sqrt(clamp(zenithAngle.sub(ZENITH_HORIZON).div(BETA), 0, 1))
          .mul(0.5)
          .add(0.5)
      );
    });
    const flat = (w: Vec3Node) => w.xz.div(max(length(w.xz), VANISHING));
    const cosLight = dot(flat(dir), flat(sunDir));
    const u = sqrt(cosLight.mul(-0.5).add(0.5));
    const uv = vec2(
      clamp(u, 0.5 / V_W, 1 - 0.5 / V_W),
      clamp(v, 0.5 / V_H, 1 - 0.5 / V_H)
    );
    return texture(skyViewTable).sample(uv).level(float(0)).rgb;
  };

  const ambientKernel = Fn(() => {
    const AZ = AZIMUTHS,
      EL = ELEVATIONS;
    const sun = vec3(
      sqrt(max(float(1).sub(sunCosZenith.mul(sunCosZenith)), 0)),
      sunCosZenith,
      0
    );
    const up = vec3(0).toVar(),
      horizon = vec3(0).toVar();
    loop('el', EL, (e) => {
      const cosT = float(e).add(0.5).div(EL),
        sinT = sqrt(float(1).sub(cosT.mul(cosT)));
      loop('az', AZ, (a) => {
        const phi = float(a)
          .add(0.5)
          .mul((2 * Math.PI) / AZ);
        const L = skyRadiance(
          vec3(sinT.mul(cos(phi)), cosT, sinT.mul(sin(phi))),
          sun
        );
        up.addAssign(L.mul(cosT).mul(2 / (EL * AZ)));
      });
    });
    loop('hz', AZ, (a) => {
      const phi = float(a)
        .add(0.5)
        .mul((2 * Math.PI) / AZ);
      horizon.addAssign(
        skyRadiance(vec3(cos(phi), HORIZON_LIFT, sin(phi)), sun).div(AZ)
      );
    });
    textureStore(ambientTable, uvec2(0, 0), vec4(up, 1));
    textureStore(ambientTable, uvec2(1, 0), vec4(horizon, 1));
    textureStore(
      ambientTable,
      uvec2(2, 0),
      vec4(skyRadiance(vec3(0, 1, 0), sun), 1)
    );
  })().compute(1, [1]);

  const ambientAt = (i: number): Vec3Node =>
    texture(ambientTable)
      .sample(vec2((i + 0.5) / AMBIENT_BANDS, 0.5))
      .level(float(0)).rgb;

  return {
    haze,
    sunTransmittance,
    skyRadiance,
    skyAmbientUp: ambientAt(0),
    skyHorizon: ambientAt(1),
    skyZenith: ambientAt(2),
    bake: bakeOf(
      [transmittanceKernel, multipleKernel],
      [skyViewKernel, ambientKernel],
      haze,
      sunCosZenith
    ),
  };
}

export interface Bake<K> {
  readonly air: readonly K[];
  readonly view: readonly K[];
  readonly haze: { value: number };
  readonly sun: { value: number };
  readonly due: K[];
  lastCos: number;
  lastHaze: number;
  next: number;
}

export const bakeOf = <K>(
  air: readonly K[],
  view: readonly K[],
  haze: { value: number },
  sun: { value: number }
): Bake<K> => ({
  air,
  view,
  haze,
  sun,
  due: [],
  lastCos: NaN,
  lastHaze: NaN,
  next: air.length,
});

export function bakeDue<K>(
  b: Bake<K>,
  sunY: number,
  hazeAmount: number
): readonly K[] {
  const { air, due } = b;
  const first = Number.isNaN(b.lastHaze);
  if (
    b.next === air.length &&
    !(Math.abs(hazeAmount - b.lastHaze) <= HAZE_STEP * b.lastHaze)
  ) {
    b.lastHaze = b.haze.value = hazeAmount;
    b.next = 0;
  }
  due.length = 0;
  if (b.next < air.length) {
    do due.push(air[b.next++]);
    while (first && b.next < air.length);
    if (b.next < air.length) return due;
    b.lastCos = NaN;
  }
  if (Math.abs(sunY - b.lastCos) < SAME_SUN) return due;
  b.lastCos = b.sun.value = sunY;
  due.push(...b.view);
  return due;
}
