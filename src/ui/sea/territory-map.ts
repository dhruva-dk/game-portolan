import { linearToSrgb } from '../../math/color.ts';
import type { Sea } from '../../render/snapshot.ts';
import { cellOf } from '../../planet/cells.ts';
import { distance } from '../../math/sphere.ts';
import { outInto, type LayOnto, type Mutable, type Spot } from './disc.ts';

const SIDE = 176;
const REACH = 2,
  DIRS = 8;
const OFFSETS = Array.from({ length: DIRS }, (_, i) => {
  const a = (i * Math.PI * 2) / DIRS + 0.4;
  return [
    Math.round(Math.cos(a) * REACH),
    Math.round(Math.sin(a) * REACH),
  ] as const;
});
const STRENGTH = { mine: 0.5, theirs: 0.32, line: 1 } as const;
const BLACK = [0, 0, 0];
const EVERY = 0.25;

const srgb = (v: number) => Math.round(255 * linearToSrgb(v));

export interface Held {
  readonly since: number;
  readonly seq: number;
  readonly spot: Spot | null;
  readonly ids: Uint8Array | null;
  readonly any: boolean;
  readonly me: number;
  readonly colors: Sea['colors'] | null;
}

export const unheld: Held = {
  since: Infinity,
  seq: -1,
  spot: null,
  ids: null,
  any: false,
  me: 0,
  colors: null,
};

function owned(spot: Spot, owner: Sea['owner'], span: number) {
  const ids = new Uint8Array(SIDE * SIDE),
    q: Mutable = [0, 0, 0],
    reach = span * span;
  let any = false;
  for (let j = 0; j < SIDE; j++) {
    const y = (1 - ((j + 0.5) / SIDE) * 2) * span;
    for (let i = 0; i < SIDE; i++) {
      const x = (((i + 0.5) / SIDE) * 2 - 1) * span,
        k = j * SIDE + i;
      if (x * x + y * y > reach) continue;
      ids[k] = owner[cellOf(outInto(q, spot, x, y))];
      any ||= ids[k] !== 0;
    }
  }
  return { ids, any };
}

export function heldOn(
  h: Held,
  l: Spot,
  sea: Sea,
  me: number,
  dt: number,
  span: number
): Held {
  const since = h.since + dt,
    last = sea.changes.length ? sea.changes[sea.changes.length - 1].seq : h.seq;
  if (
    since >= EVERY &&
    (last !== h.seq ||
      h.spot === null ||
      distance(h.spot.at, l.at) > span / SIDE)
  ) {
    const spot: Spot = {
      at: [l.at[0], l.at[1], l.at[2]],
      right: [l.right[0], l.right[1], l.right[2]],
      ahead: [l.ahead[0], l.ahead[1], l.ahead[2]],
    };
    const { ids, any } = owned(spot, sea.owner, span);
    return { since: 0, seq: last, spot, ids, any, me, colors: sea.colors };
  }
  return { ...h, since };
}

export function createHeld(span: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(SIDE, SIDE);

  function paint(ids: Uint8Array, colors: Sea['colors'], me: number) {
    const inks = colors.map((c) => c.map(srgb)),
      d = image.data;
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const k = j * SIDE + i,
          a = k * 4,
          id = ids[k];
        if (id === 0) {
          d[a + 3] = 0;
          continue;
        }
        let edge = false;
        for (let o = 0; o < DIRS && !edge; o++) {
          const u = i + OFFSETS[o][0],
            v = j + OFFSETS[o][1];
          edge =
            u >= 0 &&
            v >= 0 &&
            u < SIDE &&
            v < SIDE &&
            ids[v * SIDE + u] !== id;
        }
        const ink = inks[id - 1] ?? BLACK;
        d[a] = ink[0];
        d[a + 1] = ink[1];
        d[a + 2] = ink[2];
        d[a + 3] =
          255 *
          (edge ? STRENGTH.line : id === me ? STRENGTH.mine : STRENGTH.theirs);
      }
    }
    g.putImageData(image, 0, 0);
  }

  return (
    ctx: CanvasRenderingContext2D,
    was: Held,
    h: Held,
    transform: LayOnto
  ) => {
    if (h.ids !== was.ids && h.ids && h.any && h.colors)
      paint(h.ids, h.colors, h.me);
    const spot = h.spot;
    if (!h.any || !spot) return;
    ctx.save();
    transform(spot.at, spot.right, spot.ahead, SIDE, SIDE, (2 * span) / SIDE);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  };
}
