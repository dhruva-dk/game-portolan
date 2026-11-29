import '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sailed, unsailed } from '../../src/app/race-scene.ts';
import { raced, startRace } from '../../src/app/race-screen.ts';
import type { HudState } from '../../src/ui/sea/hud.ts';
import type { Hearing } from '../../src/audio/listen.ts';

const status = { bubble: null } as unknown as HudState;
const hearing = { status, screen: 'match', map: false } as unknown as Hearing;

test('at sea the race moves by raced and hands its effects to the draw, a frame keeps what was heard, and the kept hand and meter move only when they change', () => {
  const start = unsailed(status, hearing);
  assert.deepEqual(start.race, startRace());
  const begun = sailed(start, { type: 'Race', event: { type: 'Begin' } });
  const expected = raced(startRace(), { type: 'Begin' });
  assert.deepEqual(begun.race, expected.state);
  assert.deepEqual(begun.effects, expected.effects);
  const next = { ...status, bubble: 'sea.steer' } as unknown as HudState;
  const heard = sailed(begun, {
    type: 'Heard',
    status: next,
    hearing: { ...hearing, status: next },
  });
  assert.equal(heard.status, next);
  assert.equal(heard.effects, begun.effects);
  const kept = sailed(heard, { type: 'Kept', left: false, stats: true });
  assert.deepEqual([kept.left, kept.stats], [false, true]);
  assert.equal(sailed(kept, { type: 'Kept', left: false, stats: true }), kept);
  assert.equal(sailed(kept, { type: 'Frame', at: 1 }), kept);
});
