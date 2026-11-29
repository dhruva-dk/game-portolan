import {
  SHAKE,
  SHAKE_BANDS,
  SHAKE_SPRING,
  CAMERA,
  type Answer,
  type Band,
  type Pulse,
} from './tuning.ts';
import { type Blow, blowOf, type Deed, felt } from './deed.ts';
import type { Eye } from '../render/snapshot.ts';
import { rankOf } from '../sim/gun-kinds.ts';
import { hash01 } from '../math/random.ts';
import { clamp, easeInOut, lerp, smoother, EPSILON } from '../math/scalar.ts';
import { add, type Out3, type Vec3 } from '../math/sphere.ts';
import {
  axisAngle,
  multiply,
  rotate,
  type Out4,
  type Turn,
} from '../math/turn.ts';
import { SHORTEST_RELEASE } from './hit-stops.ts';

const LONGEST_STEP = 0.25;
const SPRING_RATE = 480;
const PEAK_STEPS = 2000;
const PEAK_RATE = 1000;
const ATTACK_CURVE = 10;
const AXIS_SPREAD = 17.3;
const AXIS_SALT = 101;
const RUMBLE_SALT = 7;
const PITCH_AXIS = 3;
const YAW_AXIS = 4;
const ROLL_AXIS = 5;

const BAND_NAMES: readonly Band[] = ['hit', 'rumble'];

const DEALT: Record<Blow, Answer> = {
  broke: CAMERA.shieldBreak,
  hull: CAMERA.hit,
  shield: CAMERA.shieldHit,
};

export function answerTo(
  d: Deed,
  me: number
): { answer: Answer; strength: number } | null {
  const by = d.kind === 'struck' || d.kind === 'sank' ? d.by : null;
  switch (d.kind) {
    case 'fired':
      return d.ship === me ? { answer: CAMERA.fire, strength: 1 } : null;
    case 'struck': {
      const points = d.shield + d.hull;
      if (by === me && d.ship !== me)
        return {
          answer: DEALT[blowOf(d)],
          strength: d.broke ? 1 : felt.dealt(points),
        };
      if (d.ship !== me || points <= 0) return null;
      return {
        answer: d.broke ? CAMERA.shieldLost : CAMERA.hurt,
        strength: d.broke ? 1 : felt.taken(points),
      };
    }
    case 'sank': {
      const answer =
        by === me && d.ship !== me
          ? CAMERA.sink
          : d.ship === me
            ? CAMERA.sunk
            : CAMERA.near;
      return { answer, strength: 1 };
    }
    case 'took':
      return d.ship === me
        ? { answer: CAMERA.pickup[rankOf(d.heal) + 1] ?? {}, strength: 1 }
        : null;
    case 'mended':
      return d.ship === me ? { answer: CAMERA.repair, strength: 1 } : null;
    case 'gust':
      return d.ship === me ? { answer: CAMERA.gust, strength: 1 } : null;
    default:
      return null;
  }
}

export function noise(x: number, seed: number): number {
  const slope = (i: number) => hash01(i, seed) * 2 - 1;
  const i = Math.floor(x),
    f = x - i,
    a = slope(i) * f,
    b = slope(i + 1) * (f - 1);
  return lerp(a, b, smoother(f)) * 2;
}

interface Spring {
  readonly k: number;
  readonly c: number;
  peak: number;
  x: number;
  v: number;
}

function stepSpring(s: Spring, dt: number) {
  for (
    let left = Math.min(dt, LONGEST_STEP);
    left > EPSILON;
    left -= 1 / SPRING_RATE
  ) {
    const h = Math.min(1 / SPRING_RATE, left);
    s.v += (-s.k * s.x - s.c * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

function springOf(
  freq = SHAKE_SPRING.freq,
  damping = SHAKE_SPRING.damping
): Spring {
  const w = 2 * Math.PI * freq;
  const s: Spring = { k: w * w, c: 2 * damping * w, peak: 0, x: 0, v: 0 };
  let p = 0;
  s.v = 1;
  for (let i = 0; i < PEAK_STEPS && s.v > 0; i++)
    p = Math.max(p, stepSpring(s, 1 / PEAK_RATE));
  s.x = s.v = 0;
  s.peak = p;
  return s;
}

const kick = (s: Spring, amount: number) => (s.v += amount / s.peak);

export function envelope(p: Pulse, age: number): number {
  if (age < p.attack) return 1 - Math.pow(2, (-ATTACK_CURVE * age) / p.attack);
  if (age < p.attack + p.hold) return 1;
  const t = Math.min(
    1,
    (age - p.attack - p.hold) / Math.max(SHORTEST_RELEASE, p.release)
  );
  return 1 - easeInOut(t);
}

const DEG = Math.PI / 180;
const X: Vec3 = [1, 0, 0],
  Y: Vec3 = [0, 1, 0],
  Z: Vec3 = [0, 0, 1];
const turned = (q: Turn, k: Vec3, a: number, about: Out4, out: Out4): Turn =>
  multiply(q, axisAngle(k, a, about), out);
const shook = (
  f: number,
  axis: number,
  seed: number,
  band: Band,
  amount: number
) =>
  noise(
    f + axis * AXIS_SPREAD,
    seed + axis * AXIS_SALT + (band === 'hit' ? 0 : RUMBLE_SALT)
  ) * amount;

type Axes = 'x' | 'y' | 'z' | 'pitch' | 'yaw' | 'roll';
type Offset = Record<Axes | 'fov', number>;

export interface Shake {
  readonly seed: number;
  readonly trauma: Record<Band, number>;
  readonly springs: Record<Axes, Spring>;
  readonly all: readonly Spring[];
  readonly pulses: (Pulse & { age: number })[];
  readonly o: Offset;
  readonly shaken: Eye & { position: Out3; orientation: Out4 };
  readonly axis: Out3;
  readonly about: Out4;
  t: number;
}

export function shakeOf(seed = 1): Shake {
  const springs = {
    x: springOf(),
    y: springOf(),
    z: springOf(),
    pitch: springOf(),
    yaw: springOf(),
    roll: springOf(),
  };
  return {
    seed,
    trauma: { hit: 0, rumble: 0 },
    springs,
    all: Object.values(springs),
    pulses: [],
    o: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, fov: 0 },
    shaken: {
      kind: 'air',
      position: [0, 0, 0],
      orientation: [0, 0, 0, 1],
      fov: 0,
    },
    axis: [0, 0, 0],
    about: [0, 0, 0, 1],
    t: 0,
  };
}

export function playShake(
  sh: Shake,
  a: Answer,
  strength: number,
  bearing?: number,
  meters?: number
) {
  const { trauma, springs } = sh;
  let k = strength * SHAKE.gentle;
  if (a.falloff && meters !== undefined)
    k *= clamp((a.falloff[1] - meters) / (a.falloff[1] - a.falloff[0]));
  if (k <= 0) return;
  if (a.shake)
    trauma[a.band ?? 'hit'] = Math.min(
      1,
      trauma[a.band ?? 'hit'] + a.shake * k
    );
  if (a.kick) {
    const s = a.kick,
      side = bearing === undefined ? 0 : Math.sin(bearing),
      ahead = bearing === undefined ? 0 : Math.cos(bearing);
    kick(springs.x, ((s.right ?? 0) - side * (s.away ?? 0)) * k);
    kick(springs.y, (s.up ?? 0) * k);
    kick(springs.z, ((s.back ?? 0) + ahead * (s.away ?? 0)) * k);
    kick(springs.pitch, (s.pitch ?? 0) * k);
    kick(springs.yaw, (s.yaw ?? 0) * k);
    kick(springs.roll, ((s.roll ?? 0) - side * (s.tilt ?? 0)) * k);
  }
  if (a.fov)
    sh.pulses.push({
      ...a.fov,
      deg: clamp(a.fov.deg * k, -SHAKE.pulse, SHAKE.pulse),
      age: 0,
    });
}

export function stepShake(sh: Shake, dt: number) {
  const { trauma, springs, pulses, o, seed } = sh;
  sh.t += dt;
  o.x = o.y = o.z = o.pitch = o.yaw = o.roll = 0;
  for (const band of BAND_NAMES) {
    const tr = trauma[band];
    if (tr <= 0) continue;
    const b = SHAKE_BANDS[band],
      amount = tr * tr,
      f = sh.t * b.freq;
    o.x += shook(f, 0, seed, band, amount) * b.pos[0];
    o.y += shook(f, 1, seed, band, amount) * b.pos[1];
    o.z += shook(f, 2, seed, band, amount) * b.pos[2];
    o.pitch += shook(f, PITCH_AXIS, seed, band, amount) * b.rot[0];
    o.yaw += shook(f, YAW_AXIS, seed, band, amount) * b.rot[1];
    o.roll += shook(f, ROLL_AXIS, seed, band, amount) * b.rot[2];
    trauma[band] = Math.max(0, tr - b.decay * dt);
  }
  o.x += stepSpring(springs.x, dt);
  o.y += stepSpring(springs.y, dt);
  o.z += stepSpring(springs.z, dt);
  o.pitch += stepSpring(springs.pitch, dt);
  o.yaw += stepSpring(springs.yaw, dt);
  o.roll += stepSpring(springs.roll, dt);
  o.fov = 0;
  let n = 0;
  for (const p of pulses) {
    o.fov += p.deg * envelope(p, (p.age += dt));
    if (p.age < p.attack + p.hold + p.release) pulses[n++] = p;
  }
  pulses.length = n;
}

export function shakenEye(sh: Shake, eye: Eye): Eye {
  const { o, shaken, axis, about } = sh;
  const q = eye.orientation,
    p = shaken.position,
    t = shaken.orientation;
  add(
    add(
      add(eye.position, rotate(X, q, axis), o.x, p),
      rotate(Y, q, axis),
      o.y,
      p
    ),
    rotate(Z, q, axis),
    o.z,
    p
  );
  turned(
    turned(turned(q, Y, o.yaw * DEG, about, t), X, o.pitch * DEG, about, t),
    Z,
    -o.roll * DEG,
    about,
    t
  );
  shaken.kind = eye.kind;
  shaken.fov = eye.fov + o.fov;
  return shaken;
}

export const shakeOffset = (sh: Shake): Offset => ({ ...sh.o });

export const shakeTrauma = (sh: Shake): Record<Band, number> => ({
  ...sh.trauma,
});

export function clearShake(sh: Shake) {
  sh.trauma.hit = sh.trauma.rumble = 0;
  sh.pulses.length = 0;
  for (const s of sh.all) s.x = s.v = 0;
}
