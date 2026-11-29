import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ShipDraw, Snapshot } from '../../../src/render/snapshot.ts';
import { worn } from '../../../tools/play/debug.ts';

const ship = (afloat: boolean, wear: 0 | 1 | 2): ShipDraw =>
  ({ afloat, wear }) as unknown as ShipDraw;

test('a debug wear is drawn on every ship afloat and on no wreck; none leaves the frame as it was', () => {
  const scene = {
    ships: [ship(true, 0), ship(false, 0), ship(true, 1)],
  } as unknown as Snapshot;
  worn(scene, null);
  assert.deepEqual(
    scene.ships.map((d) => d.wear),
    [0, 0, 1]
  );
  worn(scene, { wear: 2 });
  assert.deepEqual(
    scene.ships.map((d) => d.wear),
    [2, 0, 2]
  );
});
