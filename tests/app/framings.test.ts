import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASIDE, BESIDE, LIFTED, cameraFor } from '../../src/app/framings.ts';
import type { Frame, World } from '../../src/app/lobby-frames.ts';
import { PARTS } from '../../src/play/lobby-camera.ts';

const nav = (...stack: Frame[]): World['nav'] => ({ stack, flow: null });
const ship = (stop: number): Frame => ({ screen: 'ship', stop });
const team: Frame = { screen: 'team', enlarged: null, holder: null };
const deal: Frame = { screen: 'deal', role: 'driver', enlarged: null };
const paint: Frame = { screen: 'paint' };
const sponsors: Frame = { screen: 'sponsors' };
const settings: Frame = { screen: 'settings' };

test('opening the ship sets the camera aside, on the part at its stop', () => {
  assert.deepEqual(cameraFor(nav(), nav(ship(2))), {
    framing: ASIDE,
    focus: PARTS[2],
  });
});

test('stepping to another stop moves the focus; staying put leaves the camera', () => {
  assert.deepEqual(cameraFor(nav(ship(2)), nav(ship(5))), {
    framing: ASIDE,
    focus: PARTS[5],
  });
  assert.equal(cameraFor(nav(ship(2)), nav(ship(2))), undefined);
});

test('paint over the ship stands beside it, and closing paint goes back to the stop', () => {
  assert.deepEqual(cameraFor(nav(ship(3)), nav(ship(3), paint)), {
    framing: BESIDE,
  });
  assert.deepEqual(cameraFor(nav(ship(3), paint), nav(ship(3))), {
    framing: ASIDE,
    focus: PARTS[3],
  });
});

test('the team and sponsors lift the camera, and back at the lobby it is let go', () => {
  assert.deepEqual(cameraFor(nav(), nav(team)), { framing: LIFTED });
  assert.equal(cameraFor(nav(team), nav(sponsors)), undefined);
  assert.equal(cameraFor(nav(sponsors), nav()), null);
});

test('screens with no say over the camera leave it where the one below put it', () => {
  assert.equal(cameraFor(nav(team), nav(team, deal)), undefined);
  assert.equal(cameraFor(nav(), nav(settings)), undefined);
  assert.equal(cameraFor(nav(ship(1)), nav(ship(1), settings)), undefined);
});
