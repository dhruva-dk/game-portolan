import { hexToLinear, linearToSrgbRgb, type Rgb } from '../../math/color.ts';
import { lerp } from '../../math/scalar.ts';
import { distance, type Vec3 } from '../../math/sphere.ts';
import { outInto, type LayOnto, type Mutable, type Spot } from './disc.ts';
import { LAND } from '../draw/ink.ts';

const SIDE = 264,
  ROWS = 12,
  MOVE = 30;
const APRON = 8;
const CONTOUR = 5;

const bytes = (hex: string): Rgb => {
  const c = linearToSrgbRgb(hexToLinear(hex));
  return [c[0] * 255, c[1] * 255, c[2] * 255];
};
const PALE = bytes(LAND.apron),
  LOW = bytes(LAND.low),
  HIGH = bytes(LAND.high),
  LINE = bytes(LAND.contour);

interface Plate {
  readonly canvas: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  readonly image: ImageData;
  readonly h: Float32Array;
}

type Which = 0 | 1;

export interface Ground {
  readonly spots: readonly [Spot | null, Spot | null];
  readonly shown: Which | null;
  readonly filling: Which | null;
  readonly row: number;
  readonly work: {
    readonly plate: Which;
    readonly from: number;
    readonly to: number;
  } | null;
}

export const unground: Ground = {
  spots: [null, null],
  shown: null,
  filling: null,
  row: 0,
  work: null,
};

export function grounded(g: Ground, l: Spot): Ground {
  const shownAt = g.shown === null ? null : g.spots[g.shown];
  const starts =
    g.filling === null &&
    (shownAt === null || distance(shownAt.at, l.at) > MOVE);
  if (!starts && g.filling === null)
    return g.work === null ? g : { ...g, work: null };
  const plate: Which = starts ? (g.shown === 0 ? 1 : 0) : g.filling!;
  const spot: Spot = {
    at: [l.at[0], l.at[1], l.at[2]],
    right: [l.right[0], l.right[1], l.right[2]],
    ahead: [l.ahead[0], l.ahead[1], l.ahead[2]],
  };
  const spots: Ground['spots'] = starts
    ? plate === 0
      ? [spot, g.spots[1]]
      : [g.spots[0], spot]
    : g.spots;
  const from = starts ? 0 : g.row,
    to = Math.min(SIDE, from + (g.shown !== null ? ROWS : SIDE));
  const done = to >= SIDE;
  return {
    spots,
    shown: done ? plate : g.shown,
    filling: done ? null : plate,
    row: to,
    work: { plate, from, to },
  };
}

export function createGround(
  height: (p: Vec3) => number,
  span: number,
  top: number
) {
  const plate = (): Plate => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    const g = canvas.getContext('2d')!;
    return {
      canvas,
      g,
      image: g.createImageData(SIDE, SIDE),
      h: new Float32Array(SIDE * SIDE),
    };
  };
  const plates = [plate(), plate()] as const;

  function fill(p: Plate, at: Spot, from: number, to: number) {
    const h = p.h,
      q: Mutable = [0, 0, 0],
      reach = span * span;
    for (let row = from; row < to; row++) {
      const y = (1 - ((row + 0.5) / SIDE) * 2) * span;
      for (let i = 0; i < SIDE; i++) {
        const x = (((i + 0.5) / SIDE) * 2 - 1) * span,
          rr = x * x + y * y,
          k = row * SIDE + i;
        if (rr > reach) {
          h[k] = -Infinity;
          continue;
        }
        h[k] = height(outInto(q, at, x, y));
      }
    }
    if (to < SIDE) return;
    paint(h, SIDE, top, p.image.data);
    p.g.putImageData(p.image, 0, 0);
  }

  return (
    ctx: CanvasRenderingContext2D,
    was: Ground,
    g: Ground,
    transform: LayOnto
  ) => {
    const work = g.work,
      at = work && g.spots[work.plate];
    if (work && at && work !== was.work)
      fill(plates[work.plate], at, work.from, work.to);
    const shown = g.shown === null ? null : g.spots[g.shown];
    if (g.shown === null || !shown) return;
    ctx.save();
    transform(
      shown.at,
      shown.right,
      shown.ahead,
      SIDE,
      SIDE,
      (2 * span) / SIDE
    );
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(plates[g.shown].canvas, 0, 0);
    ctx.restore();
  };
}

function paint(h: Float32Array, w: number, top: number, d: Uint8ClampedArray) {
  top = Math.max(top, 1);
  for (let j = 0; j < w; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        a = k * 4,
        v = h[k];
      if (!(v > -APRON)) {
        d[a + 3] = 0;
        continue;
      }
      if (v <= 0) {
        for (let c = 0; c < 3; c++) d[a + c] = PALE[c];
        d[a + 3] = 255 * (0.72 - 0.12 * (-v / APRON));
        continue;
      }
      const band = Math.floor(v / CONTOUR);
      const crossed =
        band > 0 &&
        ((i + 1 < w && Math.floor(h[k + 1] / CONTOUR) < band) ||
          (j + 1 < w && Math.floor(h[k + w] / CONTOUR) < band) ||
          (i > 0 && Math.floor(h[k - 1] / CONTOUR) < band) ||
          (j > 0 && Math.floor(h[k - w] / CONTOUR) < band));
      const t = Math.min(1, Math.pow(v / top, 0.8));
      for (let c = 0; c < 3; c++) {
        const ground = lerp(LOW[c], HIGH[c], t);
        d[a + c] = crossed ? lerp(ground, LINE[c], 0.55) : ground;
      }
      d[a + 3] = 255;
    }
  }
}
