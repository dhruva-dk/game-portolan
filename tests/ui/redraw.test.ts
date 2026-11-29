import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redrawNext, region } from '../../src/ui/base/redraw.ts';

const host = () => ({}) as Element;

test('a region is drawn only when its key changes, so redrawing with the same key leaves its nodes alone', () => {
  const h = host();
  const draws: string[] = [];
  const draw = (key: string) => region(h, key, () => draws.push(key));
  assert.equal(draw('a'), true);
  assert.equal(draw('a'), false);
  assert.equal(draw('b'), true);
  assert.equal(draw('b'), false);
  assert.deepEqual(draws, ['a', 'b']);
});

test('after redrawNext the next draw happens whatever its key', () => {
  const h = host();
  let draws = 0;
  region(h, 'a', () => draws++);
  redrawNext(h);
  assert.equal(
    region(h, 'a', () => draws++),
    true
  );
  assert.equal(draws, 2);
});

test('each host keeps its own key', () => {
  const one = host(),
    two = host();
  region(one, 'a', () => undefined);
  assert.equal(
    region(two, 'a', () => undefined),
    true
  );
});
