import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  guided,
  showing,
  startGuide,
  waiting,
  type GuideEvent,
  type GuideState,
  type Line,
  type Look,
} from '../../../src/ui/guide/guide-state.ts';
import { MOTION } from '../../../src/ui/base/tokens.ts';

const { chain, linger } = MOTION.guide;

const line = (key: string, closes: string | null = null): Line => ({
  key,
  at: `at-${key}`,
  says: `says ${key}`,
  closes,
});

const welcome = line('lobby.welcome', 'team'),
  race = line('lobby.race', 'sail');

const everywhere: Look = () => 'still';
const nowhere: Look = () => null;

function run(state: GuideState, ...events: GuideEvent[]) {
  const marked: string[] = [];
  for (const event of events) {
    const next = guided(state, event);
    state = next.state;
    if (next.marked !== null) marked.push(next.marked);
  }
  return { state, marked };
}

const heard = (
  lines: readonly Line[],
  at = 0,
  seen: readonly string[] = [],
  screen = 'lobby'
): GuideEvent => ({ type: 'Heard', screen, lines, seen, at });

const ticked = (at: number, look: Look = everywhere): GuideEvent => ({
  type: 'Ticked',
  at,
  look,
});

test('a guide that has heard nothing says nothing and waits for nothing', () => {
  const state = startGuide();
  assert.equal(showing(state), null);
  assert.equal(waiting(state), false);
  assert.equal(state.next, null);
});

test('hearing an unseen line asks for a look one chain later', () => {
  const { state } = run(startGuide(), heard([welcome], 100));
  assert.equal(waiting(state), true);
  assert.equal(state.next, 100 + chain);
  assert.equal(showing(state), null);
});

test('on the look the first unseen line whose anchor stands still is said', () => {
  const moving: Look = (at) => (at === welcome.at ? 'moving' : 'still');
  const { state } = run(
    startGuide(),
    heard([welcome, race], 0),
    ticked(chain, moving)
  );
  assert.equal(showing(state), race.key);
  assert.equal(state.next, 2 * chain);
});

test('looks keep their beat: a look seen a frame late does not put the next one later', () => {
  const moving: Look = () => 'moving';
  const { state } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain + 15, moving),
    ticked(2 * chain + 30, moving)
  );
  assert.equal(showing(state), null);
  assert.equal(state.next, 3 * chain);
});

test('looks missed while no frames came are skipped, not caught up', () => {
  const moving: Look = () => 'moving';
  const { state } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(5 * chain + 30, moving)
  );
  assert.equal(state.next, 6 * chain);
});

test('a line hushed on a late look rests a whole chain from that look', () => {
  const { state } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    ticked(2 * chain + 15, nowhere)
  );
  assert.equal(showing(state), null);
  assert.equal(state.next, 3 * chain + 15);
  assert.equal(state.rest, 3 * chain + 15);
});

test('a seen line, or one with no anchor, is passed over', () => {
  const { state } = run(
    startGuide(),
    heard([welcome, race], 0, [welcome.key]),
    ticked(chain, (at) => (at === race.at ? null : 'still'))
  );
  assert.equal(showing(state), null);
  assert.equal(waiting(state), true);
});

test('acting on what the line points at closes it and marks it seen', () => {
  const { state, marked } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    { type: 'Acted', name: 'team-driver', at: chain + 10 }
  );
  assert.equal(showing(state), null);
  assert.deepEqual(marked, [welcome.key]);
  assert.deepEqual(state.known, [welcome.key]);
});

test('acting on something else leaves the line up', () => {
  const { state, marked } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    { type: 'Acted', name: 'teams', at: chain + 10 },
    { type: 'Acted', name: null, at: chain + 20 }
  );
  assert.equal(showing(state), welcome.key);
  assert.deepEqual(marked, []);
});

test('after a line closes the next waits a chain before it opens', () => {
  const { state } = run(
    startGuide(),
    heard([welcome, race], 0),
    ticked(chain),
    { type: 'Tapped', at: 500 },
    ticked(500 + chain - 1)
  );
  assert.equal(showing(state), null);
  assert.equal(state.rest, 500 + chain);
  assert.equal(showing(run(state, ticked(500 + chain)).state), race.key);
});

test('a tap on the bubble closes it, and a line already known is not marked twice', () => {
  const { marked } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    { type: 'Tapped', at: 1000 },
    { type: 'Tapped', at: 1001 }
  );
  assert.deepEqual(marked, [welcome.key]);
});

test('a line whose anchor goes away is hushed, not marked', () => {
  const { state, marked } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    ticked(2 * chain, nowhere)
  );
  assert.equal(showing(state), null);
  assert.deepEqual(marked, []);
  assert.equal(state.rest, 2 * chain + chain);
});

test('a line no longer heard is hushed on the next look', () => {
  const { state } = run(
    startGuide(),
    heard([welcome, race], 0),
    ticked(chain),
    heard([race], chain + 5),
    ticked(2 * chain)
  );
  assert.equal(showing(state), null);
});

test('a new screen takes the line down at once, with no rest', () => {
  const { state } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    heard([race], chain + 1, [], 'team')
  );
  assert.equal(showing(state), null);
  assert.equal(state.rest, 0);
  assert.equal(state.screen, 'team');
});

test('hearing again replaces what is known with what the career has seen', () => {
  const { state } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    { type: 'Tapped', at: 600 },
    heard([welcome], 700, [])
  );
  assert.deepEqual(state.known, []);
});

test('a lingering guide closes a line by itself once it has been up long enough', () => {
  const { state, marked } = run(
    startGuide({ linger: true }),
    heard([welcome], 0, [], 'sea'),
    ticked(chain),
    ticked(chain + linger - 1)
  );
  assert.equal(showing(state), welcome.key);
  const later = run(state, ticked(chain + linger));
  assert.equal(showing(later.state), null);
  assert.deepEqual([...marked, ...later.marked], [welcome.key]);
});

test('a guide that does not linger keeps its line up', () => {
  const { state } = run(
    startGuide(),
    heard([welcome], 0),
    ticked(chain),
    ticked(chain + 10 * linger)
  );
  assert.equal(showing(state), welcome.key);
});

test('replay says the shown lines in turn, seen or not, and closes one that is up', () => {
  const replay = (at: number): GuideEvent => ({
    type: 'Replay',
    at,
    look: everywhere,
  });
  let { state } = run(startGuide(), heard([welcome, race], 0, [welcome.key]));
  const said: (string | null)[] = [];
  for (const at of [10, 20, 30, 40, 50]) {
    state = run(state, replay(at)).state;
    said.push(showing(state));
  }
  assert.deepEqual(said, [welcome.key, null, race.key, null, welcome.key]);
});

test('replay with nothing on screen to point at does nothing', () => {
  const { state } = run(startGuide(), heard([welcome], 0), {
    type: 'Replay',
    at: 10,
    look: nowhere,
  });
  assert.equal(showing(state), null);
  assert.equal(state.replayed, 0);
});

test('a new screen starts replay from its first line again', () => {
  const replay: GuideEvent = { type: 'Replay', at: 10, look: everywhere };
  const { state } = run(
    startGuide(),
    heard([welcome, race], 0),
    replay,
    replay,
    heard([welcome, race], 20, [], 'team'),
    replay
  );
  assert.equal(showing(state), welcome.key);
});

test('with nothing up and nothing due the guide stops asking for looks', () => {
  const { state } = run(
    startGuide(),
    heard([welcome], 0, [welcome.key]),
    ticked(chain)
  );
  assert.equal(state.next, null);
});
