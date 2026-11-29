import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  type Chase,
  chaseAxes,
  chaseEye,
  chaseOf,
  chaseSight,
  followChase,
  resetChase,
} from '../../src/play/chase-camera.ts';
import { CHASE_CAMERA } from '../../src/play/tuning.ts';
import { endingShot } from '../../src/play/ending-camera.ts';
import { placed } from '../../src/play/projection.ts';
import { toEdge, STORM_CLOUD } from '../../src/sim/storm.ts';
import { GUNS } from '../../src/sim/tuning.ts';
import { offSight } from '../../src/sim/sight.ts';
import { shipAt } from '../../src/sim/ship.ts';
import type { Eye } from '../../src/render/snapshot.ts';
import {
  R,
  add,
  along,
  cross,
  distance,
  dot,
  length,
  normalize,
  scale,
  transport,
  type Vec3,
} from '../../src/math/sphere.ts';

const up: Vec3 = normalize([0.3, 0.9, -0.2]);
const north = normalize(cross([1, 0, 0], up));
const flat = () => -30,
  calm = () => 0;
const deg = Math.PI / 180;
const onScreen = (e: Eye, p: Vec3, width: number, height: number, up = 0) =>
  placed({ x: 0, y: 0 }, e, p, up, { width, height });
const pose = (at: Vec3, forward: Vec3) => ({
  position: scale(at, R),
  forward: normalize(add(forward, at, -dot(forward, at))),
  up: at,
});
const turned = (t: Vec3, u: Vec3, a: number) =>
  normalize(add(scale(t, Math.cos(a)), cross(u, t), Math.sin(a)));
const angle = (a: Vec3, b: Vec3) =>
  Math.acos(Math.max(-1, Math.min(1, dot(normalize(a), normalize(b)))));
const still = { x: 0, y: 0 };

test('panned, the look stays where it is left: its bearing against the world, however the ship turns under it', () => {
  const chase = chaseOf(flat, calm);
  resetChase(chase, pose(up, north), 0);
  assert.ok(
    angle(chaseAxes(chase).ahead, north) < 1e-6,
    "it starts along the ship's heading"
  );
  followChase(
    chase,
    pose(up, north),
    { x: -Math.PI / 2 / 0.0056, y: 0 },
    1 / 30,
    0,
    null
  );
  const west = turned(north, up, Math.PI / 2);
  assert.ok(angle(chaseAxes(chase).ahead, west) < 1e-6, 'turned 90° to port');
  const dir = chaseSight(chase).dir;
  for (let i = 1; i <= 150; i++)
    followChase(
      chase,
      pose(up, turned(north, up, i * 0.05)),
      still,
      1 / 30,
      i / 30,
      null
    );
  assert.ok(
    angle(chaseAxes(chase).ahead, west) < 1e-6,
    `held: ${(angle(chaseAxes(chase).ahead, west) / deg).toFixed(3)}° off`
  );
  assert.ok(angle(chaseSight(chase).dir, dir) < 1e-6, 'its line of sight too');
});

test('as it sails on, the look is carried along with it over the sphere, its bearing kept', () => {
  const chase = chaseOf(flat, calm);
  resetChase(chase, pose(up, north), 0);
  let at = up,
    facing = north,
    heading = cross(north, up);
  for (let i = 1; i <= 300; i++) {
    const next = along(at, heading, 12 / 30);
    facing = transport(facing, at, next.p);
    [at, heading] = [next.p, next.t];
    followChase(chase, pose(at, heading), still, 1 / 30, i / 30, null);
  }
  assert.ok(distance(at, up) > 100);
  assert.ok(
    angle(chaseAxes(chase).ahead, facing) < 1e-6,
    `${(angle(chaseAxes(chase).ahead, facing) / deg).toFixed(4)}° off`
  );
});

test('the middle of the screen is the line of sight, and it passes clear of her own ship', () => {
  const chase = chaseOf(flat, calm);
  for (const off of [0, 45, 90, 135, 180, 270]) {
    const heading = turned(north, up, off * deg);
    resetChase(chase, pose(up, north), 0);
    followChase(chase, pose(up, heading), still, 1 / 30, 0, null);
    const s = chaseSight(chase),
      p = add(s.from, s.dir, 100),
      q = onScreen(chaseEye(chase), normalize(p), 956, 440, length(p) - R)!;
    assert.ok(
      Math.abs(q.x - 478) < 1e-6 && Math.abs(q.y - 220) < 1e-6,
      `${q.x}, ${q.y}`
    );
    assert.ok(
      offSight(s, shipAt(up, heading))!.angle > 0,
      `its heading ${off}° off the look: the line on it`
    );
  }
  assert.ok(CHASE_CAMERA.pitch > 0.1 && CHASE_CAMERA.pitch < 0.5);
});

test('as it starts, the ship is seen whole, low and left in the frame, its trucks about level with the reticle and its stern above the foot', () => {
  const chase = chaseOf(flat, calm);
  resetChase(chase, pose(up, north), 0);
  const right = cross(north, up);
  const seen = (fwd: number, high: number, side = 0) => {
    const p = add(add(scale(up, R + high), north, fwd), right, side);
    return onScreen(chaseEye(chase), normalize(p), 956, 440, length(p) - R)!;
  };
  const truck = seen(0, 21.5),
    stern = seen(-9.5, 4),
    bow = seen(12, 4);
  assert.ok(
    truck.y > 220 - 12,
    `its mainmast's truck at ${truck.y.toFixed(0)}, over the reticle`
  );
  assert.ok(
    stern.y < 380,
    `its stern at ${stern.y.toFixed(0)}, cut by the foot`
  );
  assert.ok(
    stern.y - truck.y < 0.4 * 440,
    `it stands ${(stern.y - truck.y).toFixed(0)} px tall`
  );
  for (const q of [truck, stern, bow])
    assert.ok(
      q.x > 100 && q.x < 478 - 40,
      `${q.x.toFixed(0)}: left of the reticle, on the screen`
    );
});

test("as it starts, the look meets the sea within a lobbed gun's reach, and where it meets it is on the screen", () => {
  const chase = chaseOf(flat, calm);
  resetChase(chase, pose(up, north), 0);
  const s = chaseSight(chase),
    b = dot(s.from, s.dir),
    c = dot(s.from, s.from) - R * R;
  assert.ok(b * b - c > 0, 'the look meets the sea, not the sky');
  const hit = add(s.from, s.dir, -b - Math.sqrt(b * b - c)),
    off = R * angle(hit, up);
  assert.ok(
    off > GUNS.mortar.least + 10 && off < 90,
    `the sea met ${off.toFixed(0)} m from it`
  );
  const q = onScreen(chaseEye(chase), normalize(hit), 956, 440, 0);
  assert.ok(q && q.y > 0 && q.y < 440, 'on the screen');
});

test('looked as high or as low as it goes, the eye stays over the sea; by a hill it is drawn in clear of it', () => {
  const chase = chaseOf(flat, calm);
  resetChase(chase, pose(up, north), 0);
  for (const y of [-5000, 5000]) {
    followChase(chase, pose(up, north), { x: 0, y }, 1 / 30, 0, null);
    const e = chaseEye(chase).position;
    assert.ok(length(e) - R > 1.5, `${y}: ${(length(e) - R).toFixed(2)} m up`);
    assert.ok(
      dot(chaseSight(chase).dir, normalize(e)) < 0.3,
      'never looking far up into the sky'
    );
  }
  const south = scale(north, -1);
  const hill = (p: Vec3) => (dot(p, south) > Math.sin(15 / R) * 1 ? 22 : -30);
  const hilly = chaseOf(hill, calm);
  resetChase(hilly, pose(up, north), 0);
  const before = chaseSight(hilly).dir;
  for (let i = 0; i < 60; i++)
    followChase(hilly, pose(up, north), still, 1 / 30, i / 30, null);
  const e = chaseEye(hilly).position;
  assert.ok(
    length(e) - R > hill(normalize(e)) + 1.5,
    `${(length(e) - R).toFixed(1)} m up over ${hill(normalize(e))} m of land`
  );
  assert.ok(angle(chaseSight(hilly).dir, before) < 1e-6, 'its look unchanged');
});

test("by the storm, looked as low as it goes or in the ship's sunk shot, the eye stays under its cloud; in the calm it is not drawn in", () => {
  const calmOf = (meters: number, ahead: number) => ({
    center: along(up, north, ahead).p,
    radius: meters / R,
  });
  const height = (c: Chase) => length(chaseEye(c).position) - R;
  const settle = (
    c: Chase,
    cap: ReturnType<typeof calmOf> | null,
    y = 0,
    shot = {}
  ) => {
    for (let i = 0; i < 90; i++)
      followChase(
        c,
        pose(up, north),
        { x: 0, y: i === 0 ? y : 0 },
        1 / 30,
        i / 30,
        cap,
        shot
      );
  };
  for (const [cap, y, shot] of [
    [calmOf(75, 0), 0, {}],
    [calmOf(75, 0), 5000, {}],
    [calmOf(75, 0), 0, endingShot('sunk', 10)],
    [calmOf(20, 60), 0, {}],
  ] as const) {
    const chase = chaseOf(flat, calm);
    resetChase(chase, pose(up, north), 0);
    settle(chase, cap, y, shot);
    const inside = toEdge(chaseEye(chase).position, cap);
    assert.ok(
      height(chase) < STORM_CLOUD.lowest || inside > STORM_CLOUD.out,
      `${height(chase).toFixed(1)} m up, ${inside.toFixed(1)} m into the calm`
    );
  }
  const far = chaseOf(flat, calm);
  resetChase(far, pose(up, north), 0);
  settle(far, calmOf(400, 0), 5000);
  assert.ok(
    height(far) > STORM_CLOUD.lowest + 10,
    `${height(far).toFixed(1)} m up`
  );
});
