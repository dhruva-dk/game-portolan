import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depthAnswer } from '../../src/play/depths-answer.ts';
import { spawnsFor, measureWaters } from '../../src/sim/depths.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

const land = landOf(SEED),
  planet = planetOf(SEED, land),
  depth = (p: Vec3) => -planet.height(p);

test('the depths answered: spawns asked before the waters are none; then the waters measured, and a match’s spawns dealt from them, each sent with its buffers', () => {
  const early = depthAnswer(null, { match: 3, count: 4 });
  assert.deepEqual(early.reply, {
    match: 3,
    count: 4,
    spawns: new Float64Array(),
  });
  assert.equal(early.waters, null);
  const charted = depthAnswer(early.waters, { seed: SEED, land }),
    measured = measureWaters(depth);
  assert.ok('open' in charted.reply);
  assert.deepEqual(charted.reply.open, measured.open);
  assert.deepEqual(charted.reply.clear, measured.clear);
  assert.deepEqual(
    charted.reply.points,
    Float64Array.from(measured.water.points.flat())
  );
  assert.deepEqual(charted.transfer, [
    charted.reply.open.buffer,
    charted.reply.clear.buffer,
    charted.reply.points.buffer,
  ]);
  const dealt = depthAnswer(charted.waters, { match: 7, count: 4 });
  assert.ok('spawns' in dealt.reply);
  assert.equal(dealt.reply.match, 7);
  assert.equal(dealt.reply.count, 4);
  assert.deepEqual(
    dealt.reply.spawns,
    Float64Array.from(
      spawnsFor(measured.water, 7, 4, depth).flatMap((b) => [
        ...b.at,
        ...b.heading,
      ])
    )
  );
  assert.deepEqual(dealt.transfer, [dealt.reply.spawns.buffer]);
  assert.equal(dealt.waters, charted.waters);
});
