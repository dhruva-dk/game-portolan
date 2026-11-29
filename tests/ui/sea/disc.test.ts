import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  laid,
  layAt,
  meters,
  newLay,
  place,
} from '../../../src/ui/sea/disc.ts';
import { normalize } from '../../../src/math/sphere.ts';

const LAY = layAt(newLay(), normalize([0.3, 0.8, -0.52]), 120, 0.004);

test('the minimap lays a point in metres off its centre and in pixels on its disc, to the bit', () => {
  const both = (q: [number, number, number]) => [
    [...meters(LAY, normalize(q))],
    [...place(LAY, normalize(q))],
  ];
  assert.deepEqual(both([0.31, 0.79, -0.5]), [
    [-10.493777263498076, 2.169529364496631],
    [119.958024890946, 119.99132188254201],
  ]);
  assert.deepEqual(both([0.3, 0.8, -0.52]), [
    [0, 0],
    [120, 120],
  ]);
  assert.deepEqual(both([-0.1, 0.7, 0.2]), [
    [-11.743508296972081, 527.5890380664988],
    [119.9530259668121, 117.889643847734],
  ]);
});

test('a point laid earlier keeps its place when another is laid', () => {
  const first = place(LAY, normalize([0.31, 0.79, -0.5]));
  place(LAY, normalize([-0.1, 0.7, 0.2]));
  assert.deepEqual([...first], [119.958024890946, 119.99132188254201]);
});

test('a patch of map is laid onto the disc by one transform, to the bit', () => {
  assert.deepEqual(
    [
      ...laid(
        LAY,
        normalize([0.29, 0.81, -0.51]),
        [1, 0, 0],
        [0, 1, 0],
        64,
        48,
        2
      ),
    ],
    [
      -0.00162400220544896, 0.007501390061162283, 0.03767092227983824,
      -0.05780268782079077, 119.1559859468855, 121.10971307543596,
    ]
  );
});

test('at the pole the disc still has a way ahead and a right hand', () => {
  const top = layAt(newLay(), [0, 1, 0], 50, 0.01);
  assert.deepEqual(
    [top.ahead, top.right],
    [
      [-1, 0, 0],
      [0, 0, -1],
    ]
  );
  assert.deepEqual(
    [...place(top, normalize([0.01, 1, 0.02]))],
    [49.88921846112862, 50.05539076943569]
  );
});
