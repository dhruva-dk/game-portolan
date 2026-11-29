import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { watersOf } from '../../src/play/depths-client.ts';
import {
  depthAnswer,
  type DepthAnswer,
  type DepthAsk,
  type Measured,
} from '../../src/play/depths-answer.ts';
import { navGridFrom, spawnsFor } from '../../src/sim/depths.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import type { Vec3 } from '../../src/math/sphere.ts';

const posted: DepthAsk[] = [];

class FakeWorker {
  onmessage: ((e: { data: DepthAnswer }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  waters: Measured | null = null;
  postMessage(ask: DepthAsk): void {
    posted.push(ask);
    const answered = depthAnswer(this.waters, ask);
    this.waters = answered.waters;
    setImmediate(() => this.onmessage?.({ data: answered.reply }));
  }
}
Object.assign(globalThis, { Worker: FakeWorker });

const land = landOf(SEED),
  planet = planetOf(SEED, land),
  depth = (p: Vec3) => -planet.height(p);

test('the depths asked of the worker: the waters charted once, each match dealt once however often it is asked, and what is dealt is what the waters give', async () => {
  const { waters, deal } = await watersOf(SEED, land);
  const charted = depthAnswer(null, { seed: SEED, land });
  assert.ok('open' in charted.reply);
  assert.deepEqual(waters.chart, navGridFrom(charted.reply));
  assert.deepEqual(
    waters.water.points,
    charted.waters?.water.points.map((p) => [...p])
  );
  const seven = deal(7, 4),
    nine = deal(9, 4);
  assert.equal(deal(7, 4), seven);
  const [a, b] = await Promise.all([seven, nine]);
  assert.equal(deal(7, 4), seven);
  const water = charted.waters?.water;
  assert.ok(water);
  const flat = (match: number, count: number) =>
    spawnsFor(water, match, count, depth).flatMap((s) => [
      ...s.at,
      ...s.heading,
    ]);
  assert.equal(a.match, 7);
  assert.equal(b.match, 9);
  assert.deepEqual(
    a.spawns.flatMap((s) => [...s.at, ...s.heading]),
    flat(7, 4)
  );
  assert.deepEqual(
    b.spawns.flatMap((s) => [...s.at, ...s.heading]),
    flat(9, 4)
  );
  assert.deepEqual(
    posted.map((ask) =>
      'match' in ask ? `${ask.match}/${ask.count}` : 'seed'
    ),
    ['seed', '7/4', '9/4']
  );
});

test('two deals asked for one match at once, of different counts, are each answered with their own count', async () => {
  const { deal } = await watersOf(SEED, land);
  const unanswered = (): Promise<null> => delay(5000, null, { ref: false });
  const [four, six] = await Promise.all([
    Promise.race([deal(11, 4), unanswered()]),
    Promise.race([deal(11, 6), unanswered()]),
  ]);
  assert.ok(four && six, 'a deal was never answered');
  assert.equal(four.match, 11);
  assert.equal(six.match, 11);
  assert.equal(four.spawns.length, 4);
  assert.equal(six.spawns.length, 6);
});
