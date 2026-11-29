import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  paceOf,
  raced,
  startRace,
  type RaceEvent,
  type RaceScreen,
} from '../../src/app/race-screen.ts';
import type { End } from '../../src/play/status.ts';
import { MOTION } from '../../src/ui/base/tokens.ts';

const end = (o: Partial<End>): End => ({
  how: 'shot',
  gun: null,
  place: 4,
  of: 8,
  share: 0,
  afloat: 3,
  settled: false,
  over: false,
  ...o,
});

function run(state: RaceScreen, ...events: RaceEvent[]) {
  const effects: string[] = [];
  for (const e of events) {
    const next = raced(state, e);
    state = next.state;
    effects.push(...next.effects.map((f) => f.type));
  }
  return { state, effects };
}

const sunk = () => run(startRace(), { type: 'Ended', end: end({}) }).state;

test('a race starts sailing, unpaused and not yet begun', () => {
  const s = startRace();
  assert.equal(s.phase, 'sailing');
  assert.equal(s.paused, false);
  assert.equal(s.begun, false);
  assert.equal(paceOf(s, 0), 1);
});

test('beginning marks the race begun and starts it', () => {
  const { state, effects } = run(startRace(), { type: 'Begin' });
  assert.equal(state.begun, true);
  assert.deepEqual(effects, ['begin']);
});

test('pausing while sailing opens the pause with forfeit, and pace drops to nothing', () => {
  const { state } = run(startRace(), { type: 'Pause', tapped: true });
  const { effects } = raced(startRace(), { type: 'Pause', tapped: true });
  assert.deepEqual(effects, [
    { type: 'openPause', forfeit: true, tapped: true, shows: true },
  ]);
  assert.equal(state.paused, true);
  assert.equal(state.sheet, 'paused');
  assert.equal(paceOf(state, 1e9), 0);
});

test('pausing twice, or once the race is settling or over, does nothing', () => {
  const paused = run(startRace(), { type: 'Pause', tapped: false }).state;
  assert.deepEqual(raced(paused, { type: 'Pause', tapped: true }).effects, []);
  const settling = run(
    sunk(),
    { type: 'Result' },
    { type: 'Pause', tapped: true }
  );
  assert.deepEqual(settling.effects, ['settle']);
  assert.equal(settling.state.paused, false);
});

test('pausing once sunk offers no forfeit', () => {
  const { effects } = raced(sunk(), { type: 'Pause', tapped: false });
  assert.deepEqual(effects, [
    { type: 'openPause', forfeit: false, tapped: false, shows: true },
  ]);
});

test('resuming eases the pace back in over the release', () => {
  const at = 5000;
  const { state } = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Resume', at }
  );
  assert.equal(state.paused, false);
  assert.equal(state.sheet, 'playing');
  assert.equal(paceOf(state, at), 0);
  assert.equal(paceOf(state, at + MOTION.paused.release / 2), 0.5);
  assert.equal(paceOf(state, at + MOTION.paused.release * 2), 1);
});

test('replay from the pause resumes and replays the guide', () => {
  const { state, effects } = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Replay', at: 100 }
  );
  assert.equal(state.paused, false);
  assert.equal(state.sheet, 'playing');
  assert.equal(state.released, 100);
  assert.deepEqual(effects, ['openPause', 'closePause', 'replayGuide']);
});

test('forfeiting resumes at full pace at once and forfeits the game', () => {
  const { state, effects } = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Forfeit' }
  );
  assert.equal(state.forfeited, true);
  assert.equal(state.sheet, 'playing');
  assert.equal(paceOf(state, 0), 1);
  assert.deepEqual(effects, ['openPause', 'closePause', 'forfeitGame']);
});

test('a gust asked for without enough wind is remembered as refused', () => {
  const s = run(
    startRace(),
    { type: 'Gust', short: false },
    { type: 'Gust', short: true },
    { type: 'Gust', short: false }
  ).state;
  assert.equal(s.refused, true);
});

test('being sunk while sailing lifts any pause and turns to watching the sinking', () => {
  const { state, effects } = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Ended', end: end({}) }
  );
  assert.equal(state.phase, 'sunk');
  assert.equal(state.paused, false);
  assert.equal(state.sheet, 'paused');
  assert.deepEqual(effects, ['openPause', 'sink']);
});

test('once the sinking settles the menu is offered, once', () => {
  const { state, effects } = run(
    sunk(),
    { type: 'Ended', end: end({ settled: true }) },
    { type: 'Ended', end: end({ settled: true }) }
  );
  assert.equal(state.offered, true);
  assert.deepEqual(effects, ['offer']);
});

test('watching the leader is only from the sunk menu', () => {
  assert.deepEqual(raced(startRace(), { type: 'Watch' }).effects, []);
  const { state, effects } = run(sunk(), { type: 'Watch' }, { type: 'Watch' });
  assert.equal(state.phase, 'watching');
  assert.deepEqual(effects, ['watchLeader']);
});

test('asking for the result settles the race, from sunk or watching only', () => {
  assert.deepEqual(raced(startRace(), { type: 'Result' }).effects, []);
  const watched = run(sunk(), { type: 'Watch' }, { type: 'Result' });
  assert.equal(watched.state.phase, 'settling');
  assert.deepEqual(watched.effects, ['watchLeader', 'settle']);
});

test('a win is judged once and the race finishes when it settles', () => {
  const won = end({ how: 'won', place: 1 });
  const { state, effects } = run(
    startRace(),
    { type: 'Ended', end: won },
    { type: 'Ended', end: won },
    { type: 'Ended', end: { ...won, settled: true } }
  );
  assert.equal(state.phase, 'over');
  assert.equal(state.judged, true);
  assert.deepEqual(effects, ['judge', 'finish']);
});

test('a race that is over finishes straight from the sinking, judged', () => {
  const { state, effects } = run(sunk(), {
    type: 'Ended',
    end: end({ over: true }),
  });
  assert.equal(state.phase, 'over');
  assert.deepEqual(effects, ['judge', 'finish']);
});

test('finishing says whether it came from settling, and finishes only once', () => {
  const settling = run(sunk(), { type: 'Result' }).state;
  const done = raced(settling, { type: 'Done' });
  assert.deepEqual(done.effects, [
    { type: 'finish', forfeited: false, settling: true },
  ]);
  assert.deepEqual(raced(done.state, { type: 'Done' }).effects, []);
  const sailing = raced(startRace(), { type: 'Done' });
  assert.deepEqual(sailing.effects, [
    { type: 'finish', forfeited: false, settling: false },
  ]);
});

test('a forfeited race finishes as forfeited', () => {
  const s = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Forfeit' }
  ).state;
  assert.deepEqual(raced(s, { type: 'Done' }).effects, [
    { type: 'finish', forfeited: true, settling: false },
  ]);
});

test('ends while settling or over change nothing but the judging', () => {
  const settling = run(sunk(), { type: 'Result' }).state;
  const { state, effects } = run(settling, {
    type: 'Ended',
    end: end({ over: true, settled: true }),
  });
  assert.equal(state.phase, 'settling');
  assert.deepEqual(effects, ['judge']);
});

test('a race starts with the pause sheet and the map both closed', () => {
  const s = startRace();
  assert.equal(s.sheet, 'playing');
  assert.equal(s.map, false);
});

test('resume, replay and forfeit do nothing unless the pause sheet is open', () => {
  for (const e of [
    { type: 'Resume', at: 5 },
    { type: 'Replay', at: 5 },
    { type: 'Forfeit' },
  ] as const) {
    const { state, effects } = raced(startRace(), e);
    assert.deepEqual(effects, [], e.type);
    assert.deepEqual(state, startRace(), e.type);
  }
});

test('resuming closes the pause sheet, once', () => {
  const { state, effects } = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Resume', at: 7 },
    { type: 'Resume', at: 9 }
  );
  assert.equal(state.released, 7);
  assert.deepEqual(effects, ['openPause', 'closePause']);
});

test('settings open from the paused card only, and back returns to the card', () => {
  assert.deepEqual(raced(startRace(), { type: 'Settings' }).effects, []);
  const { state, effects } = run(
    startRace(),
    { type: 'Pause', tapped: true },
    { type: 'Settings' },
    { type: 'Settings' }
  );
  assert.equal(state.sheet, 'settings');
  assert.equal(state.paused, true);
  assert.deepEqual(effects, ['openPause', 'showSettings']);
  const back = run(state, { type: 'Back' }, { type: 'Back' });
  assert.equal(back.state.sheet, 'paused');
  assert.deepEqual(back.effects, ['hideSettings']);
});

test('resuming from the settings closes the whole sheet', () => {
  const { state, effects } = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Settings' },
    { type: 'Resume', at: 3 }
  );
  assert.equal(state.sheet, 'playing');
  assert.equal(state.paused, false);
  assert.deepEqual(effects, ['openPause', 'showSettings', 'closePause']);
});

test('a sinking under the pause sheet leaves the sheet up, so pausing again does not open it twice', () => {
  const { state, effects } = run(
    startRace(),
    { type: 'Pause', tapped: false },
    { type: 'Ended', end: end({}) }
  );
  assert.equal(state.sheet, 'paused');
  assert.deepEqual(effects, ['openPause', 'sink']);
  const again = raced(state, { type: 'Pause', tapped: true });
  assert.deepEqual(again.effects, [
    { type: 'openPause', forfeit: false, tapped: true, shows: false },
  ]);
  assert.equal(again.state.sheet, 'paused');
  const resumed = run(again.state, { type: 'Resume', at: 4 });
  assert.equal(resumed.state.sheet, 'playing');
  assert.deepEqual(resumed.effects, ['closePause']);
});

test('the map opens each time it is asked for and closes when the globe is shut', () => {
  const { state, effects } = run(startRace(), { type: 'Map' }, { type: 'Map' });
  assert.equal(state.map, true);
  assert.deepEqual(effects, ['showMap', 'showMap']);
  const shut = run(state, { type: 'CloseMap' }, { type: 'CloseMap' });
  assert.equal(shut.state.map, false);
  assert.deepEqual(shut.effects, ['closeMap']);
});

test('sinking and settling take the map down', () => {
  const sinking = run(
    startRace(),
    { type: 'Map' },
    { type: 'Ended', end: end({}) }
  );
  assert.equal(sinking.state.map, false);
  const settling = run(sinking.state, { type: 'Map' }, { type: 'Result' });
  assert.equal(settling.state.map, false);
  assert.deepEqual(settling.effects, ['showMap', 'settle']);
});
