import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  type Table,
  beginRefereeing,
  refereeOf,
  refereed,
  switchShip,
  watchShips,
} from '../../src/play/referee.ts';
import { PLAYER, type Sunk } from '../../src/sim/match.ts';

type Seen = Parameters<Table['view']>[0];

function table(alive: number[]) {
  const sinkings: Sunk[] = [],
    seen: Seen[] = [];
  const game: Table = {
    view: (v) => void seen.push(v),
    alive: () => alive.filter((id) => !sinkings.some((k) => k.id === id)),
    race: () => ({ teams: alive.map((id) => id), over: false, place: 0 }),
    sinkings: () => sinkings,
    share: () => 0,
  };
  const sink = (id: number, by: number | null) =>
    sinkings.push({ id, by, cause: 'shot', gun: null });
  return { game, seen, sink, watched: () => seen.at(-1)?.watch };
}

test('watching after sinking follows the leader until the player switches, then the arrows decide', () => {
  const t = table([PLAYER, 1, 2, 3]);
  const referee = refereeOf(t.game);
  beginRefereeing(referee);
  t.sink(PLAYER, 2);
  refereed(referee, 0.1);
  watchShips(referee, () => 3);
  assert.equal(t.watched(), 3);
  switchShip(referee, 1);
  assert.equal(t.watched(), 1, 'the arrows step on from the ship shown');
  switchShip(referee, 1);
  assert.equal(t.watched(), 2);
  switchShip(referee, -1);
  assert.equal(t.watched(), 1);
  refereed(referee, 0.1);
  assert.equal(t.watched(), 1, 'the leader no longer takes the camera back');
});

test('the arrows do nothing until the player chooses to watch', () => {
  const t = table([PLAYER, 1, 2]);
  const referee = refereeOf(t.game);
  beginRefereeing(referee);
  switchShip(referee, 1);
  assert.equal(t.watched(), PLAYER);
  t.sink(PLAYER, 1);
  refereed(referee, 0.1);
  const before = t.seen.length;
  switchShip(referee, 1);
  assert.equal(t.seen.length, before);
});
