import '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presented, unpresented } from '../../src/app/lobby-present.ts';
import { startNav, type World } from '../../src/app/lobby-frames.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const career = rehearsed('present', 2);
const world = (stack: World['nav']['stack']): World => ({
  career,
  nav: { ...startNav(career), stack },
});

test('a lobby presents each new world once from the one it showed, holds new worlds while screens leave, and arrives at the move it waited for', () => {
  const start = unpresented(world([]));
  assert.equal(start.shown.career, career);
  assert.equal(start.moved, null);
  const team = world([{ screen: 'team', enlarged: null, holder: null }]);
  const moved = presented(start, { type: 'Present', world: team });
  assert.deepEqual(moved.moved, { before: start.shown, after: team });
  assert.equal(moved.shown, team);
  assert.equal(presented(moved, { type: 'Present', world: team }), moved);
  const leaving = presented(moved, { type: 'Leaving' });
  assert.equal(leaving.leaving, true);
  const lobby = world([]);
  assert.equal(presented(leaving, { type: 'Present', world: lobby }), leaving);
  const left = presented(leaving, { type: 'Left' });
  assert.deepEqual([left.leaving, left.arrived], [false, moved.moved]);
  assert.equal(presented(left, { type: 'Frame', at: 1 }), left);
});
