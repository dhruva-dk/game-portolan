import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lobbySeatOf,
  resetSeat,
  seatEye,
  stageSeat,
  stepSeat,
} from '../../src/play/lobby-seat.ts';
import { LOOSE, REST, lobbyEye } from '../../src/play/lobby-camera.ts';
import { LOBBY_FOCI } from '../../src/play/tuning.ts';
import {
  R,
  cross,
  normalize,
  scale,
  type Vec3,
} from '../../src/math/sphere.ts';
import type { Eye } from '../../src/render/snapshot.ts';

const up: Vec3 = normalize([0.3, 0.9, -0.2]);
const forward = normalize(cross(up, [1, 0, 0]));
const pose = { position: scale(up, R), forward, up };
const flat = () => 0;
const still = { x: 0, y: 0, held: false };
const copy = (e: Eye) => ({
  position: [...e.position],
  orientation: [...e.orientation],
  center: e.center && [...e.center],
  size: e.size,
});

test('before it has stepped the seat shows the loose view at rest, shaken; once stepped, its own eye unshaken', () => {
  const seat = lobbySeatOf(flat, flat);
  let shaken = 0;
  const shake = (e: Eye) => {
    shaken++;
    return e;
  };
  const first = copy(seatEye(seat, pose, 0, shake));
  assert.equal(shaken, 1);
  assert.deepEqual(first.position, [
    ...lobbyEye(pose, { orbit: REST, focus: LOOSE }, 0, flat).position,
  ]);
  stepSeat(seat, pose, still, 1 / 60, 0);
  seatEye(seat, pose, 0, shake);
  assert.equal(shaken, 1);
});

test('staged on a part it eases toward that part and its framing; reset, it stands loose and whole again', () => {
  const seat = lobbySeatOf(flat, flat),
    keep = (e: Eye) => e;
  stepSeat(seat, pose, still, 1 / 60, 0);
  const loose = copy(seatEye(seat, pose, 0, keep));
  stageSeat(seat, {
    framing: { center: [0.2, -0.1], size: 0.7 },
    focus: 'sails',
  });
  for (let i = 0; i < 600; i++) stepSeat(seat, pose, still, 1 / 60, 0);
  const on = copy(seatEye(seat, pose, 0, keep));
  assert.deepEqual(on.center, [0.2, -0.1]);
  assert.equal(on.size, 0.7);
  const target = lobbyEye(
    pose,
    { orbit: REST, focus: LOBBY_FOCI.sails, side: 1 },
    0,
    flat
  ).position;
  on.position.forEach((x, i) => assert.ok(Math.abs(x - target[i]) < 1e-3));
  resetSeat(seat);
  stepSeat(seat, pose, still, 0, 0);
  assert.deepEqual(copy(seatEye(seat, pose, 0, keep)), loose);
});

test('a staging eased in from the whole view does not cut; one that is not cuts at once', () => {
  const framing = { center: [0.3, 0.3] as [number, number], size: 0.5 };
  const eased = lobbySeatOf(flat, flat),
    cut = lobbySeatOf(flat, flat),
    keep = (e: Eye) => e;
  stageSeat(eased, { framing }, true);
  stageSeat(cut, { framing });
  stepSeat(eased, pose, still, 0, 0);
  stepSeat(cut, pose, still, 0, 0);
  assert.deepEqual(copy(seatEye(eased, pose, 0, keep)).center, [0, 0]);
  assert.deepEqual(copy(seatEye(cut, pose, 0, keep)).center, [0.3, 0.3]);
});
