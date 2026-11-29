import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runMatch, type MatchScenario } from '../../../tools/sim/match.ts';

const MATCH: MatchScenario = { kind: 'match', match: 1, seconds: 60 };
const DUEL: MatchScenario = {
  kind: 'match',
  match: 4,
  teams: 2,
  perTeam: 1,
  close: true,
};

const jsonl = (path: string): Record<string, unknown>[] =>
  readFileSync(path, 'utf8')
    .trimEnd()
    .split('\n')
    .map((l) => JSON.parse(l));

test('determinism: a scenario sails the same twice, to the bit; another match does not', () => {
  const a = runMatch(MATCH),
    b = runMatch(MATCH);
  assert.equal(a.hash, b.hash);
  assert.deepEqual(a.account.ships, b.account.ships);
  assert.notEqual(runMatch({ ...MATCH, match: 2 }).hash, a.hash);
  assert.equal(runMatch(DUEL).hash, runMatch(DUEL).hash);
});

test('a match writes its record: events from start to end, every ship each second, the summary', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sim-'));
  const s = runMatch(DUEL, dir);
  assert.equal(s.end, 'race decided');
  assert.equal(s.invariants.broken, 0);
  assert.ok(s.figures.hitRate.shots > 0, 'the two fought');
  const events = jsonl(join(dir, 'events.jsonl'));
  assert.equal(events[0].type, 'start');
  assert.equal(events.at(-1)!.type, 'end');
  assert.equal(events.at(-1)!.hash, s.hash);
  for (const e of events)
    assert.ok(
      typeof e.t === 'number' &&
        typeof e.step === 'number' &&
        typeof e.type === 'string'
    );
  for (const type of ['shot', 'hit', 'sunk', 'storm', 'mind'])
    assert.ok(
      events.some((e) => e.type === type),
      type
    );
  const ships = jsonl(join(dir, 'ships.jsonl'));
  assert.ok(ships.length >= 2 * Math.floor(s.seconds));
  for (const k of ships)
    assert.ok(
      Array.isArray(k.at) &&
        typeof k.hull === 'number' &&
        typeof k.id === 'number'
    );
  const summary = JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8'));
  assert.equal(summary.hash, s.hash);
  assert.equal(summary.files.events, events.length);
});

test('a match split by Gunnery counts each side: the sides share every shot, and the split changes the match', () => {
  const even: MatchScenario = {
      kind: 'match',
      match: 3,
      teams: 8,
      close: true,
      seconds: 90,
    },
    plain = runMatch(even),
    split = runMatch({ ...even, gunnery: [20, 1] });
  assert.equal(plain.sides, null);
  assert.ok(split.sides);
  assert.deepEqual(
    split.sides.map((k) => k.gunnery),
    [20, 1]
  );
  const [sharp, green] = split.sides;
  assert.equal(sharp.shots + green.shots, split.figures.hitRate.shots);
  assert.equal(sharp.landed + green.landed, split.figures.hitRate.landed);
  assert.ok(sharp.shots > 0 && green.shots > 0);
  assert.notEqual(split.hash, plain.hash);
});
