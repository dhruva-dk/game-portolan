import { Vector3 } from 'three/webgpu';
import {
  abs,
  cross,
  dot,
  exp,
  float,
  fract,
  length,
  luminance,
  max,
  min,
  normalize,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';
import type { StormDraw } from '../snapshot.ts';
import { hash01 } from '../../math/random.ts';
import { clamp } from '../../math/scalar.ts';
import { R, type Vec3 } from '../../math/sphere.ts';
import { BASE } from './storm-field.ts';
import type { FloatNode, Vec3Node } from '../tsl.ts';
import {
  BOLT,
  FLICKER,
  STRIKE,
  STORM_BOLT_EDGE,
  IN,
  ALONG,
  NEAR,
  DISTANCE,
  REACH,
  FLASH,
  CHANNEL,
  STORM_BOLT_WIDTH,
  PIXEL,
  ZIG,
  ZIG_LONG,
  TINT,
} from './tuning.ts';
import { NARROWEST } from '../tsl.ts';

const CENTER_LIFT = 15;
const ZIG_SALT = 2.7;
const GLOW_FALL = 0.25;
const GLOW_LEVEL = 0.08;
const TOP_FADE = 10;
const BOTTOM_FADE = 5;
const GAP_SPREAD = 0.8;
const SEED_DRAW = 3;
const LOWEST_SINE = 0.05;

const zig = (x: FloatNode): FloatNode => abs(fract(x).sub(0.5)).mul(2).sub(0.5);

export function createBolt(held: boolean) {
  const foot = uniform(new Vector3(0, 1, 0)),
    flash = uniform(0),
    seed = uniform(0);
  const center = (): Vec3Node => foot.mul(R + BASE + CENTER_LIFT);
  const tinted = (air: Vec3Node): Vec3Node =>
    vec3(luminance(air)).mul(vec3(...TINT));
  const u = new Vector3(),
    c = new Vector3(),
    out = new Vector3(),
    side = new Vector3(),
    way = new Vector3(),
    at = new Vector3();
  let last = -Infinity,
    closing = true,
    struck = -Infinity;

  return {
    flash,
    glow: (air: Vec3Node, q: Vec3Node): Vec3Node =>
      tinted(air).mul(
        flash
          .mul(exp(length(q.sub(center())).div(REACH).pow(2).negate()))
          .mul(FLASH)
      ),
    nearest: (o: Vec3Node, d: Vec3Node): FloatNode => {
      const w = o.sub(foot.mul(R)),
        b = dot(d, foot);
      return b
        .mul(dot(foot, w))
        .sub(dot(d, w))
        .div(max(float(1).sub(b.mul(b)), NARROWEST));
    },
    channel: (
      air: Vec3Node,
      o: Vec3Node,
      d: Vec3Node,
      meters: FloatNode,
      through: FloatNode
    ): Vec3Node => {
      const w = o.sub(foot.mul(R)),
        b = dot(d, foot),
        dw = dot(d, w),
        uw = dot(foot, w),
        k = max(float(1).sub(b.mul(b)), NARROWEST);
      const t = b.mul(uw).sub(dw).div(k),
        s = uw.sub(b.mul(dw)).div(k);
      const side = normalize(cross(foot, d)),
        off = dot(w, side);
      const jag = ZIG.map(
        (a, k): FloatNode =>
          zig(s.div(ZIG_LONG[k]).add(seed.mul(1 + k * ZIG_SALT))).mul(a)
      ).reduce((x, y) => x.add(y));
      const width = max(float(STORM_BOLT_WIDTH), t.mul(PIXEL));
      const miss = abs(off.sub(jag)).div(width);
      const core = exp(miss.mul(miss).negate()).add(
        exp(miss.negate().mul(GLOW_FALL)).mul(GLOW_LEVEL)
      );
      const along = smoothstep(-2, 2, s)
        .mul(smoothstep(BASE + TOP_FADE, BASE - BOTTOM_FADE, s))
        .mul(smoothstep(0, 1, meters.sub(t)));
      return tinted(air).mul(
        core
          .mul(along)
          .mul(through)
          .mul(flash)
          .mul(CHANNEL)
          .mul(min(float(STORM_BOLT_WIDTH).div(width), 1))
      );
    },
    update(cap: StormDraw, seconds: number, eye: Vec3, whole: boolean) {
      if (seconds < last || !Number.isFinite(last)) struck = -Infinity;
      else if (cap.closing && !closing) struck = seconds;
      closing = cap.closing;
      last = seconds;
      const striking = seconds - struck < STRIKE[STRIKE.length - 1][1];
      const n = striking ? -1 - Math.floor(struck) : Math.floor(seconds / BOLT),
        since = striking
          ? seconds - struck
          : seconds - (n + hash01(n, 0) * GAP_SPREAD) * BOLT;
      let lit = 0;
      for (const [from, to, strength] of striking ? STRIKE : FLICKER)
        if (since >= from && since < to) lit = strength;
      flash.value = whole ? 0 : held ? FLICKER[0][2] : lit;
      if (!flash.value) return;
      seed.value = hash01(n, SEED_DRAW);
      u.fromArray(eye).normalize();
      c.fromArray(cap.center);
      out.copy(u).addScaledVector(c, -u.dot(c)).normalize();
      side.crossVectors(c, out);
      const off = (Math.acos(clamp(u.dot(c), -1, 1)) - cap.radius) * R;
      const turn = striking ? 0 : (hash01(n, 1) - 0.5) * 2;
      if (off > 0) {
        const far = DISTANCE[0] + hash01(n, 2) * (DISTANCE[1] - DISTANCE[0]);
        way
          .copy(out)
          .multiplyScalar(Math.cos(turn * Math.PI))
          .addScaledVector(side, Math.sin(turn * Math.PI));
        at.copy(u)
          .addScaledVector(way, far / R)
          .normalize();
      } else {
        const a = cap.radius + (striking ? STORM_BOLT_EDGE : IN) / R,
          round =
            (turn * Math.max(NEAR, -off * ALONG)) /
            (R * Math.max(Math.sin(a), LOWEST_SINE));
        way
          .copy(out)
          .multiplyScalar(Math.cos(round))
          .addScaledVector(side, Math.sin(round));
        at.copy(c)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(way, Math.sin(a))
          .normalize();
      }
      if (Number.isFinite(at.length())) foot.value.copy(at);
      else flash.value = 0;
    },
  };
}
