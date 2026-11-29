import { CHASE_CAMERA } from './tuning.ts';
import type { ShipPose } from '../sim/pose.ts';
import { type Cap, STORM_CLOUD, toEdge } from '../sim/read.ts';
import { AIR_FOV, type Eye } from '../render/snapshot.ts';
import { smoother } from '../math/scalar.ts';
import {
  R,
  add,
  arc,
  cross,
  distance,
  length,
  normalize,
  place,
  rotateAbout,
  scale,
  tangent,
  transport,
  type Out3,
  type Vec3,
} from '../math/sphere.ts';
import { lookAt, rotate, slerp, type Turn } from '../math/turn.ts';

export interface Shot {
  boom?: number;
  spin?: number;
  tilt?: number;
}

interface Flight {
  from: Vec3;
  look: Turn;
  aim: Vec3;
  span: number;
  done: number;
}

export interface Chase {
  readonly ground: (p: Vec3) => number;
  readonly sea: (p: Vec3, time: number) => number;
  readonly gap: Out3;
  readonly point: Out3;
  readonly under: Out3;
  readonly seeing: Eye;
  position: Vec3;
  orientation: Turn;
  at: Vec3;
  facing: Vec3;
  pitch: number;
  out: number;
  flight: Flight | null;
  spin: number;
  storm: Cap | null;
}

export function chaseOf(
  ground: (p: Vec3) => number,
  sea: (p: Vec3, time: number) => number
): Chase {
  const position: Vec3 = [0, 0, 0],
    orientation: Turn = [0, 0, 0, 1];
  return {
    ground,
    sea,
    gap: [0, 0, 0],
    point: [0, 0, 0],
    under: [0, 0, 0],
    seeing: { kind: 'air', position, orientation, fov: AIR_FOV },
    position,
    orientation,
    at: [0, 1, 0],
    facing: [0, 0, -1],
    pitch: CHASE_CAMERA.pitch,
    out: 1,
    flight: null,
    spin: 0,
    storm: null,
  };
}

const clouded = (c: Chase, eye: Vec3) =>
  !!c.storm &&
  c.storm.radius < Math.PI &&
  length(eye) - R > STORM_CLOUD.lowest &&
  toEdge(eye, c.storm) < STORM_CLOUD.out;

const view = (c: Chase) => rotateAbout(c.facing, c.at, c.spin);

function blocked(c: Chase, a: Vec3, b: Vec3) {
  const d = add(b, a, -1, c.gap);
  for (let i = 1; i <= CHASE_CAMERA.sight; i++) {
    const p = add(a, d, i / CHASE_CAMERA.sight, c.point);
    if (c.ground(normalize(p, c.under)) + CHASE_CAMERA.room > length(p) - R)
      return true;
  }
  return false;
}

function put(
  c: Chase,
  time: number,
  dt: number,
  rate: (drawing: boolean) => number,
  shot: Shot
) {
  const { at, ground, sea } = c;
  const ahead = view(c),
    right = cross(ahead, at),
    tilt = Math.min(CHASE_CAMERA.steepest, c.pitch + (shot.tilt ?? 0));
  const dir = normalize(add(scale(ahead, Math.cos(tilt)), at, -Math.sin(tilt)));
  const deck = place(at, CHASE_CAMERA.focus),
    boom = shot.boom ?? CHASE_CAMERA.boom;
  const eyeAt = (k: number) =>
    add(add(deck, right, CHASE_CAMERA.shoulder * k), dir, -boom * k);
  const clear = (k: number) => {
    const eye = eyeAt(k),
      under = normalize(eye);
    return (
      length(eye) - R >
        Math.max(ground(under), sea(under, time)) + CHASE_CAMERA.clear &&
      !clouded(c, eye) &&
      !blocked(c, deck, add(deck, right, CHASE_CAMERA.shoulder * k)) &&
      !blocked(c, add(deck, right, CHASE_CAMERA.shoulder * k), eye)
    );
  };
  let need = 1;
  while (need > CHASE_CAMERA.least && !clear(need)) need -= CHASE_CAMERA.steps;
  c.out += (need - c.out) * (1 - Math.exp(-rate(need < c.out) * dt));
  c.position = eyeAt(c.out);
  c.orientation = lookAt(
    c.position,
    add(c.position, dir),
    normalize(c.position)
  );
  if (c.flight) flown(c, c.flight, dt);
}

function flown(c: Chase, f: Flight, dt: number) {
  f.done = Math.min(1, f.done + dt / f.span);
  const s = smoother(f.done),
    to = c.position,
    r0 = length(f.from),
    r1 = length(to);
  const dir = arc(scale(f.from, 1 / r0), scale(to, 1 / r1), s),
    angle = distance(f.from, to) / R;
  const lift =
    Math.sin(s * Math.PI) *
    Math.min(angle * R * CHASE_CAMERA.liftShare, CHASE_CAMERA.liftMost);
  c.position = scale(
    dir,
    Math.exp(Math.log(r0) * (1 - s) + Math.log(r1) * s) + lift
  );
  const base = slerp(f.look, c.orientation, s),
    deck = place(c.at, CHASE_CAMERA.focus),
    r = length(f.aim);
  const between = scale(
    normalize(add(scale(f.aim, (1 - s) / r), deck, s / length(deck))),
    r + (length(deck) - r) * s
  );
  const up = normalize(add(rotate([0, 1, 0], base), rotate([0, 0, -1], base)));
  c.orientation = slerp(
    base,
    lookAt(c.position, between, up),
    Math.sin(Math.PI * s)
  );
  if (f.done >= 1) c.flight = null;
}

const level = (pose: ShipPose) => normalize(pose.position);

export function resetChase(
  c: Chase,
  pose: ShipPose,
  time: number,
  shot: Shot = {}
) {
  c.at = level(pose);
  c.facing = normalize(tangent(pose.forward, c.at));
  c.pitch = CHASE_CAMERA.pitch;
  c.out = 1;
  c.flight = null;
  c.spin = shot.spin ?? 0;
  c.storm = null;
  put(c, time, 1, () => Infinity, shot);
}

export function flyChase(c: Chase, seconds: number = CHASE_CAMERA.flight) {
  c.flight = {
    from: c.position,
    look: c.orientation,
    aim: place(c.at, CHASE_CAMERA.focus),
    span: seconds,
    done: 0,
  };
}

export function followChase(
  c: Chase,
  pose: ShipPose,
  look: { x: number; y: number },
  dt: number,
  time: number,
  calm: Cap | null,
  shot: Shot = {}
) {
  c.storm = calm;
  const up = level(pose);
  c.facing = transport(c.facing, c.at, up);
  c.at = up;
  c.facing = normalize(tangent(c.facing, c.at));
  c.facing = rotateAbout(c.facing, c.at, -look.x * CHASE_CAMERA.turn);
  c.pitch = Math.min(
    CHASE_CAMERA.steepest,
    Math.max(CHASE_CAMERA.highest, c.pitch + look.y * CHASE_CAMERA.tilt)
  );
  c.spin = shot.spin ?? 0;
  put(
    c,
    time,
    dt,
    (drawing) => (drawing ? CHASE_CAMERA.in : CHASE_CAMERA.out),
    shot
  );
}

export function chaseAxes(c: Chase): { ahead: Vec3; right: Vec3 } {
  const ahead = view(c);
  return { ahead, right: cross(ahead, c.at) };
}

export function chaseEye(c: Chase): Eye {
  c.seeing.position = c.position;
  c.seeing.orientation = c.orientation;
  return c.seeing;
}

export const chaseSight = (c: Chase) => ({
  from: c.position,
  dir: rotate([0, 0, -1], c.orientation),
});
