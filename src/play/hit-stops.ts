import { HIT_STOP, HIT_STOP_PRIORITY, HIT_STOPS, type Stop } from './tuning.ts';
import { type Blow, blowOf, type Deed, felt } from './deed.ts';
import { easeInOut } from '../math/scalar.ts';

export const SHORTEST_RELEASE = 1e-6;
const EASE_AREA_DIVISOR = 3;
const DEALT: Record<Blow, Stop> = {
  broke: HIT_STOPS.shieldBreak,
  hull: HIT_STOPS.hit,
  shield: HIT_STOPS.shieldHit,
};

export function stopFor(
  d: Deed,
  me: number
): { stop: Stop; strength: number } | null {
  if (d.kind === 'sank')
    return d.by === me && d.ship !== me
      ? { stop: HIT_STOPS.sink, strength: 1 }
      : null;
  if (d.kind !== 'struck') return null;
  const points = d.shield + d.hull;
  if (d.by === me && d.ship !== me)
    return {
      stop: DEALT[blowOf(d)],
      strength: Math.min(1, felt.dealt(points)),
    };
  if (d.ship === me && points > 0)
    return {
      stop: d.broke ? HIT_STOPS.shieldLost : HIT_STOPS.hurt,
      strength: Math.min(1, felt.taken(points)),
    };
  return null;
}

type Live = Stop & { age: number };
const valueOf = (s: Live) =>
  s.age < s.hold
    ? s.scale
    : s.scale +
      (1 - s.scale) *
        easeInOut(
          Math.min(1, (s.age - s.hold) / Math.max(SHORTEST_RELEASE, s.release))
        );
const budgeted = (s: Stop) =>
  HIT_STOP_PRIORITY[s.priority] < HIT_STOP_PRIORITY.kill;
const toCome = (s: Live) =>
  (1 - s.scale) *
  (Math.max(0, s.hold - s.age) +
    (Math.min(s.release, s.hold + s.release - s.age) * 2) / EASE_AREA_DIVISOR);

export interface Stops {
  readonly live: Live[];
  readonly spentAt: number[];
  readonly frozen: number[];
  now: number;
}

export const stopsOf = (): Stops => ({
  live: [],
  spentAt: [],
  frozen: [],
  now: 0,
});

function current(st: Stops) {
  let floor = -1;
  for (const s of st.live)
    if (s.age < s.hold) floor = Math.max(floor, HIT_STOP_PRIORITY[s.priority]);
  let scale = 1;
  for (const s of st.live)
    if (HIT_STOP_PRIORITY[s.priority] >= floor)
      scale = Math.min(scale, valueOf(s));
  return scale;
}

function used(st: Stops) {
  let spent = 0,
    coming = 0;
  for (const f of st.frozen) spent += f;
  for (const s of st.live) if (budgeted(s)) coming += toCome(s);
  return spent + coming;
}

export function requestStop(st: Stops, spec: Stop, strength = 1) {
  const depth = (1 - spec.scale) * Math.min(1, strength);
  let hold = Math.min(
    spec.hold * (strength < 1 ? 0.5 + strength / 2 : 1),
    HIT_STOP.maxHold
  );
  if (budgeted(spec) && depth > 0) {
    const left = HIT_STOP.budget - used(st),
      cost = depth * (hold + (spec.release * 2) / EASE_AREA_DIVISOR);
    if (cost > left)
      hold = Math.max(0, left / depth - (spec.release * 2) / EASE_AREA_DIVISOR);
    if (hold < HIT_STOP.frame && cost > left) return;
  }
  st.live.push({ ...spec, scale: 1 - depth, hold, age: 0 });
}

export function slowed(st: Stops, dt: number): number {
  const { live, spentAt, frozen } = st;
  const scale = current(st);
  st.now += dt;
  let n = 0;
  for (const s of live) {
    s.age += dt;
    if (s.age < s.hold + s.release) live[n++] = s;
  }
  live.length = n;
  if (scale < 1 && live.length && live.every(budgeted)) {
    spentAt.push(st.now);
    frozen.push((1 - scale) * dt);
  }
  n = 0;
  for (let i = 0; i < spentAt.length; i++) {
    if (spentAt[i] < st.now - HIT_STOP.window) continue;
    spentAt[n] = spentAt[i];
    frozen[n++] = frozen[i];
  }
  spentAt.length = frozen.length = n;
  return dt * scale;
}

export function clearStops(st: Stops) {
  st.live.length = st.spentAt.length = st.frozen.length = 0;
}
