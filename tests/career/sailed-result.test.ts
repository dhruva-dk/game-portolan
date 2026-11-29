import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../../src/career/apply.ts';
import { fieldsValid } from '../../src/career/fields.ts';
import { createMatch } from '../../src/sim/engine.ts';
import { STILL } from '../../src/sim/controls.ts';
import { startCareer } from '../../tools/career/career.ts';
import { setupOf } from '../sim/setups.ts';
import { waters } from '../sim/small.ts';

test('the result of a full race of 80 ships sailed by the sim passes RecordRace’s check', () => {
  const m = createMatch(setupOf(51), waters);
  while (!m.done) m.step(STILL);
  const racing = apply(startCareer('result'), { type: 'StartRace', team: 0 });
  assert.ok(racing.ok);
  const command = { type: 'RecordRace', team: 0, result: m.result() } as const;
  assert.ok(fieldsValid(racing.state, command));
  assert.equal(apply(racing.state, command).ok, true);
});
