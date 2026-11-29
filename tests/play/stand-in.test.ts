import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Seen } from '../../src/sim/bot/bot.ts';
import { along, normalize, type Vec3 } from '../../src/math/sphere.ts';
import { standIn, thumbNamed } from '../../tools/play/player.ts';

const f64 = new Float64Array(1),
  bytes = new Uint8Array(f64.buffer);

interface Hash {
  h: number;
}

const take = (into: Hash, v: readonly number[]) => {
  for (const x of v) {
    f64[0] = x;
    for (const b of bytes) into.h = Math.imul(into.h ^ b, 0x01000193) >>> 0;
  }
};

const at: Vec3 = normalize([0.3, 0.5, 0.8]),
  east: Vec3 = normalize([0.8, 0, -0.3]);

const seen = (id: number, meters: number): Seen => {
  const { p, t } = along(at, east, meters);
  return {
    id,
    ship: { at: p, heading: t, speed: 0, turn: 0 },
    hull: 100,
    shield: 0,
  };
};

test('a stand-in thumb sights what it sighted, frame by frame, through a lost foe and a new one', () => {
  const hashed = (seed: number, thumb: string) => {
    const eye = standIn(seed, thumbNamed(thumb)),
      into: Hash = { h: 0x811c9dc5 };
    for (let i = 0; i < 900; i++) {
      const own = seen(1, i * 0.5),
        foe = i % 300 < 20 ? null : seen(i < 450 ? 2 : 3, 120 + (i % 77) * 0.8);
      const s = eye(own, foe);
      take(into, s.from);
      take(into, s.dir);
    }
    return into.h.toString(16).padStart(8, '0');
  };
  assert.deepEqual(
    [hashed(7, 'steady'), hashed(11, 'sloppy')],
    ['16e33009', '0c158503']
  );
  assert.throws(() => thumbNamed('shaky'), /no thumb "shaky"/);
});
