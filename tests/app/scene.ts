import { page } from '../ui/base/installed.ts';
import assert from 'node:assert/strict';
import { clean, onFrame, quiet, seen, tap, taps } from '../ui/base/drive.ts';
import type { CanvasElement } from '../ui/base/dom.ts';
import type { Audio } from '../../src/audio/audio.ts';
import type { Begun } from '../../src/app/launch.ts';
import { runLobby } from '../../src/app/lobby-scene.ts';
import { saveQueue } from '../../src/app/save.ts';
import { planetSeed } from '../../src/career/fit.ts';
import type { CareerState } from '../../src/career/state.ts';
import { memoryStore } from '../../tools/app/memory-store.ts';
import { createNewCareerService } from '../../src/app/new-career-service.ts';
import { createPlayService } from '../../src/app/play-service.ts';
import type { Services } from '../../src/app/services.ts';
import { createSettings } from '../../src/app/settings-store.ts';
import type { Stage } from '../../src/app/stage.ts';
import { CASCADES } from '../../src/planet/sea/cascades.ts';
import { FREQUENCY, anchors, icosphere } from '../../src/planet/lattice.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import { MEAN, SWING } from '../../src/planet/sky/weather.ts';
import { createWorld } from '../../src/planet/world.ts';
import { charted } from '../../src/play/chart-answer.ts';
import {
  depthAnswer,
  type DepthAsk,
  type Measured,
} from '../../src/play/depths-answer.ts';
import type { Snapshot } from '../../src/render/snapshot.ts';

type Answer = (asked: never) => { reply: unknown };

class StandInWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  answer: Answer;
  waters: Measured | null = null;
  constructor(url: URL) {
    const name = String(url);
    if (name.includes('depths-worker'))
      this.answer = ((asked: DepthAsk) => {
        const answered = depthAnswer(this.waters, asked);
        this.waters = answered.waters;
        return answered;
      }) as Answer;
    else if (name.includes('chart-worker'))
      this.answer = ((asked: { name: string }) =>
        charted(asked.name)) as Answer;
    else throw new Error(`no stand-in for the worker ${name}`);
  }
  postMessage(asked: never) {
    setImmediate(() => this.onmessage?.({ data: this.answer(asked).reply }));
  }
  terminate() {}
}

Object.assign(globalThis, { Worker: StandInWorker });

export type Heard = string[];

export function recordingAudio(heard: Heard): Audio {
  return {
    update: () => undefined,
    tap: (screen) => void heard.push(`tap ${screen}`),
    sample: () => void heard.push('sample'),
    cue: (cue) => void heard.push(`cue ${cue}`),
    level: (v) => void heard.push(`level ${v}`),
  };
}

export interface Shown {
  stage: Stage;
  drawn: Snapshot[];
  stats: boolean[];
  bake(): void;
}

export function standInStage(planet: string, seed = seedOf(planet)): Shown {
  const world = createWorld(seed, MEAN, SWING, 16.3);
  const canvas = page.document.createElement('canvas') as CanvasElement;
  page.document.body.append(canvas);
  let bake = () => undefined as void;
  const ready = new Promise<number>((done) => {
    bake = () => done(0);
  });
  const drawn: Snapshot[] = [],
    stats: boolean[] = [];
  let next: ((dt: number) => Snapshot | null) | null = null,
    after: ((canvas: HTMLCanvasElement) => void) | null = null;
  onFrame((ms) => {
    const scene = next?.(Math.min(ms / 1000, 0.1)) ?? null;
    if (!scene) return;
    drawn.push(scene);
    after?.(canvas as unknown as HTMLCanvasElement);
  });
  const stage: Stage = {
    world,
    name: planet,
    start: world.planet.start,
    canvas: canvas as unknown as HTMLElement,
    anchors: anchors(icosphere(FREQUENCY), world.wind, CASCADES[0]),
    ready,
    stats: (on) => void stats.push(on),
    draw(step, then) {
      next = step;
      after = then ?? null;
    },
  };
  return { stage, drawn, stats, bake: () => bake() };
}

export type Scene = Omit<Shown, 'stage'> & { services: Services; heard: Heard };

export async function sceneOn(
  planet: string,
  o: { two: boolean; kept: boolean; baked?: boolean }
): Promise<Scene> {
  const { stage, drawn, stats, bake } = standInStage(planet);
  const heard: Heard = [];
  const settings = createSettings(localStorage);
  const play = await createPlayService(
    stage,
    o.two,
    o.kept ? settings.get : undefined
  );
  const services: Services = {
    stage,
    play,
    audio: recordingAudio(heard),
    settings,
    newCareer: createNewCareerService(() => 'rolled'),
  };
  if (o.baked ?? true) bake();
  return { services, heard, drawn, stats, bake };
}

export async function lobbyOn(
  career: CareerState,
  o: { settle?: boolean } = {}
) {
  const scene = await sceneOn(planetSeed(career), { two: true, kept: true });
  const raced: string[] = [],
    racers: CareerState[] = [],
    started: Begun[] = [];
  const lobby = runLobby(scene.services, career, {
    queue: saveQueue(memoryStore()),
    ready: async () => undefined,
    racing: (state) => {
      raced.push(state.phase);
      racers.push(state);
    },
    started: (b) => void started.push(b),
  });
  if (o.settle ?? true) {
    await quiet();
    await lobby.settled;
    await quiet();
  }
  return { scene, lobby, raced, racers, started };
}

export async function shut(): Promise<string> {
  const way = taps().includes('close')
    ? 'close'
    : taps().includes('back')
      ? 'back'
      : null;
  if (!way) return 'none';
  await tap(way);
  return way;
}

export async function home(journal: string[]) {
  for (let i = 0; i < 6 && (await shut()) !== 'none'; i++) await quiet();
  await quiet();
  journal.push(seen('home'));
  assert.deepEqual(clean(), []);
}
