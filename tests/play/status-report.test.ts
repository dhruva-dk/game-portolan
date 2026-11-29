import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusAt, statusReportOf } from '../../src/play/status-report.ts';
import { anchorDropped, playStateOf } from '../../src/play/matches.ts';
import { ARRIVAL_CAMERA } from '../../src/play/tuning.ts';
import { SHIELD } from '../../src/sim/tuning.ts';
import { watersAt } from '../../tools/sim/waters.ts';
import { landOf, planetOf } from '../../src/planet/land/land.ts';
import { SEED } from '../../src/planet/world.ts';
import { R, bearingAt, scale, type Vec3 } from '../../src/math/sphere.ts';
import type { Eye } from '../../src/render/snapshot.ts';
import { EVEN_SHIP } from '../sim/setups.ts';
import { createMatch } from '../../src/sim/engine.ts';

const planet = planetOf(SEED, landOf(SEED));
const waters = watersAt(planet);
const start = planet.start;
const eye: Eye = {
  kind: 'air',
  position: scale(start.at, R + 60),
  orientation: [0, 0, 0, 1],
  fov: 60,
};
const ahead = bearingAt(start.at, start.bearing);
const lens = {
  eye: () => eye,
  axes: () => ({ ahead }),
  sight: () => ({ from: eye.position, dir: ahead }),
};
const last = { position: scale(start.at, R), forward: ahead, up: start.at };

function reportAt(arrival: number | null, steering: boolean) {
  const state = anchorDropped(
    playStateOf(waters, start, EVEN_SHIP, createMatch),
    start
  );
  const sr = statusReportOf(
    start,
    EVEN_SHIP,
    { depth: waters.depth, rises: waters.rises },
    lens
  );
  return statusAt(
    sr,
    state,
    { watch: 0, steering, last, arrival, between: 0 },
    1180,
    820
  );
}

test("at anchor the report is the player's own ship: whole, its shield's most, its camera's heading, no reticle unless steering", () => {
  const r = reportAt(null, false);
  assert.equal(r.hull, EVEN_SHIP.hullPoints);
  assert.equal(r.hullMax, EVEN_SHIP.hullPoints);
  assert.equal(r.shieldMax, SHIELD.most);
  assert.equal(r.top, EVEN_SHIP.topSpeed);
  assert.equal(r.facing, ahead);
  assert.equal(r.sunk, false);
  assert.equal(r.reticle, null);
  assert.equal(r.arriving, 0);
  assert.equal(r.gun?.kind, 'cannon');
  assert.equal(r.gun?.ready, 1);
});

test('arriving counts down over the arrival camera, and a steering player is shown a reticle', () => {
  assert.equal(reportAt(0, false).arriving, 1);
  assert.equal(reportAt(ARRIVAL_CAMERA.seconds / 2, false).arriving, 0.5);
  assert.equal(reportAt(ARRIVAL_CAMERA.seconds * 2, false).arriving, 0);
  assert.notEqual(reportAt(null, true).reticle, null);
});

test('the same report is filled each call, not made anew', () => {
  const state = playStateOf(waters, start, EVEN_SHIP, createMatch);
  const sr = statusReportOf(
    start,
    EVEN_SHIP,
    { depth: (p: Vec3) => -planet.height(p), rises: planet.rises },
    lens
  );
  const on = { watch: 0, steering: false, last, arrival: null, between: 0 };
  assert.equal(statusAt(sr, state, on), statusAt(sr, state, on, 1180, 820));
});
