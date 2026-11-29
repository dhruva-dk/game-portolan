import {
  add,
  along,
  bearingAt,
  cross,
  dot,
  normalize,
} from '../../src/math/sphere.ts';
import { IDLE } from '../../src/play/thumbs.ts';
import { atSea, strew, type DressedShip, type Held } from '../play/debug.ts';
import { rigged } from '../sim/debug.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import { RARITIES } from '../../src/sim/gun-kinds.ts';
import { PLAYER } from '../../src/sim/match.ts';
import type { Played } from './bench.ts';
import { degrees, number, params } from './params.ts';
import type { Stage } from './plan.ts';
import { raceSetup, teamLiveries } from './race-setup.ts';
import { beginRefereeing, refereed } from '../../src/play/referee.ts';

export function sinkPlayerShip({ game, held }: Played) {
  const by = game.alive().find((id) => id !== PLAYER);
  held.state.sink(
    PLAYER,
    by !== undefined && params().get('by') !== 'storm' ? by : null
  );
}

export function sinkMate({ game, held }: Played) {
  const mate = game.status().race?.mates[0];
  if (mate) held.state.sink(mate.id, null);
}

export function downOne({ game, held }: Played) {
  const one = game.alive().find((id) => id !== PLAYER);
  if (one !== undefined) held.state.sink(one, PLAYER);
}

export function winPlayerShip({ game, held }: Played) {
  const others = game.alive().filter((id) => id !== PLAYER);
  others.forEach((id, i) =>
    held.state.sink(
      id,
      i === others.length - 1 ? PLAYER : others[others.length - 1]
    )
  );
}

export function kit(p: Played) {
  const { game, held } = p,
    { at, heading } = game.status(),
    step = () => game.step(STEP, IDLE);
  strew(held.match(), at, ['common', 'rare', 'epic']);
  step();
  strew(held.match(), along(at, heading, 3).p, ['legendary']);
  step();
}

function stock(p: Played) {
  const { game, held } = p,
    { at, heading, facing } = game.status();
  if (params().get('kit') === '') kit(p);
  const heals = (params().get('heals') ?? '')
    .split(',')
    .flatMap((r) => RARITIES.filter((k) => k === r));
  if (heals.length) {
    strew(held.match(), at, heals);
    game.step(STEP, IDLE);
  }
  const row = params().has('loot') ? number('loot', 0) : 0;
  if (row > 0) {
    RARITIES.forEach((g, i) => {
      const side = Math.tan(
        ((i - (RARITIES.length - 1) / 2) * 7 * Math.PI) / 180
      );
      strew(
        held.match(),
        along(at, normalize(add(facing, cross(at, facing), side)), row).p,
        [g]
      );
    });
  } else if (params().has('loot')) {
    [25, 50, 90, 140, 200, 250, 300, 350, 420].forEach((m, i) => {
      const side = (i % 2 ? 1 : -1) * (0.45 - 0.035 * i),
        turned = normalize(add(heading, cross(at, heading), side));
      strew(held.match(), along(at, turned, m).p, [
        RARITIES[i % RARITIES.length],
      ]);
    });
  }
}

function drive({ game, held }: Played, legs: string) {
  const began = game.status().at;
  for (const leg of legs.split(';').filter(Boolean)) {
    const [b, throttle, seconds] = leg.split(',').map(Number);
    held.steer((s) => ({ course: bearingAt(s.at, b * degrees), throttle }));
    for (let i = 0; i < Math.round(seconds / STEP); i++) game.step(STEP, IDLE);
  }
  if (params().has('inward')) {
    const { next, eye } = game.status(),
      goal = (next ?? eye).center;
    held.steer((s) => ({
      course: add(goal, s.at, -dot(goal, s.at)),
      throttle: 1,
    }));
    for (let i = 0; i < Math.round(number('inward', 0) / STEP); i++)
      game.step(STEP, IDLE);
    held.steer((s) => ({ course: s.heading, throttle: 0 }));
  }
  if (params().has('homeward'))
    held.steer((s) => ({ course: add(began, s.at, -1), throttle: 1 }));
  if (!params().has('flood')) return;
  held.steer((s) => ({ course: add(began, s.at, -1), throttle: 1 }));
  const closed = () =>
    game
      .snapshot()
      .sea?.changes.some((k) => k.kind === 'claim' && k.ship === PLAYER);
  for (let i = 0; i < 30 / STEP && !closed(); i++) game.step(STEP, IDLE);
  for (let i = 0; i < Math.round(number('flood', 0) / STEP); i++)
    game.step(STEP, IDLE);
}

export function placeSea(held: Held, others: readonly DressedShip[], s: Stage) {
  if (params().has('race')) return;
  const race = raceSetup(s.name, s.world.seed, undefined, s.gun);
  atSea(held, race, others, s.rig ?? undefined);
}

export function stageSea(p: Played, others: readonly DressedShip[], s: Stage) {
  const { game, held, referee } = p,
    { rig } = s;
  const screen = params().get('screen') ?? 'match';
  if (params().has('race')) {
    const teams = number('race', 0) || undefined,
      race = raceSetup(s.name, s.world.seed, teams, s.gun),
      liveries = teamLiveries(race, game.worn());
    if (rig) held.next((m) => rigged(m.state, rig));
    game.start(race, liveries);
    beginRefereeing(referee);
    p.go('match');
  } else {
    drive(p, params().get('drive') ?? '');
    beginRefereeing(referee);
    if (screen === 'sunk' || screen === 'spectate' || screen === 'over')
      sinkPlayerShip(p);
    if (screen === 'over')
      others.forEach((_, i) => i > 0 && held.state.sink(i + 1, 1));
    if (screen === 'won') winPlayerShip(p);
    if (screen === 'spectate') refereed(referee, 0);
    p.go(
      screen === 'sunk' || screen === 'spectate' || screen === 'over'
        ? screen
        : 'match'
    );
  }
  if (screen === 'match') stock(p);
  if (params().get('fire') === '') game.step(0, { ...IDLE, fire: true });
  for (let t = 0; t < number('ahead', 0); t += 0.1) {
    game.step(0.1, IDLE);
    refereed(referee, 0.1);
  }
  if (screen === 'map' || params().has('map')) p.map();
}
