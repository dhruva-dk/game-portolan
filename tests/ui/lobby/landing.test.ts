import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLanding } from '../../../src/ui/lobby/landing.ts';
import { resetClock, tick } from '../../../src/ui/base/clock.ts';
import type { Count } from '../../../src/ui/base/count-up.ts';

class Motion {
  playState: 'running' | 'finished' | 'idle' = 'running';
  effect = { getComputedTiming: () => ({ endTime: 400 }) };
  finished: Promise<void>;
  private end: () => void = () => undefined;
  constructor() {
    this.finished = new Promise((done) => (this.end = done));
  }
  finish() {
    this.playState = 'finished';
    this.end();
  }
}

class Box {
  style = { cssText: '', width: '', height: '' };
  kids: Box[] = [];
  up: Box | null = null;
  classes = new Set<string>();
  motions: Motion[] = [];
  classList = {
    add: (c: string) => {
      this.classes.add(c);
      if (c === 'landed' || c === 'tossed' || c === 'leafed')
        this.motions.push(new Motion());
    },
    remove: (c: string) => this.classes.delete(c),
  };
  getBoundingClientRect() {
    return { width: 0, height: 0 };
  }
  append(...kids: Box[]) {
    for (const k of kids) {
      k.up = this;
      this.kids.push(k);
    }
  }
  remove() {
    if (this.up) this.up.kids = this.up.kids.filter((k) => k !== this);
    this.up = null;
  }
  getAnimations(o?: { subtree?: boolean }): Motion[] {
    return [
      ...this.motions,
      ...(o?.subtree ? this.kids.flatMap((k) => k.getAnimations(o)) : []),
    ];
  }
  querySelector() {
    return null;
  }
}

Object.assign(globalThis, { document: { createElement: () => new Box() } });

const settle = () => new Promise((done) => setImmediate(done));

const count = (ms: number): Count => ({
  id: 'n',
  at: 0,
  ms,
  before: '0',
  value: (k) => String(k),
});

function landing() {
  const body = new Box();
  const l = createLanding(body as unknown as HTMLElement, 'tossed');
  const land = (counts: Count[] = [], rest = 0) =>
    l.land(
      10,
      20,
      new Box() as unknown as Node,
      counts,
      rest
    ) as unknown as Box;
  return { body, l, land };
}

test('a landed page is done only once both its counts and its animations have ended', async () => {
  resetClock();
  const { body, l, land } = landing();
  const page = land([count(100)]);
  assert.deepEqual(body.kids, [page]);
  assert.equal(l.node, page);
  assert.equal(l.done, false);
  page.motions[0].finish();
  await settle();
  tick(50);
  assert.equal(l.done, false);
  tick(100);
  assert.equal(l.done, true);
  resetClock();
});

test('a landed page rests for its given time after landing before it is done, though its motion ended sooner', async () => {
  resetClock();
  const { l, land } = landing();
  const page = land([count(100)], 900);
  page.motions[0].finish();
  await settle();
  tick(100);
  assert.equal(l.done, false);
  tick(899);
  assert.equal(l.done, false);
  tick(900);
  assert.equal(l.done, true);
  resetClock();
});

test('finishing or clearing a resting page leaves no rest waiting', async () => {
  resetClock();
  const { l, land } = landing();
  land([], 900);
  l.finish();
  assert.equal(l.done, true);
  land([], 900);
  l.clear();
  assert.equal(l.done, true);
  const second = land([], 900);
  second.motions[0].finish();
  await settle();
  tick(900);
  assert.equal(l.done, true);
  resetClock();
});

test('counts ending first still wait for the animations', async () => {
  resetClock();
  const { l, land } = landing();
  const page = land();
  tick(16);
  await settle();
  assert.equal(l.done, false);
  page.motions[0].finish();
  await settle();
  assert.equal(l.done, true);
  resetClock();
});

test('a page landed over another is not made done by the ends of the one it replaced', async () => {
  resetClock();
  const { body, l, land } = landing();
  const first = land();
  const second = land();
  assert.equal(l.node, second);
  tick(16);
  await settle();
  assert.equal(first.motions[0].playState, 'finished');
  assert.equal(l.done, false);
  assert.ok(first.classes.has('tossed'));
  assert.ok(!first.classes.has('landed'));
  first.motions[1].finish();
  await settle();
  assert.deepEqual(body.kids, [second]);
  assert.equal(l.done, false);
  second.motions[0].finish();
  await settle();
  assert.equal(l.done, true);
  resetClock();
});

test('finishing ends the animations and counts at once and the page is done', async () => {
  resetClock();
  const { l, land } = landing();
  const page = land([count(1000)]);
  l.finish();
  assert.equal(l.done, true);
  assert.equal(page.motions[0].playState, 'finished');
  resetClock();
});

test('a lifted page leaves with its leaving motion and is removed when that ends', async () => {
  resetClock();
  const { body, l, land } = landing();
  const page = land();
  l.lift();
  assert.equal(l.node, null);
  assert.ok(page.classes.has('tossed'));
  await settle();
  assert.deepEqual(body.kids, [page]);
  page.motions[1].finish();
  await settle();
  assert.deepEqual(body.kids, []);
  resetClock();
});

test('clearing removes the page at once and leaves nothing waiting', () => {
  resetClock();
  const { body, l, land } = landing();
  land([count(500)]);
  l.clear();
  assert.equal(l.node, null);
  assert.equal(l.done, true);
  assert.deepEqual(body.kids, []);
  resetClock();
});
