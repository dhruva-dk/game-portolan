import { AIR_FOV, type Eye } from '../../src/render/snapshot.ts';
import { clamp } from '../../src/math/scalar.ts';
import {
  add,
  along,
  bearingAt,
  cross,
  length,
  normalize,
  place,
  scale,
  transport,
  type Vec3,
} from '../../src/math/sphere.ts';
import { axisAngle, lookAt, multiply } from '../../src/math/turn.ts';
import { fromLatLon } from '../math/lat-lon.ts';

const SPEED = 15;
const FAST = 6;
const LOWEST = 2;
const TURN = 0.004;
const ORIGIN: Vec3 = [0, 0, 0];
const ACROSS: Vec3 = [1, 0, 0];
type Keys = readonly [string, string];
const KEYS: Record<
  'right' | 'left' | 'forward' | 'back' | 'up' | 'down',
  Keys
> = {
  right: ['KeyD', 'ArrowRight'],
  left: ['KeyA', 'ArrowLeft'],
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  up: ['KeyE', 'Space'],
  down: ['KeyQ', 'KeyC'],
};

interface Start {
  lat: number;
  lon: number;
  height: number;
  bearing: number;
  pitch: number;
}

interface Flying {
  at: Vec3;
  height: number;
  heading: Vec3;
  pitch: number;
  readonly held: Set<string>;
  dragging: boolean;
}

const either = (f: Flying, k: Keys) => f.held.has(k[0]) || f.held.has(k[1]);
const key = (f: Flying, plus: Keys, minus: Keys) =>
  (either(f, plus) ? 1 : 0) - (either(f, minus) ? 1 : 0);

function pressed(f: Flying, code: string, down: boolean) {
  if (down) f.held.add(code);
  else f.held.delete(code);
}

function cleared(f: Flying) {
  f.held.clear();
}

function grabbed(f: Flying, down: boolean) {
  f.dragging = down;
}

function turned(f: Flying, e: PointerEvent) {
  if (!f.dragging) return;
  const a = -e.movementX * TURN;
  f.heading = normalize(
    add(scale(f.heading, Math.cos(a)), cross(f.at, f.heading), Math.sin(a))
  );
  f.pitch = clamp(f.pitch - e.movementY * TURN, -1.55, 1.55);
}

function flown(f: Flying, dt: number): Eye {
  const right = key(f, KEYS.right, KEYS.left),
    forward = key(f, KEYS.forward, KEYS.back),
    rise = key(f, KEYS.up, KEYS.down);
  const size = Math.hypot(right, forward, rise);
  if (size > 0) {
    const step =
      (SPEED *
        (f.held.has('ShiftLeft') || f.held.has('ShiftRight') ? FAST : 1) *
        dt) /
      size;
    const flat = add(scale(f.heading, forward), cross(f.heading, f.at), right);
    const across = length(flat);
    if (across > 0) {
      const moved = along(f.at, scale(flat, 1 / across), across * step);
      f.heading = normalize(transport(f.heading, f.at, moved.p));
      f.at = moved.p;
    }
    f.height = Math.max(f.height + rise * step, LOWEST);
  }

  const up = normalize(f.at);
  return {
    kind: 'air',
    position: place(up, f.height),
    orientation: multiply(
      lookAt(ORIGIN, f.heading, up),
      axisAngle(ACROSS, f.pitch)
    ),
    fov: AIR_FOV,
  };
}

export function createFly(element: HTMLElement, start: Start) {
  const at = fromLatLon(start.lat, start.lon);
  const f: Flying = {
    at,
    height: Math.max(start.height, LOWEST),
    heading: bearingAt(at, start.bearing),
    pitch: start.pitch,
    held: new Set<string>(),
    dragging: false,
  };
  addEventListener('keydown', (e) => pressed(f, e.code, true));
  addEventListener('keyup', (e) => pressed(f, e.code, false));
  addEventListener('blur', () => cleared(f));
  element.addEventListener('pointerdown', (e) => {
    grabbed(f, true);
    element.setPointerCapture(e.pointerId);
  });
  element.addEventListener('pointerup', () => grabbed(f, false));
  element.addEventListener('pointermove', (e) => turned(f, e));
  return (dt: number): Eye => flown(f, dt);
}
