import { BED, BED_LOOPS, BED_OUT, GALE, type BedLayer } from './tuning.ts';
import { clamp } from '../math/scalar.ts';
import type { Bed } from './listen.ts';

interface Levels {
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
    Math.max(0, Math.sin((2 * Math.PI * t) / 6.7)) ** 6 +
      0.7 * Math.max(0, Math.sin((2 * Math.PI * t) / 9.1 + 2)) ** 8 +
      0.5 * Math.max(0, Math.sin((2 * Math.PI * t) / 4.3 + 1)) ** 10
  );

export const galeOf = (wall: number) =>
  wall >= GALE.heard
    ? 0
    : wall > 0
      ? 0.6 * (1 - wall / GALE.heard)
      : 0.6 + 0.4 * clamp(-wall / GALE.inside);
const insideOf = (wall: number) => clamp(-wall / GALE.inside + 0.15);

export function levelsOf(b: Bed, out: Levels): Levels {
  const heave = clamp(Math.abs(b.heave) / 1.5),
    speed = clamp(b.speed, 0, 1.6),
    wind = clamp(b.wind);
  out.swell = 0.34 * (0.8 + 0.4 * heave);
  out.swellHz = 300 + 160 * heave;
  out.wash =
    (0.05 + 0.13 * Math.min(1.3, speed)) *
    (0.75 + 0.5 * clamp(0.5 - b.heave / 1.2));
  out.washHz = 550 + 900 * Math.min(1.3, speed);
  out.hiss = 0.035 * speed ** 1.6 * (1 + 0.8 * clamp(-b.heave / 1.5));
  out.wind = 0.035 + 0.12 * wind * wind;
  out.windHz = 300 + 520 * wind;
  out.rig = 0.006 + 0.025 * wind ** 3;
  out.rigHz = 950 + 750 * wind + 300 * clamp(Math.abs(b.roll) / 0.1);
  const near = clamp((230 - b.coast) / 200),
    surf = breakers(b.clock);
  out.surf = near * (0.07 + 0.25 * surf);
  out.surfHz = 420 + 2200 * surf;
  const gale = galeOf(b.wall),
    inside = insideOf(b.wall);
  out.gale = 0.32 * gale;
  out.galeHz = 450 + 1400 * inside;
  out.rain = 0.14 * inside * gale;
  out.strain =
    0.5 *
    clamp((0.45 - b.hull) / 0.45) *
    (0.5 + 0.5 * clamp(Math.abs(b.roll) / 0.06));
  out.presence = clamp(b.presence);
  out.open = 18000 * (450 / 18000) ** clamp(b.muffle);
  return out;
}

interface Layer {
  gain: GainNode;
  moving: BiquadFilterNode | null;
}

export function createBed(
  ctx: BaseAudioContext,
  noise: AudioBuffer,
  out: AudioNode
) {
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

  const asked = new Map<AudioParam, number>();
  const glide = (p: AudioParam, v: number, at: number, tau: number) => {
    const was = asked.get(p);
    if (
      was !== undefined &&
      Math.abs(v - was) <= 0.01 * Math.abs(was) &&
      (v === 0) === (was === 0)
    )
      return;
    asked.set(p, v);
    p.setTargetAtTime(v, at, tau);
  };
  const set = (
    l: Layer,
    g: number,
    hz: number | null,
    at: number,
    tau: number
  ) => {
    glide(l.gain.gain, g, at, tau);
    if (l.moving && hz !== null) glide(l.moving.frequency, hz, at, tau);
  };

  return {
    steer(v: Levels, at: number) {
      set(swell, v.swell, v.swellHz, at, BED.swell.glide);
      set(wash, v.wash, v.washHz, at, BED.wash.glide);
      set(hiss, v.hiss, null, at, BED.hiss.glide);
      set(wind, v.wind, v.windHz, at, BED.wind.glide);
      set(rig, v.rig, v.rigHz, at, BED.rig.glide);
      set(surf, v.surf, v.surfHz, at, BED.surf.glide);
      set(gale, v.gale, v.galeHz, at, BED.gale.glide);
      set(rain, v.rain, null, at, BED.rain.glide);
      set(strain, v.strain, null, at, BED.strain.glide);
      glide(presence.gain, v.presence, at, BED_OUT.presenceGlide);
      glide(open.frequency, v.open, at, BED_OUT.openGlide);
    },
  };
}
