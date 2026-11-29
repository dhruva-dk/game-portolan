import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  endless,
  interrupt,
  settling,
  whenStill,
} from '../../../src/ui/base/still.ts';

type Fake = {
  playState: AnimationPlayState;
  effect: { getComputedTiming(): { endTime: number } };
  finished: Promise<Fake>;
  end(): void;
  stop(): void;
};

function moving(endTime = 300, playState: AnimationPlayState = 'running') {
  let end = () => undefined as void,
    stop = () => undefined as void;
  const a = {
    playState,
    effect: { getComputedTiming: () => ({ endTime }) },
  } as Fake;
  a.finished = new Promise<Fake>((done, fail) => {
    end = () => done(a);
    stop = () => fail(new Error('AbortError'));
  });
  a.end = end;
  a.stop = stop;
  return a;
}

const element = (own: Fake[], below: Fake[] = []) => ({
  getAnimations: (o?: { subtree?: boolean }) =>
    o?.subtree ? [...own, ...below] : own,
});

const settle = () => new Promise((done) => setImmediate(done));

test('with nothing moving, the act happens at once', () => {
  let acted = false;
  whenStill(element([]), () => (acted = true));
  assert.equal(acted, true);
});

test('the act waits for every animation on the element to end', async () => {
  const a = moving(),
    b = moving(500);
  let acted = false;
  whenStill(element([a, b]), () => (acted = true));
  a.end();
  await settle();
  assert.equal(acted, false);
  b.end();
  await settle();
  assert.equal(acted, true);
});

test('an animation cut short counts as ended', async () => {
  const a = moving();
  let acted = false;
  whenStill(element([a]), () => (acted = true));
  a.stop();
  await settle();
  assert.equal(acted, true);
});

test('endless and paused animations are not waited for', () => {
  let acted = false;
  whenStill(
    element([moving(Infinity), moving(300, 'paused'), moving(300, 'finished')]),
    () => (acted = true)
  );
  assert.equal(acted, true);
});

test('a later wait on the same element replaces the earlier one', async () => {
  const el = element([moving()]),
    acts: string[] = [];
  whenStill(el, () => acts.push('first'));
  whenStill(el, () => acts.push('second'));
  for (const a of el.getAnimations()) (a as Fake).end();
  await settle();
  assert.deepEqual(acts, ['second']);
});

test('an interrupted wait never acts', async () => {
  const a = moving(),
    el = element([a]);
  let acted = false;
  whenStill(el, () => (acted = true));
  interrupt(el);
  a.end();
  await settle();
  assert.equal(acted, false);
});

test('the subtree is waited for only when asked', async () => {
  const deep = moving();
  let own = false,
    all = false;
  whenStill(element([], [deep]), () => (own = true));
  whenStill(element([], [deep]), () => (all = true), { subtree: true });
  assert.equal(own, true);
  assert.equal(all, false);
  deep.end();
  await settle();
  assert.equal(all, true);
});

test('a wait replaced by a later one is told it was dropped, at once, and a wait that acted is not told later', async () => {
  const a = moving(),
    el = element([a]),
    told: string[] = [];
  whenStill(el, () => told.push('first acted'), {
    dropped: () => told.push('first dropped'),
  });
  whenStill(el, () => told.push('second acted'), {
    dropped: () => told.push('second dropped'),
  });
  assert.deepEqual(told, ['first dropped']);
  a.end();
  await settle();
  interrupt(el);
  assert.deepEqual(told, ['first dropped', 'second acted']);
});

test('a transition of the property its element declares an endless effect is not waited for, until the declaration ends', () => {
  const lit = {} as Element;
  const glowing = Object.assign(moving(), {
    transitionProperty: 'filter',
    effect: { getComputedTiming: () => ({ endTime: 160 }), target: lit },
  });
  const pressing = Object.assign(moving(), {
    transitionProperty: 'transform',
    effect: { getComputedTiming: () => ({ endTime: 160 }), target: lit },
  });
  assert.equal(settling(glowing), true);
  endless(lit, 'filter');
  assert.deepEqual([settling(glowing), settling(pressing)], [false, true]);
  let acted = false;
  whenStill(element([glowing]), () => (acted = true));
  assert.equal(acted, true);
  endless(lit, null);
  assert.equal(settling(glowing), true);
});
