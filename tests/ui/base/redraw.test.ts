import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegions } from '../../../src/ui/base/redraw.ts';

const host = () => ({}) as Element;

test('a region is drawn only when its key changes, so redrawing with the same key leaves its nodes alone', () => {
  const regions = createRegions(),
    h = host();
  const draws: string[] = [];
  const draw = (key: string) => regions.draw(h, key, () => draws.push(key));
  assert.equal(draw('a'), true);
  assert.equal(draw('a'), false);
  assert.equal(draw('b'), true);
  assert.equal(draw('b'), false);
  assert.deepEqual(draws, ['a', 'b']);
});

test('after redrawNext the next draw happens whatever its key', () => {
  const regions = createRegions(),
    h = host();
  let draws = 0;
  regions.draw(h, 'a', () => draws++);
  regions.redrawNext(h);
  assert.equal(
    regions.draw(h, 'a', () => draws++),
    true
  );
  assert.equal(draws, 2);
});

test('each host keeps its own key', () => {
  const regions = createRegions(),
    one = host(),
    two = host();
  regions.draw(one, 'a', () => undefined);
  assert.equal(
    regions.draw(two, 'a', () => undefined),
    true
  );
});

test('the keys belong to the screen that made the regions, so another screen drawing the same host starts fresh', () => {
  const mine = createRegions(),
    theirs = createRegions(),
    h = host();
  mine.draw(h, 'a', () => undefined);
  assert.equal(
    theirs.draw(h, 'a', () => undefined),
    true
  );
  assert.equal(
    mine.draw(h, 'a', () => undefined),
    false
  );
});
