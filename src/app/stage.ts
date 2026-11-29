import { WebGPUCoordinateSystem, WebGPURenderer } from 'three/webgpu';
import type { Anchor } from '../planet/lattice.ts';
import { seedOf } from '../planet/seeds.ts';
import { MEAN, SWING, type Weather } from '../planet/sky/weather.ts';
import { SEED, createWorld, type World } from '../planet/world.ts';
import type { Vec3 } from '../math/sphere.ts';
import { createFrame, type FrameOptions } from '../render/frame.ts';
import { loaded } from '../render/load.ts';
import type { Snapshot } from '../render/snapshot.ts';
import { FLEET_SIZE } from '../sim/tuning.ts';
import { onResize, uiLayer, viewport } from '../ui/base/page.ts';
import { createMeter } from './frame-meter.ts';
import { pageHost, stopwatch, type Frames } from '../ui/base/frames.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';

export interface Setup {
  seed: number;
  name: string;
  mean: Weather;
  swing: Weather;
  hours: number;
  drawing: FrameOptions;
  meter: boolean;
}

export interface Stage {
  world: World;
  name: string;
  start: { at: Vec3; bearing: number };
  canvas: HTMLElement;
  anchors: readonly Anchor[];
  ready: Promise<number>;
  stats(on: boolean): void;
  draw(
    next: (dt: number) => Snapshot | null,
    drawn?: (canvas: HTMLCanvasElement) => void
  ): void;
}

export interface Staging {
  readonly next: (dt: number) => Snapshot | null;
  readonly drawn: (canvas: HTMLCanvasElement) => void;
  readonly first: boolean;
}

export type StageEvent =
  | {
      readonly type: 'Draw';
      readonly next: (dt: number) => Snapshot | null;
      readonly drawn: (canvas: HTMLCanvasElement) => void;
    }
  | { readonly type: 'Drawn' };

export const unstaged: Staging = {
  next: () => null,
  drawn: () => undefined,
  first: true,
};

export function staged(s: Staging, e: StageEvent | Clocked): Staging {
  switch (e.type) {
    case 'Draw':
      return { ...s, next: e.next, drawn: e.drawn };
    case 'Drawn':
      return s.first ? { ...s, first: false } : s;
    default:
      return s;
  }
}

const NAME = String(SEED);

export const RELEASE: Setup = {
  seed: seedOf(NAME),
  name: NAME,
  mean: MEAN,
  swing: SWING,
  hours: 16.3,
  drawing: {
    sea: 'water',
    fleet: FLEET_SIZE.most,
    lod: null,
    cloth: true,
    bolt: false,
  },
  meter: false,
};

export async function createStage(
  setup: Setup,
  frames: Frames
): Promise<Stage> {
  const meterEl = document.getElementById('meter')!;
  const refuse = (text: string, reason: string) => {
    meterEl.hidden = false;
    meterEl.textContent = text;
    return new Error(reason);
  };
  if (!navigator.gpu) throw refuse('no WebGPU', 'WebGPU unavailable');
  const renderer = new WebGPURenderer({
    antialias: false,
    trackTimestamp: true,
  });
  document.body.appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.coordinateSystem !== WebGPUCoordinateSystem)
    throw refuse('no WebGPU', 'WebGPU unavailable: three fell back to WebGL');
  loaded('gpu', pageHost.now);

  const world = createWorld(setup.seed, setup.mean, setup.swing, setup.hours);
  loaded('world', pageHost.now);
  const frame = createFrame(
    renderer,
    world,
    setup.drawing,
    frames.next,
    pageHost.now
  );
  loaded('frame', pageHost.now);
  const meter = createMeter(renderer, meterEl, setup.meter);
  meter.show(setup.meter);

  const held = hold<Staging, StageEvent>(unstaged, staged, (was, s) => {
    if (was.first && !s.first) loaded('first frame', pageHost.now);
  });
  void frame.ready.then((ms) => {
    console.info(`ground baked in ${ms.toFixed(0)} ms`);
    uiLayer();
    const fit = () => frame.resize(viewport().w, viewport().h);
    fit();
    onResize(fit);
    frames.each((dt) => {
      const whole = stopwatch(),
        snapshot = held.state.next(dt);
      if (!snapshot) return;
      const rendering = stopwatch();
      frame.render(snapshot, dt);
      const rendered = rendering();
      held.state.drawn(renderer.domElement);
      meter.sample(whole(), rendered);
      if (held.state.first) held.send({ type: 'Drawn' });
    });
    frames.drive(renderer);
  });

  return {
    world,
    name: setup.name,
    start: world.planet.start,
    canvas: renderer.domElement,
    anchors: frame.anchors,
    ready: frame.ready,
    stats: (on) => meter.show(setup.meter || on),
    draw: (next, drawn = () => undefined) =>
      held.send({ type: 'Draw', next, drawn }),
  };
}
