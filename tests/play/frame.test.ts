import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BufferAttribute,
  Color,
  ConstNode,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Matrix3,
  Matrix4,
  Object3D,
  Quaternion,
  Texture,
  UniformNode,
  Vector2,
  Vector3,
  Vector4,
  type Material,
  type WebGPURenderer,
} from 'three/webgpu';
import { createFrame } from '../../src/render/frame.ts';
import { FLEET_SIZE } from '../../src/sim/tuning.ts';
import { made, playScript, world } from './script.ts';

class Quiet {
  onmessage = null;
  onerror = null;
  postMessage() {}
  terminate() {}
}
class Blank {
  getContext() {
    return null;
  }
}

const WIDE = 1180,
  HIGH = 820;

let h = 0x811c9dc5;
const reset = () => (h = 0x811c9dc5);
const word = (n: number) => {
  for (let k = 0; k < 4; k++)
    h = Math.imul(h ^ ((n >>> (8 * k)) & 255), 0x01000193) >>> 0;
};
const f64 = new Float64Array(1),
  u32 = new Uint32Array(f64.buffer);
const num = (x: number) => {
  f64[0] = x;
  word(u32[0]);
  word(u32[1]);
};
const text = (s: string) => {
  for (let i = 0; i < s.length; i++) word(s.charCodeAt(i));
  word(s.length);
};
const bytes = (a: ArrayBufferView) => {
  if (a.byteOffset % 4 === 0 && a.byteLength % 4 === 0) {
    const w = new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4);
    for (let i = 0; i < w.length; i++)
      h = Math.imul(h ^ w[i], 0x01000193) >>> 0;
  } else {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < b.length; i++)
      h = Math.imul(h ^ b[i], 0x01000193) >>> 0;
  }
  word(a.byteLength);
};
const hex = () => h.toString(16).padStart(8, '0');

type Buffer = BufferAttribute | InterleavedBuffer | Texture;
const made3 = {
  uniforms: [] as UniformNode<string, unknown>[],
  buffers: [] as Buffer[],
  consts: [] as ConstNode<string, unknown>[],
};
function hook<T extends object>(
  kind: { prototype: T },
  flag: string,
  list: { push(item: T): number }
) {
  Object.defineProperty(kind.prototype, flag, {
    configurable: true,
    get: () => false,
    set(this: T, v: unknown) {
      list.push(this);
      Object.defineProperty(this, flag, {
        value: v,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    },
  });
}

const value = (v: unknown): void => {
  if (v === null || v === undefined) return text('n');
  if (typeof v === 'number' || typeof v === 'boolean') return num(Number(v));
  if (typeof v === 'string') return text(v);
  if (v instanceof InterleavedBufferAttribute) return value(v.data);
  if (
    v instanceof Texture ||
    v instanceof BufferAttribute ||
    v instanceof InterleavedBuffer
  ) {
    text('ref');
    num(made3.buffers.indexOf(v));
    return;
  }
  if (v instanceof Matrix4 || v instanceof Matrix3) {
    for (const e of v.elements) num(e);
    return;
  }
  if (v instanceof Color) {
    num(v.r);
    num(v.g);
    num(v.b);
    return;
  }
  if (
    v instanceof Vector2 ||
    v instanceof Vector3 ||
    v instanceof Vector4 ||
    v instanceof Quaternion
  ) {
    for (const e of v.toArray()) num(e);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach(value);
    return;
  }
  if (ArrayBuffer.isView(v)) return bytes(v);
  text(`?${v.constructor.name}`);
};

const hashed = new WeakMap<object, number>();
const content = (b: Buffer) => {
  num(b.version);
  let data: unknown;
  if (b instanceof Texture) {
    const image: {
      width?: number;
      height?: number;
      depth?: number;
      data?: unknown;
    } = b.image ?? {};
    num(image.width ?? 0);
    num(image.height ?? 0);
    num(image.depth ?? 0);
    data = image.data;
  } else {
    num(b instanceof BufferAttribute ? b.itemSize : b.stride);
    num(b.count);
    data = b.array;
  }
  if (!ArrayBuffer.isView(data)) return text('none');
  if (hashed.get(b) === b.version) return;
  hashed.set(b, b.version);
  bytes(data);
};
const where = (a: BufferAttribute | InterleavedBufferAttribute | null) => {
  if (!a) return num(-2);
  const b = a instanceof InterleavedBufferAttribute ? a.data : a;
  num(made3.buffers.indexOf(b));
  num(a instanceof InterleavedBufferAttribute ? a.offset : 0);
  num(b.version);
};
interface Drawn {
  count?: number;
  instanceMatrix?: BufferAttribute;
  geometry?: {
    instanceCount?: number;
    drawRange: { start: number; count: number };
    index: BufferAttribute | null;
    attributes: Record<string, BufferAttribute | InterleavedBufferAttribute>;
  };
  material?: Material | Material[];
}

function frameHash(root: Object3D): string {
  root.updateMatrixWorld(true);
  reset();
  root.traverse((o) => {
    text(o.type);
    text(o.name);
    num(o.visible ? 1 : 0);
    num(o.renderOrder);
    num(o.frustumCulled ? 1 : 0);
    for (const e of o.matrixWorld.elements) num(e);
    const d = o as Object3D & Drawn;
    if (d.count !== undefined) num(d.count);
    if (d.instanceMatrix) where(d.instanceMatrix);
    const g = d.geometry;
    if (g) {
      num(g.instanceCount ?? -1);
      num(g.drawRange.start);
      num(g.drawRange.count === Infinity ? -1 : g.drawRange.count);
      where(g.index);
      for (const k of Object.keys(g.attributes)) {
        text(k);
        where(g.attributes[k]);
      }
    }
    for (const m of d.material ? [d.material].flat() : []) {
      text(m.type);
      num(m.visible ? 1 : 0);
      num(m.opacity);
      num(m.transparent ? 1 : 0);
      num(m.side);
      num(m.depthWrite ? 1 : 0);
    }
  });
  const objects = hex();
  reset();
  num(made3.uniforms.length);
  for (const u of made3.uniforms) value(u.value);
  const uniforms = hex();
  reset();
  num(made3.buffers.length);
  for (const b of made3.buffers) content(b);
  return `${objects} ${uniforms} ${hex()}`;
}

function drawScript() {
  Object.assign(globalThis, { Worker: Quiet, OffscreenCanvas: Blank });
  hook(UniformNode, 'isUniformNode', made3.uniforms);
  hook(BufferAttribute, 'isBufferAttribute', made3.buffers);
  hook(InterleavedBuffer, 'isInterleavedBuffer', made3.buffers);
  hook(Texture, 'isTexture', made3.buffers);
  hook(ConstNode, 'isConstNode', made3.consts);
  const calls: string[] = [];
  const answers: Record<string, (...args: never[]) => unknown> = {
    getDrawingBufferSize: (v: Vector2) => v.set(WIDE, HIGH),
    getSize: (v: Vector2) => v.set(WIDE, HIGH),
    getClearAlpha: () => 1,
  };
  const kept: Record<string, unknown> = {
    xr: { enabled: false },
    compute: () => calls.push('compute'),
    render: (scene: Object3D, camera: Object3D) =>
      calls.push(`render ${scene.name} ${camera.type}`),
  };
  const renderer = new Proxy(kept, {
    get: (target, key) => {
      if (typeof key !== 'string') return undefined;
      if (key in target) return target[key];
      if (key === 'then') return undefined;
      return (...args: never[]) => {
        calls.push(key);
        return answers[key]?.(...args);
      };
    },
    set: (target, key, v) => ((target[String(key)] = v), true),
  }) as unknown as WebGPURenderer;
  const probe = new Object3D();
  probe.name = 'probe';
  const frame = createFrame(
    renderer,
    world,
    {
      sea: 'water',
      fleet: FLEET_SIZE.most,
      lod: null,
      cloth: true,
      bolt: false,
      extras: () => [probe],
    },
    async () => undefined,
    () => 0
  );
  const game = made(),
    lines: string[] = [];
  playScript(
    game,
    (label) =>
      lines.push(`${label} ${frameHash(probe.parent!)} ${calls.join(',')}`),
    (dt) => {
      calls.length = 0;
      frame.render(game.snapshot(), dt);
    }
  );
  reset();
  for (const c of made3.consts) {
    text(c.nodeType ?? '');
    value(c.value);
  }
  const consts = `${made3.consts.length} ${hex()}`;
  reset();
  text(lines.join('\n'));
  return { consts, frames: hex() };
}

test('the scripted game drawn frame by frame lays out the same scene, uniforms, buffers and GPU calls, and its shaders the same constants', () => {
  assert.deepEqual(drawScript(), {
    consts: '294 f00a01c4',
    frames: '5e77a61c',
  });
});
