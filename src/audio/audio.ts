import { NOISE } from './tuning.ts';
import { STRIDE, random } from '../math/random.ts';
import { R, type Vec3 } from '../math/sphere.ts';
import { NAMES, SOUNDS, type SoundName } from './bank.ts';
import type { Ask, Made } from './maker.ts';
import {
  bedSteer,
  createBed,
  levels,
  levelsOf,
  type BedGraph,
  type Levels,
} from './bed.ts';
import {
  CUES,
  CUE_NAMES,
  cueOf,
  soundOf,
  type Cue,
  type Happening,
} from './cues.ts';
import { db } from './dsp.ts';
import {
  listened,
  listeningOf,
  type Call,
  type Hearing,
  type Listening,
} from './listen.ts';
import {
  createMixer,
  mixerDuck,
  mixerLevel,
  mixerPlay,
  type Mixer,
} from './mixer.ts';
import { close, hear, heard, type Heard } from './space.ts';
import { LIFT } from '../play/deed.ts';
import type { Screen } from '../play/status.ts';

const VOICE_SEED = 0x5ea;
const PITCH_SPREAD = 0.06;

export interface Engine {
  readonly ctx: BaseAudioContext;
  readonly ground: (p: Vec3) => number;
  readonly mixer: Mixer;
  readonly r: () => number;
  readonly bed: BedGraph;
  readonly bank: Map<SoundName, AudioBuffer[]>;
  readonly queue: Ask['takes'];
  readonly deeds: Happening[];
  readonly calls: Call[];
  readonly lv: Levels;
  readonly h: Heard;
  heardTo: number;
  listening: Listening;
}

export function createEngine(
  ctx: BaseAudioContext,
  ground: (p: Vec3) => number
): Engine {
  const mixer = createMixer(ctx);
  const r = random(VOICE_SEED);
  const noise = ctx.createBuffer(
    2,
    Math.round(ctx.sampleRate * NOISE.seconds),
    ctx.sampleRate
  );
  for (let c = 0; c < 2; c++) {
    const x = noise.getChannelData(c);
    for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1;
  }
  const bed = createBed(ctx, noise, mixer.bed);
  const first = new Set<SoundName>(
    CUE_NAMES.filter((c) => CUES[c].bus === 'ui').map((c) =>
      soundOf(CUES[c], null)
    )
  );
  const queue = [
    ...NAMES.filter((n) => first.has(n)),
    ...NAMES.filter((n) => !first.has(n)),
  ].flatMap((name) =>
    Array.from({ length: SOUNDS[name].takes }, (_, i) => ({
      name,
      seed: 1 + i * STRIDE,
    }))
  );
  return {
    ctx,
    ground,
    mixer,
    r,
    bed,
    bank: new Map<SoundName, AudioBuffer[]>(),
    queue,
    deeds: [],
    calls: [],
    lv: levels(),
    h: heard(),
    heardTo: 0,
    listening: listeningOf(),
  };
}

export const engineAsked = (e: Engine): Ask['takes'] => e.queue.splice(0);

export function engineTook(
  e: Engine,
  name: SoundName,
  x: Float32Array<ArrayBuffer>
): void {
  const b = e.ctx.createBuffer(1, x.length, e.ctx.sampleRate);
  b.copyToChannel(x, 0);
  e.bank.set(name, [...(e.bank.get(name) ?? []), b]);
}

export function enginePlay(
  e: Engine,
  call: Call,
  eye: Hearing['scene']['eye'] | null,
  at: number
): void {
  const { r, h, mixer } = e;
  const c = CUES[call.cue],
    name = soundOf(c, call.gun ?? null),
    sound = SOUNDS[name],
    takes = e.bank.get(name);
  if (!takes?.length) return;
  if (c.bus === 'world' && call.at) {
    if (!eye || !hear(eye, call.at, sound.reach, h).audible) return;
  } else close(h);
  const gain = db(sound.level + c.level + (r() - 0.5) * 2) * call.gain;
  mixerPlay(
    mixer,
    takes[Math.floor(r() * takes.length)],
    c.bus,
    h,
    gain,
    1 + (r() - 0.5) * PITCH_SPREAD,
    sound.priority,
    at
  );
  if (call.cue === 'fire') mixerDuck(mixer, at);
}

export function engineUpdate(
  e: Engine,
  hearing: Hearing,
  level: number,
  at: number,
  dt: number,
  playing = true
): void {
  const { deeds, calls } = e;
  const { scene, status } = hearing;
  deeds.length = 0;
  calls.length = 0;
  for (const m of status.moments)
    if (m.seq > e.heardTo) {
      deeds.push(m);
      e.heardTo = m.seq;
    }
  for (const d of deeds) {
    const cue = cueOf(d, scene.own);
    const lift = R + LIFT[d.kind],
      gun = 'gun' in d ? d.gun : undefined;
    if (cue)
      calls.push({
        cue,
        at: [d.at[0] * lift, d.at[1] * lift, d.at[2] * lift],
        gain: 1,
        gun,
      });
  }
  const heardNow = listened(e.listening, hearing, dt, e.ground);
  e.listening = heardNow.now;
  calls.push(...heardNow.calls);
  if (!playing) return;
  mixerLevel(e.mixer, level, at);
  bedSteer(e.bed, levelsOf(heardNow.now.bed, e.lv), at);
  for (const call of calls) enginePlay(e, call, scene.eye, at);
}

export function engineTap(
  e: Engine,
  screen: Screen,
  eye: Hearing['scene']['eye'] | null,
  at: number
): void {
  if (screen !== 'match')
    enginePlay(e, { cue: 'tap', at: null, gain: 1 }, eye, at);
}

export interface Audio {
  update(hearing: Hearing, level: number, dt: number): void;
  tap(screen: Screen): void;
  sample(): void;
  cue(cue: Cue): void;
  level(v: number): void;
}

interface Ears {
  eye: Hearing['scene']['eye'] | null;
  hushed: boolean;
}

function woken(ears: Ears, ctx: AudioContext): void {
  if (!ears.hushed) {
    const hush = new AudioBufferSourceNode(ctx, {
      buffer: ctx.createBuffer(1, 1, ctx.sampleRate),
    });
    hush.connect(ctx.destination);
    hush.start();
    ears.hushed = true;
  }
  if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
}

function heardBy(
  ears: Ears,
  engine: Engine,
  ctx: AudioContext,
  hearing: Hearing,
  level: number,
  dt: number
): void {
  const running = ctx.state === 'running';
  ears.eye = hearing.scene.eye;
  engineUpdate(engine, hearing, level, ctx.currentTime, dt, running);
}

export function createAudio(ground: (p: Vec3) => number): Audio {
  const ctx = new AudioContext({ latencyHint: 'interactive' }),
    engine = createEngine(ctx, ground),
    rate = ctx.sampleRate;
  ctx.addEventListener('statechange', () =>
    console.info(`sound ${ctx.state} at ${rate} Hz`)
  );
  const maker = new Worker(new URL('./maker.ts', import.meta.url), {
    type: 'module',
  });
  maker.onmessage = (e: MessageEvent<Made>) =>
    engineTook(engine, e.data.name, e.data.x);
  const ask: Ask = { rate, takes: engineAsked(engine) };
  maker.postMessage(ask);
  const ears: Ears = { eye: null, hushed: false };
  const wake = () => woken(ears, ctx);
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
    addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  });

  return {
    update(hearing: Hearing, level: number, dt: number) {
      heardBy(ears, engine, ctx, hearing, level, dt);
    },
    tap(screen: Screen) {
      if (ctx.state === 'running')
        engineTap(engine, screen, ears.eye, ctx.currentTime);
    },
    sample() {
      if (ctx.state === 'running')
        enginePlay(
          engine,
          { cue: 'ready', at: null, gain: 1 },
          ears.eye,
          ctx.currentTime
        );
    },
    cue(cue: Cue) {
      if (ctx.state === 'running')
        enginePlay(
          engine,
          { cue, at: null, gain: 1 },
          ears.eye,
          ctx.currentTime
        );
    },
    level(v: number) {
      mixerLevel(engine.mixer, v, ctx.currentTime);
    },
  };
}
