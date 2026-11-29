import '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  unvisited,
  visited,
  type Visit,
} from '../../src/app/new-career-service.ts';

const visit = (existing: boolean): Visit => ({
  existing,
  started: () => undefined,
  closed: () => undefined,
  wear: () => undefined,
});

test('each open of the new career sheet is a visit of its own, the same visit opened twice opens twice, and nothing else moves it', () => {
  const one = visit(false);
  const first = visited(unvisited, { type: 'Open', visit: one });
  assert.deepEqual(first, { visit: one, opens: 1 });
  const again = visited(first, { type: 'Open', visit: one });
  assert.deepEqual(again, { visit: one, opens: 2 });
  const two = visit(true);
  assert.equal(visited(again, { type: 'Open', visit: two }).visit, two);
  assert.equal(visited(again, { type: 'Frame', at: 1 }), again);
});
