import {
  add,
  along,
  bearingAt,
  cross,
  dot,
  normalize,
} from '../../src/math/sphere.ts';
import type { Game } from '../../src/play/game.ts';
import { IDLE } from '../../src/play/player.ts';
import type { Berth } from '../../src/play/state.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import { RARITIES } from '../../src/sim/gun-kinds.ts';
import { PLAYER } from '../../src/sim/match.ts';
import type { Played } from './bench.ts';
import { degrees, number, params } from './params.ts';
import type { Stage } from './plan.ts';
import { raceSetup, teamLiveries } from './race-setup.ts';

export function sinkPlayerShip(game: Game) {
  const by = game.alive().find((id) => id !== PLAYER);
  game.debug.sink(
    PLAYER,
    by !== undefined && params.get('by') !== 'storm' ? by : null
  );
}

export function sinkMate(game: Game) {
  const mate = game.status().race?.mates[0];
  if (mate) game.debug.sink(mate.id, null);
}

export function downOne(game: Game) {
  const one = game.alive().find((id) => id !== PLAYER);
  if (one !== undefined) game.debug.sink(one, PLAYER);
}

export function winPlayerShip(game: Game) {
  const others = game.alive().filter((id) => id !== PLAYER);
  others.forEach((id, i) =>
    game.debug.sink(
      id,
      i === others.length - 1 ? PLAYER : others[others.length - 1]
    )
  );
}

export function kit(game: Game) {
  const { at, heading } = game.status(),
    step = () => game.step(STEP, IDLE);
  game.debug.strew(at, ['common', 'rare', 'epic']);
  step();
  game.debug.strew(along(at, heading, 3).p, ['legendary']);
  step();
}

function stock(game: Game) {
  const { at, heading, facing } = game.status();
  if (params.get('kit') === '') kit(game);
  const held = (params.get('heals') ?? '')
    .split(',')
    .flatMap((r) => RARITIES.filter((k) => k === r));
  if (held.length) {
    game.debug.strew(at, held);
    game.step(STEP, IDLE);
  }
  const row = params.has('loot') ? number('loot', 0) : 0;
  if (row > 0) {
    RARITIES.forEach((g, i) => {
      const side = Math.tan(
        ((i - (RARITIES.length - 1) / 2) * 7 * Math.PI) / 180
      );
      game.debug.strew(
        along(at, normalize(add(facing, cross(at, facing), side)), row).p,
        [g]
      );
    });
  } else if (params.has('loot')) {
    [25, 50, 90, 140, 200, 250, 300, 350, 420].forEach((m, i) => {
      const side = (i % 2 ? 1 : -1) * (0.45 - 0.035 * i),
        turned = normalize(add(heading, cross(at, heading), side));
      game.debug.strew(along(at, turned, m).p, [RARITIES[i % RARITIES.length]]);
    });
  }
}

function drive(game: Game, legs: string) {
  const began = game.status().at;
  for (const leg of legs.split(';').filter(Boolean)) {
    const [b, throttle, seconds] = leg.split(',').map(Number);
    game.debug.holdHelm((s) => ({
      course: bearingAt(s.at, b * degrees),
      throttle,
    }));
    for (let i = 0; i < Math.round(seconds / STEP); i++) game.step(STEP, IDLE);
  }
  if (params.has('inward')) {
    const { next, eye } = game.status(),
      goal = (next ?? eye).center;
    game.debug.holdHelm((s) => ({
      course: add(goal, s.at, -dot(goal, s.at)),
      throttle: 1,
    }));
    for (let i = 0; i < Math.round(number('inward', 0) / STEP); i++)
      game.step(STEP, IDLE);
    game.debug.holdHelm((s) => ({ course: s.heading, throttle: 0 }));
  }
  if (params.has('homeward'))
    game.debug.holdHelm((s) => ({ course: add(began, s.at, -1), throttle: 1 }));
  if (!params.has('flood')) return;
  game.debug.holdHelm((s) => ({ course: add(began, s.at, -1), throttle: 1 }));
  const closed = () =>
    game
      .snapshot()
      .sea?.changes.some((k) => k.kind === 'claim' && k.ship === PLAYER);
  for (let i = 0; i < 30 / STEP && !closed(); i++) game.step(STEP, IDLE);
  for (let i = 0; i < Math.round(number('flood', 0) / STEP); i++)
    game.step(STEP, IDLE);
}

export function stageSea(p: Played, others: readonly Berth[], s: Stage) {
  const { game, referee } = p;
  const screen = params.get('screen') ?? 'match';
  if (params.has('race')) {
    const teams = number('race', 0) || undefined,
      race = raceSetup(s.name, s.world.seed, teams, s.gun),
      liveries = teamLiveries(race, game.worn());
    game.start(race, liveries);
    if (s.rig) game.debug.rig(s.rig, race, liveries);
    referee.begin();
    p.go('match');
  } else {
    game.debug.atSea(p.race, others, s.rig ?? undefined);
    drive(game, params.get('drive') ?? '');
    referee.begin();
    if (screen === 'sunk' || screen === 'spectate' || screen === 'over')
      sinkPlayerShip(game);
    if (screen === 'over')
      others.forEach((_, i) => i > 0 && game.debug.sink(i + 1, 1));
    if (screen === 'won') winPlayerShip(game);
    if (screen === 'spectate') referee.update(0);
    p.go(
      screen === 'sunk' || screen === 'spectate' || screen === 'over'
        ? screen
        : 'match'
    );
  }
  if (screen === 'match') stock(game);
  if (params.get('fire') === '') game.step(0, { ...IDLE, fire: true });
  for (let t = 0; t < number('ahead', 0); t += 0.1) {
    game.step(0.1, IDLE);
    referee.update(0.1);
  }
  if (screen === 'map' || params.has('map')) p.map();
}
