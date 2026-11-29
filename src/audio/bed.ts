import { BED, BED_LOOPS, BED_OUT, GALE, type BedLayer } from './tuning.ts';
import { clamp } from '../math/scalar.ts';
import type { Bed } from './listen.ts';

const FIRST_BREAKER = 6.7;
const FIRST_SHARPNESS = 6;
const SECOND_LEVEL = 0.7;
const SECOND_BREAKER = 9.1;
const SECOND_SHARPNESS = 8;
const THIRD_BREAKER = 4.3;
const THIRD_SHARPNESS = 10;
const GALE_AT_WALL = 0.6;
const GALE_INSIDE = 0.4;
const INSIDE_LEAD = 0.15;
const HEAVE_FULL = 1.5;
const FASTEST = 1.6;
const SWELL_LEVEL = 0.34;
const SWELL_LEAST = 0.8;
const SWELL_HEAVE = 0.4;
const SWELL_HZ = 300;
const SWELL_HEAVE_HZ = 160;
const WASH_LEAST = 0.05;
const WASH_SPEED = 0.13;
const WASH_FASTEST = 1.3;
const WASH_TROUGH_LEAST = 0.75;
const WASH_TROUGH = 1.2;
const WASH_HZ = 550;
const WASH_SPEED_HZ = 900;
const HISS_LEVEL = 0.035;
const HISS_CURVE = 1.6;
const HISS_FALL = 0.8;
const WIND_LEAST = 0.035;
const WIND_LEVEL = 0.12;
const WIND_HZ = 300;
const WIND_SPEED_HZ = 520;
const RIG_LEAST = 0.006;
const RIG_LEVEL = 0.025;
const RIG_CURVE = 3;
const RIG_HZ = 950;
const RIG_WIND_HZ = 750;
const RIG_ROLL_HZ = 300;
const RIG_ROLL_FULL = 0.1;
const SURF_HEARD = 230;
const SURF_SPAN = 200;
const SURF_LEAST = 0.07;
const SURF_LEVEL = 0.25;
const SURF_HZ = 420;
const SURF_BREAK_HZ = 2200;
const GALE_LEVEL = 0.32;
const GALE_HZ = 450;
const GALE_INSIDE_HZ = 1400;
const RAIN_LEVEL = 0.14;
const STRAIN_FROM = 0.45;
const STRAIN_ROLL_FULL = 0.06;
const OPEN_HZ = 18000;
const MUFFLED_HZ = 450;
const SAME_WITHIN = 0.01;

export interface Levels {
  swell: number;
  swellHz: number;
  wash: number;
  washHz: number;
  hiss: number;
  wind: number;
  windHz: number;
  rig: number;
  rigHz: number;
  surf: number;
  surfHz: number;
  gale: number;
  galeHz: number;
  rain: number;
  strain: number;
  presence: number;
  open: number;
}

export const levels = (): Levels => ({
  swell: 0,
  swellHz: 0,
  wash: 0,
  washHz: 0,
  hiss: 0,
  wind: 0,
  windHz: 0,
  rig: 0,
  rigHz: 0,
  surf: 0,
  surfHz: 0,
  gale: 0,
  galeHz: 0,
  rain: 0,
  strain: 0,
  presence: 0,
  open: 0,
});

export const breakers = (t: number) =>
  clamp(
    Math.max(0, Math.sin((2 * Math.PI * t) / FIRST_BREAKER)) **
      FIRST_SHARPNESS +
      SECOND_LEVEL *
        Math.max(0, Math.sin((2 * Math.PI * t) / SECOND_BREAKER + 2)) **
          SECOND_SHARPNESS +
      0.5 *
        Math.max(0, Math.sin((2 * Math.PI * t) / THIRD_BREAKER + 1)) **
          THIRD_SHARPNESS
  );

export const galeOf = (wall: number) =>
  wall >= GALE.heard
    ? 0
    : wall > 0
      ? GALE_AT_WALL * (1 - wall / GALE.heard)
      : GALE_AT_WALL + GALE_INSIDE * clamp(-wall / GALE.inside);
const insideOf = (wall: number) => clamp(-wall / GALE.inside + INSIDE_LEAD);

export function levelsOf(b: Bed, out: Levels): Levels {
  const heave = clamp(Math.abs(b.heave) / HEAVE_FULL),
    speed = clamp(b.speed, 0, FASTEST),
    wind = clamp(b.wind);
  out.swell = SWELL_LEVEL * (SWELL_LEAST + SWELL_HEAVE * heave);
  out.swellHz = SWELL_HZ + SWELL_HEAVE_HZ * heave;
  out.wash =
    (WASH_LEAST + WASH_SPEED * Math.min(WASH_FASTEST, speed)) *
    (WASH_TROUGH_LEAST + 0.5 * clamp(0.5 - b.heave / WASH_TROUGH));
  out.washHz = WASH_HZ + WASH_SPEED_HZ * Math.min(WASH_FASTEST, speed);
  out.hiss =
    HISS_LEVEL *
    speed ** HISS_CURVE *
    (1 + HISS_FALL * clamp(-b.heave / HEAVE_FULL));
  out.wind = WIND_LEAST + WIND_LEVEL * wind * wind;
  out.windHz = WIND_HZ + WIND_SPEED_HZ * wind;
  out.rig = RIG_LEAST + RIG_LEVEL * wind ** RIG_CURVE;
  out.rigHz =
    RIG_HZ +
    RIG_WIND_HZ * wind +
    RIG_ROLL_HZ * clamp(Math.abs(b.roll) / RIG_ROLL_FULL);
  const near = clamp((SURF_HEARD - b.coast) / SURF_SPAN),
    surf = breakers(b.clock);
  out.surf = near * (SURF_LEAST + SURF_LEVEL * surf);
  out.surfHz = SURF_HZ + SURF_BREAK_HZ * surf;
  const gale = galeOf(b.wall),
    inside = insideOf(b.wall);
  out.gale = GALE_LEVEL * gale;
  out.galeHz = GALE_HZ + GALE_INSIDE_HZ * inside;
  out.rain = RAIN_LEVEL * inside * gale;
  out.strain =
    0.5 *
    clamp((STRAIN_FROM - b.hull) / STRAIN_FROM) *
    (0.5 + 0.5 * clamp(Math.abs(b.roll) / STRAIN_ROLL_FULL));
  out.presence = clamp(b.presence);
  out.open = OPEN_HZ * (MUFFLED_HZ / OPEN_HZ) ** clamp(b.muffle);
  return out;
}

interface Layer {
  gain: GainNode;
  moving: BiquadFilterNode | null;
}

export interface BedGraph {
  readonly open: BiquadFilterNode;
  readonly presence: GainNode;
  readonly swell: Layer;
  readonly wash: Layer;
  readonly hiss: Layer;
  readonly wind: Layer;
  readonly rig: Layer;
  readonly surf: Layer;
  readonly gale: Layer;
  readonly rain: Layer;
  readonly strain: Layer;
  readonly asked: Map<AudioParam, number>;
}

export function createBed(
  ctx: BaseAudioContext,
  noise: AudioBuffer,
  out: AudioNode
): BedGraph {
  const open = new BiquadFilterNode(ctx, BED_OUT.open);
  const tilt = new BiquadFilterNode(ctx, BED_OUT.tilt);
  const presence = new GainNode(ctx, { gain: 0 });
  open.connect(tilt).connect(presence).connect(out);
  const loops = BED_LOOPS.map((rate, i) => {
    const src = new AudioBufferSourceNode(ctx, {
      buffer: noise,
      loop: true,
      playbackRate: rate,
    });
    src.start(0, i * 2);
    return src;
  });
  const layer = ({ loop: from, chain, moves }: BedLayer): Layer => {
    const gain = new GainNode(ctx, { gain: 0 });
    const filters = chain.map((o) => new BiquadFilterNode(ctx, o));
    let node: AudioNode = loops[from];
    for (const f of filters) node = node.connect(f);
    node.connect(gain).connect(open);
    return { gain, moving: moves ? filters[0] : null };
  };
  const swell = layer(BED.swell);
  const wash = layer(BED.wash);
  const hiss = layer(BED.hiss);
  const wind = layer(BED.wind);
  const rig = layer(BED.rig);
  const surf = layer(BED.surf);
  const gale = layer(BED.gale);
  const rain = layer(BED.rain);
  const strain = layer(BED.strain);

  return {
    open,
    presence,
    swell,
    wash,
    hiss,
    wind,
    rig,
    surf,
    gale,
    rain,
    strain,
    asked: new Map<AudioParam, number>(),
  };
}

function glide(
  b: BedGraph,
  p: AudioParam,
  v: number,
  at: number,
  tau: number
): void {
  const was = b.asked.get(p);
  if (
    was !== undefined &&
    Math.abs(v - was) <= SAME_WITHIN * Math.abs(was) &&
    (v === 0) === (was === 0)
  )
    return;
  b.asked.set(p, v);
  p.setTargetAtTime(v, at, tau);
}

function set(
  b: BedGraph,
  l: Layer,
  g: number,
  hz: number | null,
  at: number,
  tau: number
): void {
  glide(b, l.gain.gain, g, at, tau);
  if (l.moving && hz !== null) glide(b, l.moving.frequency, hz, at, tau);
}

export function bedSteer(b: BedGraph, v: Levels, at: number): void {
  set(b, b.swell, v.swell, v.swellHz, at, BED.swell.glide);
  set(b, b.wash, v.wash, v.washHz, at, BED.wash.glide);
  set(b, b.hiss, v.hiss, null, at, BED.hiss.glide);
  set(b, b.wind, v.wind, v.windHz, at, BED.wind.glide);
  set(b, b.rig, v.rig, v.rigHz, at, BED.rig.glide);
  set(b, b.surf, v.surf, v.surfHz, at, BED.surf.glide);
  set(b, b.gale, v.gale, v.galeHz, at, BED.gale.glide);
  set(b, b.rain, v.rain, null, at, BED.rain.glide);
  set(b, b.strain, v.strain, null, at, BED.strain.glide);
  glide(b, b.presence.gain, v.presence, at, BED_OUT.presenceGlide);
  glide(b, b.open.frequency, v.open, at, BED_OUT.openGlide);
}
