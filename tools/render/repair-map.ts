import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cellOf, CELLS } from '../../src/planet/cells.ts';
import {
  centersOf,
  components,
  shoreOf,
} from '../../src/planet/land/terrain-grid.ts';
import { TERRAIN, createTerrain } from '../../src/planet/land/terrain.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import { fromLatLon } from '../math/lat-lon.ts';
import { png } from './png.ts';

const DUG = 1,
  FILLED = 2,
  WIDTH = 1024,
  HEIGHT = 512,
  GAP = 16,
  RGB = 3;

const LAND = [214, 182, 124],
  SEA = [38, 104, 178],
  SHALLOW = [126, 172, 214],
  DUG_RGB = [214, 30, 30],
  FILLED_RGB = [130, 40, 190],
  GAP_RGB = [255, 255, 255];

const hue = (k: number): number[] => {
  const h = (k * 0.618034) % 1,
    f = (n: number) => {
      const x = (n + h * 6) % 6;
      return 255 * Math.max(0, Math.min(1, Math.abs(x - 3) - 1));
    };
  return [f(5), f(3), f(1)].map((v) => Math.round(0.25 * 255 + 0.75 * v));
};

function maps(text: string) {
  const seed = seedOf(text),
    t = createTerrain(seed),
    p = centersOf();
  const before = Uint8Array.from(
    { length: CELLS },
    (_, c) => +((t.water[c] && t.changed[c] !== DUG) || t.changed[c] === FILLED)
  );
  const field = Float32Array.from({ length: CELLS }, (_, c) =>
    before[c] ? t.level - 1 : t.level + 1
  );
  const shore = shoreOf(p, field, t.level);
  const sail = components(
    Uint8Array.from(
      { length: CELLS },
      (_, c) => +(before[c] && shore[c] >= TERRAIN.clear)
    )
  );
  const main = sail.area.indexOf(Math.max(...sail.area));
  const beforeColor = (c: number) => {
    if (!before[c]) return LAND;
    const k = sail.part[c];
    if (k < 0) return SHALLOW;
    return k === main ? SEA : hue(k);
  };
  const afterColor = (c: number) => {
    if (t.changed[c] === DUG) return DUG_RGB;
    if (t.changed[c] === FILLED) return FILLED_RGB;
    return t.water[c] ? SEA : LAND;
  };
  const w = 2 * WIDTH + GAP,
    rgb = new Uint8Array(w * HEIGHT * RGB);
  for (let y = 0; y < HEIGHT; y++) {
    const lat = Math.PI / 2 - ((y + 0.5) / HEIGHT) * Math.PI;
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * RGB;
      const right = x >= WIDTH + GAP;
      if (x >= WIDTH && !right) {
        rgb.set(GAP_RGB, at);
        continue;
      }
      const u = right ? x - WIDTH - GAP : x,
        lon = ((u + 0.5) / WIDTH) * 2 * Math.PI - Math.PI,
        c = cellOf(fromLatLon(lat, lon));
      rgb.set(right ? afterColor(c) : beforeColor(c), at);
    }
  }
  return {
    image: png(w, HEIGHT, rgb),
    figures: {
      seed: text,
      number: seed,
      sailableSeasBefore: sail.area.length,
      sailableBeforeInStats: t.stats.sailableBefore,
      sailableAfter: t.stats.sailableAfter,
      channels: t.stats.channels,
      ponds: t.stats.filled,
      landBefore: t.stats.landBefore,
      landAfter: t.stats.landAfter,
    },
  };
}

const [out, ...seeds] = process.argv.slice(2);
if (!out || seeds.length === 0)
  throw new Error('usage: repair-map.ts <out dir> <seed>…');
for (const text of seeds) {
  const { image, figures } = maps(text);
  const name = text.replace(/[^a-z0-9]+/gi, '-');
  writeFileSync(join(out, `before-after-${name}.png`), image);
  console.log(JSON.stringify(figures));
}
