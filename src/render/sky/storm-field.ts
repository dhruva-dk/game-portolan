import {
  Break,
  If,
  acos,
  atan,
  clamp,
  cos,
  dot,
  exp,
  float,
  length,
  max,
  min,
  mix,
  normalize,
  select,
  sin,
  smoothstep,
  texture3D,
  vec3,
} from 'three/tsl';
import type { Storage3DTexture } from 'three/webgpu';
import { STORM_CLOUD } from '../../sim/read.ts';
import { R } from '../../math/sphere.ts';
import {
  henyeyGreenstein,
  loop,
  type FloatNode,
  type Vec3Node,
} from '../tsl.ts';
import {
  ROLL,
  ROLL_WIDTH,
  BASE_BILLOW,
  SHELF,
  LEAN,
  FACE,
  BAY,
  WAVES,
  CROWN,
  CROWN_BILLOW,
  CLOUD_TILE,
  CHURN,
  FINE,
  SLOPE,
  RAIN_TILE,
  RAIN_LONG,
  RAIN_LEAN,
  FALL,
  RAIN_RAMP,
  RAIN_THIN,
  RAIN_HEAVY,
  STORM_FIELD_STEP,
  GROW,
  STEPS,
  STORM_FIELD_SOFT,
  SOFT_FAR,
  DARK,
  BRIGHT,
  RAIN_LIGHT,
  CALM,
  SKY,
  SKY_UP,
  SKY_LEAST,
  HOLLOWS,
  SUNLIT,
  LINING,
  LINING_G,
} from './tuning.ts';

const WHOLE_PUSH = 1e4;
const BAY_REACH = 0.6;
const SHAPE_LOW = 0.55;
const SHAPE_HIGH = 0.15;
const SHAPE_FINE = 0.3;
const SHAPE_CUT = 0.4;
const SHAPE_GAIN = 2.8;
const REACH_BASE = 0.45;
const REACH_CROWN = 0.7;
const FIRST_WAVE = 0.6;
const SECOND_WAVE_PHASE = 1.3;
const SECOND_WAVE = 0.4;
const WAVE_FLOOR = 0.4;
const BAY_LOW = 0.4;
const BAY_RISE = 50;
const UNDER_GAIN = 1.5;
const SPHERE_FOURS = 4;
const FARTHEST = 1e4;
const OPAQUE = 0.02;
const SHORTEST_STEP = 0.6;
const BELOW_ROLL = 4;
const FAR_BEFORE = 1e3;
const SHAFT_FROM = 0.3;
const SHAFT_TO = 0.7;
const STREAK_FROM = 0.35;
const STREAK_TO = 0.85;
const RAMP_GAIN = 8;
const STREAK_GAIN = 0.8;
const STREAK_FLOOR = 0.6;
const THINNEST = 1e-6;
const INSIDE_STEP = 0.6;
const OPEN_RAIN = 1.25;
const SHAFT_RAIN = 0.55;
const STREAK_RAIN = 0.35;
const STREAK_RAIN_FLOOR = 0.85;
const LOW_RAIN = 1.15;
const HIGH_RAIN = 0.6;
const FACE_SHARE = 0.3;
const SHADE = 0.6;

export const BASE = STORM_CLOUD.base;
export const TOP = CROWN + CROWN_BILLOW + 10;

interface CapNodes {
  center: Vec3Node;
  radius: FloatNode;
  whole: FloatNode;
  clock: FloatNode;
  across: [Vec3Node, Vec3Node];
  size: FloatNode;
}

export interface FieldLight {
  air: Vec3Node;
  sun: Vec3Node;
  toward: Vec3Node;
  glow(q: Vec3Node): Vec3Node;
}

interface Marched {
  light: Vec3Node;
  T: FloatNode;
  reached: FloatNode;
  atMark: FloatNode;
}

export function createStormField(cap: CapNodes, shape: Storage3DTexture) {
  const edge = (u: Vec3Node): FloatNode =>
    acos(clamp(dot(u, cap.center), -1, 1))
      .sub(cap.radius)
      .mul(R)
      .sub(cap.whole.mul(WHOLE_PUSH));
  const OUTERMOST = SHELF - FACE - BAY * BAY_REACH;
  const churn = vec3(...CHURN).mul(cap.clock);

  const billows = (q: Vec3Node): FloatNode => {
    const n = texture3D(shape, q.add(churn).div(CLOUD_TILE)).level(float(0));
    const f = texture3D(shape, q.sub(churn).div(CLOUD_TILE * FINE)).level(
      float(0)
    );
    return n.r
      .mul(SHAPE_LOW)
      .add(n.b.mul(SHAPE_HIGH))
      .add(f.r.mul(SHAPE_FINE))
      .sub(SHAPE_CUT)
      .mul(SHAPE_GAIN);
  };

  const cloudAt = (q: Vec3Node, up: Vec3Node, h: FloatNode, e: FloatNode) => {
    const lift = billows(q);
    const roll = e.mul((2 * Math.PI) / ROLL_WIDTH).add(lift.mul(2));
    const base = float(BASE).add(sin(roll).mul(ROLL));
    const reach = mix(REACH_BASE, 1, smoothstep(BASE, CROWN * REACH_CROWN, h));
    const along = atan(dot(up, cap.across[0]), dot(up, cap.across[1])).mul(
      cap.size
    );
    const bay = sin(along.div(WAVES[0]))
      .mul(FIRST_WAVE)
      .add(sin(along.div(WAVES[1]).add(SECOND_WAVE_PHASE)).mul(SECOND_WAVE))
      .add(WAVE_FLOOR)
      .mul(BAY);
    const front = float(SHELF)
      .add(max(h.sub(base), 0).mul(LEAN))
      .add(bay.mul(mix(BAY_LOW, 1, smoothstep(BASE, BASE + BAY_RISE, h))));
    const face = e.sub(front).add(lift.mul(FACE).mul(reach));
    const top = float(CROWN).add(lift.mul(CROWN_BILLOW)).sub(h);
    const under = h.sub(base).add(lift.mul(BASE_BILLOW)).mul(UNDER_GAIN);
    const rolling = cos(roll).mul((ROLL * 2 * Math.PI) / ROLL_WIDTH);
    return {
      lift,
      reach,
      face,
      top,
      under,
      rolling,
      inside: min(min(face, top), under),
    };
  };

  const shade = (q: Vec3Node, d: Vec3Node, lit: FieldLight): Vec3Node => {
    const up = normalize(q),
      h = length(q).sub(R);
    const c = cloudAt(q, up, h, edge(up));
    const out = normalize(up.mul(dot(up, cap.center)).sub(cap.center));
    const onTop = c.top.lessThan(min(c.face, c.under)),
      onBase = c.under.lessThan(c.face);
    const flat = select(
      onTop,
      up,
      select(
        onBase,
        normalize(up.negate().add(out.mul(c.rolling))),
        normalize(up.mul(LEAN).sub(out))
      )
    );
    const slope = vec3(
      billows(q.add(vec3(SLOPE, 0, 0))),
      billows(q.add(vec3(0, SLOPE, 0))),
      billows(q.add(vec3(0, 0, SLOPE)))
    )
      .sub(c.lift)
      .div(SLOPE);
    const amplitude = select(
      onTop,
      float(CROWN_BILLOW),
      select(onBase, float(BASE_BILLOW), c.reach.mul(FACE))
    );
    const normal = normalize(flat.sub(slope.mul(amplitude)));
    const high = smoothstep(BASE, CROWN, h);
    const hollows = clamp(
      c.lift.mul(HOLLOWS.per).add(HOLLOWS.mean),
      HOLLOWS.least,
      HOLLOWS.most
    );
    const sky = max(dot(normal, up).mul(SKY_UP).add(SKY), SKY_LEAST).mul(
      hollows
    );
    const calm = clamp(dot(normal, out.negate()), 0, 1).mul(CALM);
    const air = lit.air.mul(mix(DARK, BRIGHT, high).mul(sky).add(calm));
    const sun = lit.sun.mul(
      clamp(dot(normal, lit.toward), 0, 1)
        .mul(high)
        .mul(SUNLIT / Math.PI)
    );
    const edgeOn = float(1).sub(clamp(dot(normal, d.negate()), 0, 1));
    const lining = lit.sun
      .mul(
        henyeyGreenstein(dot(d, lit.toward), LINING_G).mul(
          LINING * SPHERE_FOURS * Math.PI
        )
      )
      .mul(high)
      .mul(edgeOn);
    return air.add(sun).add(lining).add(lit.glow(q));
  };

  const march = (
    o: Vec3Node,
    d: Vec3Node,
    from: FloatNode,
    to: FloatNode,
    jitter: FloatNode,
    mark: FloatNode,
    lit: FieldLight
  ): Marched => {
    const L = vec3(0).toVar(),
      T = float(1).toVar(),
      atMark = float(1).toVar();
    const t = from.add(jitter.mul(STORM_FIELD_STEP)).toVar();
    const hit = float(0).toVar(),
      where = o.toVar(),
      miss = float(FARTHEST).toVar();
    const before = float(-FARTHEST).toVar(),
      last = float(0).toVar();
    loop('storm', STEPS, () => {
      If(
        t.greaterThanEqual(to).or(T.lessThan(OPAQUE)).or(hit.greaterThan(0)),
        () => {
          Break();
        }
      );
      const q = o.add(d.mul(t)).toVar();
      const r = length(q),
        up = q.div(r).toVar(),
        h = r.sub(R).toVar();
      const e = edge(up).toVar();
      const inStep = float(STORM_FIELD_STEP).add(t.mul(GROW));
      const least = max(t.mul(SOFT_FAR), SHORTEST_STEP);
      const frontOut = float(OUTERMOST).add(
        max(h.sub(BASE + ROLL), 0).mul(LEAN)
      );
      const cloudOff = max(
        max(
          frontOut.sub(e).mul(1 / Math.hypot(1, LEAN)),
          h.sub(CROWN + CROWN_BILLOW)
        ),
        float(BASE - ROLL - BELOW_ROLL).sub(h)
      );
      const rainOff = max(float(-RAIN_RAMP * 0.5).sub(e), h.sub(BASE + ROLL));
      const step = max(min(cloudOff, rainOff), least).toVar();
      const inside = float(-FARTHEST).toVar();
      If(step.lessThan(inStep), () => {
        If(cloudOff.lessThan(inStep), () => {
          inside.assign(cloudAt(q, up, h, e).inside);
          If(inside.greaterThan(0), () => {
            const back = select(
              before.greaterThan(-FAR_BEFORE),
              last.mul(inside.div(inside.sub(before))),
              float(0)
            );
            where.assign(q.sub(d.mul(back)));
            hit.assign(1);
          }).Else(() => {
            const near = inside
              .negate()
              .div(max(t.mul(SOFT_FAR), STORM_FIELD_SOFT));
            If(near.lessThan(miss), () => {
              miss.assign(near);
              where.assign(q);
            });
          });
        });
        If(hit.equal(0), () => {
          const rho = float(0).toVar(),
            shaft = float(0).toVar(),
            streak = float(0).toVar();
          If(rainOff.lessThan(inStep), () => {
            const across = up
              .mul(R / RAIN_TILE)
              .add(
                vec3(
                  h.mul(RAIN_LEAN / RAIN_TILE),
                  h.add(cap.clock.mul(FALL)).div(RAIN_LONG),
                  0
                )
              );
            const n = texture3D(shape, across).level(float(0));
            shaft.assign(smoothstep(SHAFT_FROM, SHAFT_TO, n.r));
            streak.assign(smoothstep(STREAK_FROM, STREAK_TO, n.a));
            const ramp = smoothstep(
              0,
              RAIN_RAMP,
              e.add(n.g.sub(0.5).mul(RAMP_GAIN))
            );
            const underBase = smoothstep(BASE + ROLL, BASE - ROLL, h);
            rho.assign(
              mix(RAIN_THIN, RAIN_HEAVY, shaft)
                .mul(streak.mul(STREAK_GAIN).add(STREAK_FLOOR))
                .mul(ramp)
                .mul(underBase)
            );
          });
          step.assign(
            select(
              rho.greaterThan(THINNEST),
              inStep,
              max(
                min(inside.negate().mul(INSIDE_STEP), rainOff.add(inStep)),
                least
              )
            )
          );
          If(rho.greaterThan(THINNEST), () => {
            const S = lit.air
              .mul(RAIN_LIGHT)
              .mul(mix(OPEN_RAIN, SHAFT_RAIN, shaft))
              .mul(streak.mul(STREAK_RAIN).add(STREAK_RAIN_FLOOR))
              .mul(mix(LOW_RAIN, HIGH_RAIN, smoothstep(0, BASE, h)))
              .add(lit.glow(q));
            const stepT = exp(rho.mul(step).negate());
            L.addAssign(S.mul(T.mul(float(1).sub(stepT))));
            T.mulAssign(stepT);
          });
        });
      });
      If(t.lessThan(mark), () => {
        atMark.assign(T);
      });
      before.assign(inside);
      last.assign(step);
      t.addAssign(step);
    });
    const cover = select(
      hit.greaterThan(0),
      float(1),
      float(1).sub(smoothstep(0, 1, miss))
    ).toVar();
    If(cover.greaterThan(0), () => {
      L.addAssign(shade(where, d, lit).mul(T.mul(cover)));
      T.mulAssign(float(1).sub(cover));
    });
    const reached = min(t, to).toVar();
    const end = o.add(d.mul(reached)),
      up = normalize(end),
      h = length(end).sub(R);
    const solid = smoothstep(
      -FACE,
      FACE * FACE_SHARE,
      edge(up).sub(float(SHELF).add(max(h.sub(BASE), 0).mul(LEAN)))
    )
      .mul(smoothstep(BASE - ROLL, BASE + ROLL, h))
      .mul(
        smoothstep(CROWN + CROWN_BILLOW * 0.5, CROWN - CROWN_BILLOW * 0.5, h)
      )
      .mul(select(t.lessThan(to), float(1), float(0)));
    const body = lit.air.mul(
      mix(DARK, BRIGHT, smoothstep(BASE, CROWN, h)).mul(SHADE)
    );
    return {
      light: L.add(body.mul(T.mul(solid))),
      T: T.mul(float(1).sub(solid)),
      reached,
      atMark,
    };
  };

  return { edge, march, OUTERMOST };
}
