import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, mooredAt } from '../../src/play/game.ts';
import { IDLE, type Thumbs } from '../../src/play/thumbs.ts';
import { teamLook } from '../../src/play/dressing.ts';
import { CASCADES } from '../../src/planet/sea/cascades.ts';
import { FREQUENCY, anchors, icosphere } from '../../src/planet/lattice.ts';
import { MEAN, SWING } from '../../src/planet/sky/weather.ts';
import { SEED, createWorld } from '../../src/planet/world.ts';
import { navGridFrom } from '../../src/sim/route.ts';
import { measureWaters } from '../../src/sim/depths.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import type { Vec3 } from '../../src/math/sphere.ts';
import { EVEN_SHIP, setupOf } from '../sim/setups.ts';

const world = createWorld(SEED, MEAN, SWING, 16.3);
const sea = anchors(icosphere(FREQUENCY), world.wind, CASCADES[0]);
const depths = measureWaters((p: Vec3) => -world.planet.height(p));
const charts = { chart: navGridFrom(depths), water: depths.water };
const made = () =>
  createGame(
    world,
    mooredAt(world, sea, charts, world.planet.start, EVEN_SHIP),
    world.planet.start,
    EVEN_SHIP
  );

function canonical(value: unknown): string {
  if (value === null || value === undefined) return 'n';
  if (typeof value === 'number')
    return Number.isFinite(value) ? value.toPrecision(12) : String(value);
  if (typeof value === 'boolean' || typeof value === 'string')
    return JSON.stringify(value);
  if (typeof value === 'function') return 'f';
  if (ArrayBuffer.isView(value))
    return canonical(Array.from(value as unknown as ArrayLike<number>));
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value instanceof Map)
    return canonical(Object.fromEntries([...value.entries()]));
  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([a], [b]) => (a < b ? -1 : 1)
  );
  return `{${entries.map(([k, v]) => `${k}:${canonical(v)}`).join(',')}}`;
}

function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

const thumbsAt = (frame: number): Thumbs => ({
  stick:
    frame % 240 < 160
      ? {
          x: Math.sin(frame / 37),
          y: 0.6 + 0.4 * Math.cos(frame / 53),
          center: null,
        }
      : null,
  look: {
    x: frame % 90 < 30 ? 2 * Math.sin(frame / 11) : 0,
    y: frame % 90 < 30 ? Math.cos(frame / 13) : 0,
    held: frame % 90 < 30,
  },
  fire: frame % 50 < 20,
  heal: frame % 400 === 300 ? 0 : null,
  gust: frame % 300 === 120,
});

function record(): string[] {
  const game = made(),
    lines: string[] = [];
  const take = (label: string) =>
    lines.push(
      `${label} ${fingerprint(canonical(game.snapshot()))} ${fingerprint(canonical(game.status(1180, 820)))} ${fingerprint(canonical(game.kit()))} ${canonical([game.steering(), game.share(), game.leader(), game.rival(), game.race(), game.done(), game.alive(), game.sinkings()])}`
    );
  for (let f = 0; f < 90; f++) {
    game.step(1 / 60, thumbsAt(f));
    if (f % 15 === 0) take(`lobby ${f}`);
  }
  game.stage({ framing: { center: [0.2, -0.1], size: 0.7 }, focus: 'sails' });
  game.moor(true, -1);
  game.wear(LIVERY);
  game.arm('mortar');
  game.jolt('built');
  for (let f = 0; f < 60; f++) {
    game.step(1 / 60, thumbsAt(f));
    if (f % 15 === 0) take(`staged ${f}`);
  }
  game.start(setupOf(7, { player: true, teams: 6 }), [LIVERY]);
  for (let f = 0; f < 1500; f++) {
    game.step(f % 7 === 0 ? 1 / 30 : 1 / 60, thumbsAt(f));
    if (f % 50 === 0) take(`race ${f}`);
  }
  game.view({ watch: 1, hands: false, look: true, end: null });
  for (let f = 0; f < 120; f++) {
    game.step(1 / 60, IDLE);
    if (f % 30 === 0) take(`watching ${f}`);
  }
  game.view({ watch: 0, hands: false, look: false, end: 'sunk' });
  for (let f = 0; f < 120; f++) {
    game.step(1 / 60, IDLE);
    if (f % 30 === 0) take(`ending ${f}`);
  }
  let budget = 900;
  const seconds = game.hasten(() => budget-- > 0);
  take(`hastened ${seconds.toFixed(6)}`);
  game.anchor();
  for (let f = 0; f < 30; f++) {
    game.step(1 / 60, thumbsAt(f));
    if (f % 15 === 0) take(`anchored ${f}`);
  }
  return lines;
}

test('a scripted game in the lobby, at a race, watching, ending, hastened and anchored again draws and reports the same frames, run after run', () => {
  const lines = record();
  assert.deepEqual(record(), lines);
  assert.equal(fingerprint(lines.join('\n')), '320fc375');
});

test('a game is made around its play state as the root hands it: moored in the lobby, or already at sea and at the helm', () => {
  const moored = mooredAt(world, sea, charts, world.planet.start, EVEN_SHIP);
  assert.equal(moored.state.anchored(), true);
  assert.equal(
    createGame(world, moored, world.planet.start, EVEN_SHIP).steering(),
    false
  );
  const race = setupOf(7, { player: true, teams: 6 }),
    afloat = mooredAt(world, sea, charts, world.planet.start, EVEN_SHIP);
  afloat.state.start(race, teamLook(race, [LIVERY]));
  assert.equal(afloat.state.anchored(), false);
  const game = createGame(world, afloat, world.planet.start, EVEN_SHIP);
  assert.equal(game.steering(), true, 'no flight in from the lobby');
  assert.deepEqual(game.alive(), afloat.state.alive());
  game.start(race, [LIVERY]);
  assert.equal(game.steering(), false, 'a race the game starts flies in');
});
