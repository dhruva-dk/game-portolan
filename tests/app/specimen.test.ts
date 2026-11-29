import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { portraits } from '../../tools/app/specimen.ts';

test('the portrait page of the specimen draws one known sheet of gulls', () => {
  const sheet = portraits();
  assert.equal(sheet.length, 263795);
  assert.equal(
    createHash('sha256').update(sheet).digest('hex').slice(0, 8),
    '225adb8d'
  );
});
