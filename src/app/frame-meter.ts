import {
  Frustum,
  InspectorBase,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Scene,
  type Camera,
  type Object3D,
  type RenderTarget,
  type WebGPURenderer,
} from 'three/webgpu';
import { now } from '../ui/base/clock.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';

interface Tally {
  draws: number;
  tris: number;
  runs: number;
}

interface Open {
  label: string;
  scene: Object3D;
  camera: Camera;
  draws: number;
  tris: number;
  inner: number;
  innerTris: number;
}

class Passes extends InspectorBase {
  readonly passes = new Map<string, Tally>();
  readonly objects = new Map<string, Tally>();
  private readonly stack: Open[] = [];
  private readonly frustum = new Frustum();
  private readonly m = new Matrix4();
  private readonly info: WebGPURenderer['info'];
  constructor(info: WebGPURenderer['info']) {
    super();
    this.info = info;
  }

  override beginRender(
    _uid: string,
    scene: Scene,
    camera: Camera,
    target: RenderTarget | null
  ) {
    const size = target ? `${target.width}×${target.height}` : 'screen';
    const { drawCalls: draws, triangles: tris } = this.info.render;
    this.stack.push({
      label: `${scene.name || scene.type} ${size}`,
      scene,
      camera,
      draws,
      tris,
      inner: 0,
      innerTris: 0,
    });
  }

  override finishRender() {
    const p = this.stack.pop();
    if (!p) return;
    const draws = this.info.render.drawCalls - p.draws,
      tris = this.info.render.triangles - p.tris;
    add(this.passes, p.label, draws - p.inner, tris - p.innerTris);
    if (p.scene instanceof Scene)
      this.contents(p.scene, p.camera, p.label.split(' ')[0]);
    const outer = this.stack[this.stack.length - 1];
    if (outer) {
      outer.inner += draws;
      outer.innerTris += tris;
    }
  }

  private contents(scene: Scene, camera: Camera, pass: string) {
    this.frustum.setFromProjectionMatrix(
      this.m.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse
      )
    );
    scene.traverseVisible((o) => {
      if (
        !(o instanceof Mesh) ||
        (o.frustumCulled && !this.frustum.intersectsObject(o))
      )
        return;
      const g = o.geometry,
        n =
          o instanceof InstancedMesh
            ? o.count
            : g instanceof InstancedBufferGeometry
              ? g.instanceCount
              : 1;
      const count = Math.min(
        g.index ? g.index.count : g.getAttribute('position').count,
        g.drawRange.count
      );
      if (n > 0)
        add(this.objects, `${pass}/${o.name || o.type}`, 1, (n * count) / 3);
    });
  }
}

function add(
  map: Map<string, Tally>,
  key: string,
  draws: number,
  tris: number
) {
  const t = map.get(key) ?? { draws: 0, tris: 0, runs: 0 };
  t.draws += draws;
  t.tris += tris;
  t.runs++;
  map.set(key, t);
}

const lines = (map: Map<string, Tally>, frames: number) =>
  [...map]
    .sort((a, b) => b[1].draws - a[1].draws)
    .map(
      ([k, t]) =>
        `${k}: ${(t.draws / frames).toFixed(1)} draws ${(t.tris / frames / 1000).toFixed(1)}k tri ${(t.runs / frames).toFixed(2)}×`
    )
    .join('\n');

const FPS = { good: 30, poor: 20 } as const;

function panel(
  fps: number,
  cpu: string,
  inRender: string,
  gpu: string | null,
  compute: string,
  draws: number,
  ktris: number,
  passes: number
) {
  const tone = fps >= FPS.good ? 'good' : fps >= FPS.poor ? 'fair' : 'poor';
  const row = (label: string, value: string, note = '') =>
    `<div><span>${label}</span><b>${value}</b><i>${note}</i></div>`;
  return (
    `<div class="fps ${tone}"><b>${fps}</b> fps</div>` +
    row('CPU', `${cpu} ms`, `render ${inRender} ms`) +
    row(
      'GPU',
      gpu === null ? 'n/a' : `${gpu} ms`,
      gpu === null ? '' : `+ ${compute} ms compute`
    ) +
    row('Draws', `${draws}`, `${passes} passes`) +
    row('Triangles', `${ktris}k`)
  );
}

export interface Tallies {
  readonly frames: number;
  readonly cpu: number;
  readonly inRender: number;
  readonly draws: number;
  readonly tris: number;
  readonly renders: number;
  readonly read: number;
  readonly render: number;
  readonly computed: number;
  readonly compute: number;
}

export interface Report extends Tallies {
  readonly fps: number;
}

export interface Metering {
  readonly gpu: boolean;
  readonly shown: boolean;
  readonly tally: Tallies;
  readonly last: number;
  readonly reading: boolean;
  readonly asked: { readonly compute: boolean } | null;
  readonly report: Report | null;
}

export type MeterEvent =
  | {
      readonly type: 'Sample';
      readonly cpu: number;
      readonly inRender: number;
      readonly draws: number;
      readonly tris: number;
      readonly renders: number;
      readonly compute: boolean;
      readonly at: number;
    }
  | {
      readonly type: 'Read';
      readonly render: number | null;
      readonly compute: number | null;
    }
  | { readonly type: 'Unread' }
  | { readonly type: 'Show'; readonly on: boolean };

const EMPTY: Tallies = {
  frames: 0,
  cpu: 0,
  inRender: 0,
  draws: 0,
  tris: 0,
  renders: 0,
  read: 0,
  render: 0,
  computed: 0,
  compute: 0,
};

export const unmetered = (gpu: boolean, at: number): Metering => ({
  gpu,
  shown: false,
  tally: EMPTY,
  last: at,
  reading: false,
  asked: null,
  report: null,
});

const REPORT_MS = 1000;

function sampled(
  s: Metering,
  e: Extract<MeterEvent, { type: 'Sample' }>
): Metering {
  const t = s.tally,
    tally = {
      ...t,
      frames: t.frames + 1,
      cpu: t.cpu + e.cpu,
      inRender: t.inRender + e.inRender,
      draws: t.draws + e.draws,
      tris: t.tris + e.tris,
      renders: t.renders + e.renders,
    },
    asking = s.gpu && !s.reading,
    asked = asking ? { compute: e.compute } : s.asked,
    reading = s.reading || asking;
  if (e.at - s.last < REPORT_MS) return { ...s, tally, asked, reading };
  return {
    ...s,
    asked,
    reading,
    tally: EMPTY,
    last: e.at,
    report: {
      ...tally,
      fps: Math.round((tally.frames * 1000) / (e.at - s.last)),
    },
  };
}

export function metered(s: Metering, e: MeterEvent | Clocked): Metering {
  switch (e.type) {
    case 'Sample':
      return sampled(s, e);
    case 'Read': {
      const t = s.tally,
        tally = {
          ...t,
          render: t.render + (e.render ?? 0),
          read: t.read + 1,
          ...(e.compute !== null && {
            compute: t.compute + e.compute,
            computed: t.computed + 1,
          }),
        };
      return { ...s, reading: false, tally };
    }
    case 'Unread':
      return { ...s, reading: false };
    case 'Show':
      return e.on === s.shown ? s : { ...s, shown: e.on };
    default:
      return s;
  }
}

export interface Meter {
  sample(cpuMs: number, renderMs: number): void;
  show(on: boolean): void;
}

export function createMeter(
  renderer: WebGPURenderer,
  el: HTMLElement,
  split: boolean
): Meter {
  const gpu = renderer.hasFeature('timestamp-query');
  const info = renderer.info;
  const passes = new Passes(info);
  if (split) renderer.inspector = passes;

  const readGPU = (withCompute: boolean) =>
    Promise.all([
      renderer.resolveTimestampsAsync('render'),
      renderer.resolveTimestampsAsync('compute'),
    ]).then(
      ([r, c]) =>
        held.send({
          type: 'Read',
          render: r ?? 0,
          compute: withCompute ? (c ?? 0) : null,
        }),
      () => held.send({ type: 'Unread' })
    );

  const report = (s: Metering, r: Report) => {
    const f = (n: number, of: number) => (of > 0 ? (n / of).toFixed(1) : '–');
    const d = Math.round(r.draws / r.frames),
      k = Math.round(r.tris / r.frames / 1000),
      p = Math.round(r.renders / r.frames);
    el.dataset.line =
      `${r.fps}  cpu ${f(r.cpu, r.frames)} (${f(r.inRender, r.frames)})` +
      (gpu
        ? `  gpu ${f(r.render, r.read)} + ${f(r.compute, r.computed)}`
        : '  gpu –') +
      `  ${d} draws ${k}k tri ${p} passes`;
    if (s.shown)
      el.innerHTML = panel(
        r.fps,
        f(r.cpu, r.frames),
        f(r.inRender, r.frames),
        gpu ? f(r.render, r.read) : null,
        f(r.compute, r.computed),
        d,
        k,
        p
      );
    if (split) {
      el.dataset.passes = lines(passes.passes, r.frames);
      el.dataset.objects = lines(passes.objects, r.frames);
    }
    passes.passes.clear();
    passes.objects.clear();
  };

  const held = hold<Metering, MeterEvent>(
    unmetered(gpu, now()),
    metered,
    (was, s) => {
      if (s.asked !== was.asked && s.asked) void readGPU(s.asked.compute);
      if (s.report !== was.report && s.report) report(s, s.report);
      if (s.shown !== was.shown) {
        el.hidden = !s.shown;
        if (!s.shown) el.innerHTML = '';
      }
    }
  );

  return {
    sample(cpuMs, renderMs) {
      held.send({
        type: 'Sample',
        cpu: cpuMs,
        inRender: renderMs,
        draws: info.render.drawCalls,
        tris: info.render.triangles,
        renders: info.render.frameCalls,
        compute: info.compute.frameCalls > 0,
        at: now(),
      });
    },
    show: (on) => held.send({ type: 'Show', on }),
  };
}
