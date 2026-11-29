import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routes, territory } from '../../tools/sim/bench.ts';

const MS = String.raw`\d+\.\d{3}`;

test('the bench times a route across the land and the territory of a fleet, each in one line', () => {
  assert.match(
    routes(),
    new RegExp(
      `^a route across the land: ${MS} ms \\(the most ${MS}\\), world made in \\d+ ms$`
    )
  );
  assert.match(
    territory(6, 90),
    new RegExp(`^territory, 6 ships for 3 s: ${MS} ms a step, ${MS} at worst$`)
  );
});
