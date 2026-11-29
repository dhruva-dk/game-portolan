import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEngine,
  engineAsked,
  enginePlay,
  engineTap,
  engineTook,
  engineUpdate,
} from '../../src/audio/audio.ts';
import {
  createMixer,
  mixerHush,
  mixerLevel,
  mixerPlay,
} from '../../src/audio/mixer.ts';
import { close, heard } from '../../src/audio/space.ts';
import { DEEDS, type Happening } from '../../src/audio/cues.ts';
import { listened, listeningOf, type Hearing } from '../../src/audio/listen.ts';
import type { Moment } from '../../src/play/deed.ts';
import type { Kit, Screen, Status } from '../../src/play/status.ts';
import type {
  BallDraw,
  ShipDraw,
  Snapshot,
} from '../../src/render/snapshot.ts';
import { KINDS } from '../../src/sim/gun-kinds.ts';
import { MIXER } from '../../src/audio/tuning.ts';
import { R, normalize, scale, type Vec3 } from '../../src/math/sphere.ts';

const log: string[] = [];
let ids = 0;

const param = (owner: number, name: string) => ({
  value: 0,
  setTargetAtTime: (v: number, at: number, tau: number) =>
    log.push(`${owner}.${name} glide ${v} ${at} ${tau}`),
  setValueAtTime: (v: number, at: number) =>
    log.push(`${owner}.${name} set ${v} ${at}`),
  cancelScheduledValues: (at: number) =>
    log.push(`${owner}.${name} cancel ${at}`),
});

class FakeBuffer {
  readonly id = ++ids;
  readonly channels: Float32Array[];
  readonly length: number;
  readonly sampleRate: number;
  constructor(count: number, length: number, sampleRate: number) {
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from(
      { length: count },
      () => new Float32Array(length)
    );
  }
  get duration(): number {
    return this.length / this.sampleRate;
  }
  getChannelData(c: number): Float32Array {
    return this.channels[c];
  }
  copyToChannel(x: Float32Array, c: number): void {
    this.channels[c].set(x);
  }
  toJSON(): string {
    return `buffer ${this.id}`;
  }
}

class FakeNode {
  readonly id = ++ids;
  constructor(_ctx: unknown, options: object = {}) {
    log.push(`${this.constructor.name} ${this.id} ${JSON.stringify(options)}`);
  }
  connect<T extends FakeNode>(to: T): T {
    log.push(`${this.id} -> ${to.id}`);
    return to;
  }
  disconnect(): void {
    log.push(`${this.id} cut`);
  }
}
class GainNode extends FakeNode {
  gain = param(this.id, 'gain');
}
class BiquadFilterNode extends FakeNode {
  frequency = param(this.id, 'frequency');
  Q = param(this.id, 'Q');
}
class DynamicsCompressorNode extends FakeNode {}
class StereoPannerNode extends FakeNode {
  pan = param(this.id, 'pan');
}
class AudioBufferSourceNode extends FakeNode {
  start(when = 0, offset = 0): void {
    log.push(`${this.id} start ${when} ${offset}`);
  }
  stop(when = 0): void {
    log.push(`${this.id} stop ${when}`);
  }
}
Object.assign(globalThis, {
  GainNode,
  BiquadFilterNode,
  DynamicsCompressorNode,
  StereoPannerNode,
  AudioBufferSourceNode,
});

const fakeContext = () => ({
  sampleRate: 8000,
  currentTime: 0,
  destination: new FakeNode(null),
  createBuffer: (count: number, length: number, rate: number) =>
    new FakeBuffer(count, length, rate),
});

const hash = (lines: readonly string[]): string => {
  let h = 0x811c9dc5;
  for (const line of lines)
    for (let i = 0; i < line.length; i++)
      h = Math.imul(h ^ line.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
};

const DT = 1 / 30;
const home: Vec3 = normalize([0.1, 0.05, 1]);

function screenAt(f: number): Screen {
  if (f < 10) return 'lobby';
  if (f < 40) return 'match';
  if (f < 45) return 'settings';
  if (f < 90) return 'match';
  if (f < 100) return 'sinking';
  if (f < 110) return 'sunk';
  if (f < 130) return 'spectate';
  if (f < 140) return 'settings';
  return 'match';
}

function momentsAt(f: number): Moment[] {
  if (f % 6 !== 3) return [];
  return DEEDS.flatMap((kind, k): Moment[] => {
    if ((k + f) % 3 !== 0) return [];
    const base = {
      seq: f * 20 + k,
      time: f * DT,
      at: home,
      ship: (k + Math.floor(f / 6)) % 2,
    };
    const gun = KINDS[(f + k) % KINDS.length];
    const deed = ((): Happening => {
      switch (kind) {
        case 'fired':
        case 'winding':
        case 'reloading':
        case 'reloaded':
          return { ...base, kind, gun };
        case 'fell':
          return { ...base, kind, land: f % 4 === 0 };
        case 'struck':
          return {
            ...base,
            kind,
            by: 1,
            shield: f % 2,
            hull: 10,
            broke: f % 5 === 0,
            ram: f % 7 === 0,
          };
        case 'sank':
          return { ...base, kind, by: null };
        case 'took':
          return { ...base, kind, heal: 'common', slot: 1 };
        case 'mended':
          return { ...base, kind, heal: 'rare' };
        case 'gust':
          return { ...base, kind };
      }
    })();
    return [{ ...deed, seen: null, bearing: 0, meters: 0, whence: null }];
  });
}

function hearingAt(f: number): Hearing {
  const t = f * DT;
  const at = normalize([0.1 + 0.4 * Math.sin(t / 2), 0.05, 1]);
  const lift = R + 0.6 * Math.sin(t * 3);
  const tilt = 0.2 * Math.sin(t * 2);
  const own: ShipDraw = {
    id: 0,
    pose: {
      position: scale(at, lift),
      forward: normalize([1, 0, -at[0]]),
      up: normalize([at[0], at[1] + tilt, at[2]]),
    },
    look: { paint: [1, 0, 0], sail: [1, 1, 1], pattern: 'plain', emblem: 0 },
    velocity: [4 + 3 * Math.sin(t), 1, 0],
    afloat: f < 95 || f > 112,
    gun: null,
    wear: 0,
  };
  const eye: Vec3 = [at[0] * (R + 8) - 20, at[1] * (R + 8), at[2] * (R + 8)];
  const balls: BallDraw[] = [1, 4, 4.3].map((when) => ({
    at: [eye[0] + 5, eye[1] + 136 * (t - when), eye[2]],
    way: [0, 136, 0],
    gun: 'cannon',
    to: home,
  }));
  const generation = f < 120 ? 1 : 2;
  const seq = f < 120 ? f : f - 120;
  const sea: Snapshot['sea'] =
    f === 70
      ? undefined
      : {
          generation,
          owner: [],
          seq,
          changes:
            f % 7 === 0
              ? [
                  { seq, time: t, kind: 'claim', ship: 0, cells: [], loop: 0 },
                  { seq, time: t, kind: 'claim', ship: 1, cells: [], loop: 0 },
                  { seq, time: t, kind: 'paint', ship: 0, cells: [] },
                ]
              : [],
          colors: [],
        };
  const scene: Snapshot = {
    eye: { kind: 'air', position: eye, orientation: [0, 0, 0, 1], fov: 50 },
    clock: t,
    storm: { center: home, radius: 1, closing: false },
    ships: [own],
    own: f > 150 && f < 160 ? null : 0,
    balls,
    loot: [],
    blasts: [],
    sea,
  };
  const status: Status & Kit = {
    at,
    heading: [1, 0, 0],
    facing: [1, 0, 0],
    arriving: Math.max(0, 1 - f / 20),
    top: f % 50 === 0 ? 0 : 16,
    hull: 100 - (f % 90),
    hullMax: f === 33 ? 0 : 100,
    shield: 30,
    shieldMax: 50,
    refilling: false,
    gun: { kind: 'cannon', rounds: 8, ready: 1, charge: null, locked: false },
    afloat: 2,
    sea: 0,
    sunk: false,
    storm: 30,
    closing: (f >= 30 && f < 50) || (f >= 125 && f < 135) || f >= 170,
    final: false,
    eye: { center: home, radius: 0.2 + f / 400 },
    next: null,
    outside: 0,
    cut: false,
    crate: null,
    reticle: null,
    moments: momentsAt(f),
    race: null,
    heals: [null, null, null],
    using: f % 23 < 5 ? { slot: f % 3, done: 0 } : null,
    gust: 1,
    blowing: f % 40 > 30,
  };
  return {
    scene,
    status,
    screen: screenAt(f),
    map: (f >= 60 && f < 65) || f === 150 || f === 151,
  };
}

const ground = (p: Vec3): number => (p[0] > 0.3 ? 1 : -1);

test('listen frame by frame: the screens, the map, the generations, the closing, the slot in hand, the whistles, the heave, the roll and the coast it scans', () => {
  const lines: string[] = [];
  let now = listeningOf();
  for (let f = 0; f < 200; f++) {
    const heard = listened(now, hearingAt(f), f % 17 === 5 ? 0 : DT, ground);
    now = heard.now;
    lines.push(JSON.stringify(heard.calls), JSON.stringify(now.bed));
  }
  assert.equal(hash(lines), '233118a1');
});

test('the engine frame by frame: the takes it asks for, the deeds and calls it plays, the bed it steers, the voices it claims, the ducks and the levels it sets, and what it does while it cannot play', () => {
  log.length = 0;
  const ctx = fakeContext();
  const engine = createEngine(ctx as unknown as BaseAudioContext, ground);
  const takes = engineAsked(engine);
  log.push(`asked ${takes.map((t) => `${t.name}:${t.seed}`).join(' ')}`);
  for (const [i, t] of takes.entries())
    engineTook(engine, t.name, new Float32Array(40 + (i % 9) * 17).fill(i % 5));
  for (let f = 0; f < 200; f++) {
    const at = f * DT,
      h = hearingAt(f);
    engineUpdate(engine, h, 0.4 + 0.3 * Math.sin(f / 9), at, DT, f % 29 !== 13);
    if (f % 19 === 0) engineTap(engine, h.screen, h.scene.eye, at);
    if (f % 31 === 0)
      enginePlay(engine, { cue: 'ready', at: null, gain: 1 }, null, at);
    if (f % 41 === 0) mixerLevel(engine.mixer, f / 200, at);
  }
  assert.equal(hash(log), '893cddec');
});

test('a hush stops every voice at once and frees them all, so the next sound takes the first', () => {
  log.length = 0;
  const ctx = fakeContext();
  const m = createMixer(ctx as unknown as BaseAudioContext);
  const buffer = ctx.createBuffer(1, 800, ctx.sampleRate);
  const h = close(heard());
  const sound = () =>
    mixerPlay(m, buffer as unknown as AudioBuffer, 'ui', h, 1, 1, 0, 0);
  for (let i = 0; i < MIXER.voices; i++) assert.ok(sound());
  assert.ok(m.slots.every((s) => s.src !== null));
  log.length = 0;
  mixerHush(m, 0.05);
  assert.equal(log.length, MIXER.voices);
  assert.equal(new Set(log).size, MIXER.voices);
  assert.ok(log.every((line) => line.endsWith(' stop 0.05')));
  assert.ok(m.slots.every((s) => s.src === null));
  assert.ok(sound());
  assert.deepEqual(
    m.slots.map((s) => s.src !== null),
    m.slots.map((_, i) => i === 0)
  );
});
