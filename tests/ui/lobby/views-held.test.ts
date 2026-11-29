import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resulted, unresulted } from '../../../src/ui/lobby/result.ts';
import { seasoned, unseasoned } from '../../../src/ui/lobby/offseason.ts';
import type {
  MoneyView,
  ResultView,
} from '../../../src/career/views/result.ts';
import type { OffseasonPages } from '../../../src/career/views/offseason.ts';

const race = {} as ResultView,
  money = {} as MoneyView;

test('the result lands its step, finishes a landing still moving on a tap, then asks for the ledger and the paper', () => {
  const shown = resulted(unresulted, { type: 'Show', race, money, from: 1 });
  assert.deepEqual([shown.step, shown.lands, shown.shows], [1, 1, 1]);
  const early = resulted(shown, { type: 'Tap', done: false });
  assert.deepEqual([early.finishes, early.asked], [1, null]);
  assert.deepEqual(resulted(shown, { type: 'Tap', done: true }).asked, {
    to: 'result',
  });
  const ledger = resulted(shown, { type: 'Show', race, money, from: 2 });
  const paper = resulted(ledger, { type: 'Tap', done: true });
  assert.deepEqual(
    [paper.step, paper.lifts, paper.asked],
    [3, 1, { to: 'paper' }]
  );
  assert.equal(resulted(paper, { type: 'Tap', done: true }), paper);
  const hidden = resulted(paper, { type: 'Hide' });
  assert.deepEqual([hidden.step, hidden.hides], [0, 1]);
  assert.equal(
    resulted(unresulted, { type: 'Show', race, money, from: 3 }).lands,
    0
  );
});

test('the offseason lands its page, a continue finishes first and then asks for the next page, a hide finishes and lifts', () => {
  const pages = {} as OffseasonPages;
  const s = seasoned(unseasoned, { type: 'Show', pages, from: 2 });
  assert.deepEqual([s.page, s.lands], [2, 1]);
  assert.equal(seasoned(s, { type: 'Tap', done: true }), s);
  assert.equal(seasoned(s, { type: 'Continue', done: false }).finishes, 1);
  assert.deepEqual(seasoned(s, { type: 'Continue', done: true }).asked, {
    page: 3,
  });
  const h = seasoned(s, { type: 'Hide' });
  assert.deepEqual([h.page, h.finishes, h.hides], [0, 1, 1]);
});
