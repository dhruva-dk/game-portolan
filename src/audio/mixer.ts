import { MIXER } from './tuning.ts';
import { clamp } from '../math/scalar.ts';
import { db } from './dsp.ts';
import type { Bus } from './tuning.ts';
import type { Heard } from './space.ts';
import { claim, clear, pool, type Pool } from './voices.ts';

const FLOOR_HZ = 40;
const FLOOR_Q = 0.6;
const GLUE_THRESHOLD = 14;
const GLUE_KNEE = 8;
const GLUE_ATTACK = 0.012;
const GLUE_RELEASE = 0.28;
const LIMIT_THRESHOLD = 4;
const LIMIT_RATIO = 20;
const LIMIT_ATTACK = 0.001;
const LIMIT_RELEASE = 0.1;
const BED_DUCK = 9;
const WORLD_DUCK = 5;
const AIR_HZ = 16000;
const LEVEL_GLIDE = 0.05;
const DUCK_IN = 0.012;
const DUCK_HOLD = 0.18;
const DUCK_OUT = 0.45;

const CEILING = db(MIXER.ceiling);

interface Slot {
  air: BiquadFilterNode;
  pan: StereoPannerNode;
  gain: GainNode;
  bus: Bus | null;
  src: AudioBufferSourceNode | null;
}

export interface Mixer {
  readonly ctx: BaseAudioContext;
  readonly bed: GainNode;
  readonly level: GainNode;
  readonly buses: Record<Bus, GainNode>;
  readonly ducks: readonly (readonly [GainNode, number])[];
  readonly slots: Slot[];
  readonly voices: Pool;
  was: number;
}

export function createMixer(ctx: BaseAudioContext): Mixer {
  const level = new GainNode(ctx, { gain: 1 });
  const floor = new BiquadFilterNode(ctx, {
    type: 'highpass',
    frequency: FLOOR_HZ,
    Q: FLOOR_Q,
  });
  const glue = new DynamicsCompressorNode(ctx, {
    threshold: -GLUE_THRESHOLD,
    knee: GLUE_KNEE,
    ratio: 2,
    attack: GLUE_ATTACK,
    release: GLUE_RELEASE,
  });
  const limit = new DynamicsCompressorNode(ctx, {
    threshold: -LIMIT_THRESHOLD,
    knee: 0,
    ratio: LIMIT_RATIO,
    attack: LIMIT_ATTACK,
    release: LIMIT_RELEASE,
  });
  const ceiling = new GainNode(ctx, { gain: CEILING * db(-1) });
  level
    .connect(floor)
    .connect(glue)
    .connect(limit)
    .connect(ceiling)
    .connect(ctx.destination);

  const bus = (d: number) => new GainNode(ctx, { gain: db(d) });
  const bedDuck = new GainNode(ctx),
    worldDuck = new GainNode(ctx);
  const ducks = [
    [bedDuck, db(-BED_DUCK)],
    [worldDuck, db(-WORLD_DUCK)],
  ] as const;
  const buses = {
    bed: bus(MIXER.bus.bed),
    world: bus(MIXER.bus.world),
    own: bus(MIXER.bus.own),
    ui: bus(MIXER.bus.ui),
  };
  buses.bed.connect(bedDuck).connect(level);
  buses.world.connect(worldDuck).connect(level);
  buses.own.connect(level);
  buses.ui.connect(level);

  const slots: Slot[] = Array.from({ length: MIXER.voices }, () => {
    const air = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: AIR_HZ,
      Q: 0.5,
    });
    const pan = new StereoPannerNode(ctx);
    const gain = new GainNode(ctx, { gain: 0 });
    air.connect(pan).connect(gain);
    return { air, pan, gain, bus: null, src: null };
  });
  return {
    ctx,
    bed: buses.bed,
    level,
    buses,
    ducks,
    slots,
    voices: pool(),
    was: 1,
  };
}

export function mixerLevel(m: Mixer, v: number, at: number): void {
  const g = clamp(v) ** 2 * db(MIXER.gain);
  if (g === m.was) return;
  m.was = g;
  m.level.gain.setTargetAtTime(g, at, LEVEL_GLIDE);
}

export function mixerPlay(
  m: Mixer,
  buffer: AudioBuffer,
  b: Bus,
  heard: Heard,
  gain: number,
  rate: number,
  priority: number,
  at: number
): boolean {
  const when = at + heard.delay,
    slot = claim(m.voices, at, priority, when, when + buffer.duration / rate);
  if (slot < 0) return false;
  const s = m.slots[slot];
  if (s.src) {
    s.src.stop(at);
    s.src.disconnect();
  }
  if (s.bus !== b) {
    if (s.bus) s.gain.disconnect();
    s.gain.connect(m.buses[b]);
    s.bus = b;
  }
  const src = new AudioBufferSourceNode(m.ctx, { buffer, playbackRate: rate });
  src.connect(s.air);
  s.air.frequency.setValueAtTime(heard.cutoff, when);
  s.pan.pan.setValueAtTime(heard.pan, when);
  s.gain.gain.setValueAtTime(heard.gain * gain, when);
  src.start(when);
  s.src = src;
  return true;
}

export function mixerDuck(m: Mixer, at: number): void {
  for (const [g, depth] of m.ducks) {
    g.gain.cancelScheduledValues(at);
    g.gain.setTargetAtTime(depth, at, DUCK_IN);
    g.gain.setTargetAtTime(1, at + DUCK_HOLD, DUCK_OUT);
  }
}

export function mixerHush(m: Mixer, at: number): void {
  for (const s of m.slots) {
    s.src?.stop(at);
    s.src = null;
  }
  clear(m.voices);
}
