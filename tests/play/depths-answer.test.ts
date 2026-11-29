import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sounder } from '../../src/play/depths-answer.ts';
import { berths, measureWaters } from '../../src/sim/depths.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

const land = landOf(SEED),
  planet = planetOf(SEED, land),
  depth = (p: Vec3) => -planet.height(p);

test('the depths answered: berths asked before the waters are none; then the waters measured, and a match’s berths dealt from them, each sent with its buffers', () => {
  const answer = sounder();
  const early = answer({ match: 3, count: 4 });
  assert.deepEqual(early.reply, { match: 3, spawns: new Float64Array() });
  const sounded = answer({ seed: SEED, land }),
    measured = measureWaters(depth);
  assert.ok('open' in sounded.reply);
  assert.deepEqual(sounded.reply.open, measured.open);
  assert.deepEqual(sounded.reply.clear, measured.clear);
  assert.deepEqual(
    sounded.reply.berths,
    Float64Array.from(measured.water.points.flat())
  );
  assert.deepEqual(sounded.transfer, [
    sounded.reply.open.buffer,
    sounded.reply.clear.buffer,
    sounded.reply.berths.buffer,
  ]);
  const dealt = answer({ match: 7, count: 4 });
  assert.ok('spawns' in dealt.reply);
  assert.equal(dealt.reply.match, 7);
  assert.deepEqual(
    dealt.reply.spawns,
    Float64Array.from(
      berths(measured.water, 7, 4, depth).flatMap((b) => [
        ...b.at,
        ...b.heading,
      ])
    )
  );
  assert.deepEqual(dealt.transfer, [dealt.reply.spawns.buffer]);
});
