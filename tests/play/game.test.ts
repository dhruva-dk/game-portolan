import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, idleAt } from '../../src/play/game.ts';
import { teamLook } from '../../src/play/dressing.ts';
import { raceBegun } from '../../src/play/matches.ts';
import { alive } from '../../src/play/match-reads.ts';
import { anchored } from '../../src/play/outfit.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import { EVEN_SHIP, setupOf } from '../sim/setups.ts';
import { charts, made, playScript, sea, world } from './script.ts';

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

function record(): string[] {
  const game = made(),
    lines: string[] = [];
  playScript(game, (label) =>
    lines.push(
      `${label} ${fingerprint(canonical(game.snapshot()))} ${fingerprint(canonical(game.status(1180, 820)))} ${fingerprint(canonical(game.kit()))} ${canonical([game.steering(), game.share(), game.leader(), game.rival(), game.race(), game.done(), game.alive(), game.sinkings()])}`
    )
  );
  return lines;
}

test('a scripted game in the lobby, at a race, watching, ending, hastened and anchored again draws and reports the same frames, run after run', () => {
  const lines = record();
  assert.deepEqual(record(), lines);
  assert.equal(fingerprint(lines.join('\n')), '320fc375');
});

test('a game is made around its play state as the root hands it: idle in the lobby, or already at sea and at the helm', () => {
  const idle = idleAt(world, sea, charts, world.planet.start, EVEN_SHIP);
  assert.equal(anchored(idle.state), true);
  assert.equal(
    createGame(world, idle, world.planet.start, EVEN_SHIP).steering(),
    false
  );
  const race = setupOf(7, { player: true, teams: 6 }),
    idleToo = idleAt(world, sea, charts, world.planet.start, EVEN_SHIP),
    afloat = {
      ...idleToo,
      state: raceBegun(idleToo.state, race, teamLook(race, [LIVERY])),
    };
  assert.equal(anchored(afloat.state), false);
  const game = createGame(world, afloat, world.planet.start, EVEN_SHIP);
  assert.equal(game.steering(), true, 'no flight in from the lobby');
  assert.deepEqual(game.alive(), alive(afloat.state));
  game.start(race, [LIVERY]);
  assert.equal(game.steering(), false, 'a race the game starts flies in');
});
