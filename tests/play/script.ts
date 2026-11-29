import { createGame, idleAt, type Game } from '../../src/play/game.ts';
import { IDLE, type Thumbs } from '../../src/play/thumbs.ts';
import { CASCADES } from '../../src/planet/sea/cascades.ts';
import { FREQUENCY, anchors, icosphere } from '../../src/planet/lattice.ts';
import { MEAN, SWING } from '../../src/planet/sky/weather.ts';
import { SEED, createWorld } from '../../src/planet/world.ts';
import { navGridFrom } from '../../src/sim/nav-grid.ts';
import { measureWaters } from '../../src/sim/depths.ts';
import { LIVERY } from '../../src/livery/livery.ts';
import type { Vec3 } from '../../src/math/sphere.ts';
import { EVEN_SHIP, setupOf } from '../sim/setups.ts';

const HOURS = 16.3;
export const world = createWorld(SEED, MEAN, SWING, HOURS);
export const sea = anchors(icosphere(FREQUENCY), world.wind, CASCADES[0]);
const depths = measureWaters((p: Vec3) => -world.planet.height(p));
export const charts = { chart: navGridFrom(depths), water: depths.water };
export const made = (): Game =>
  createGame(
    world,
    idleAt(world, sea, charts, world.planet.start, EVEN_SHIP),
    world.planet.start,
    EVEN_SHIP
  );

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

export function playScript(
  game: Game,
  take: (label: string) => void,
  drawn: (dt: number) => void = () => undefined
): void {
  const step = (dt: number, thumbs: Thumbs) => {
    game.step(dt, thumbs);
    drawn(dt);
  };
  for (let f = 0; f < 90; f++) {
    step(1 / 60, thumbsAt(f));
    if (f % 15 === 0) take(`lobby ${f}`);
  }
  game.stage({ framing: { center: [0.2, -0.1], size: 0.7 }, focus: 'sails' });
  game.teamUp(true, -1);
  game.wear(LIVERY);
  game.arm('mortar');
  game.jolt('built');
  for (let f = 0; f < 60; f++) {
    step(1 / 60, thumbsAt(f));
    if (f % 15 === 0) take(`staged ${f}`);
  }
  game.start(setupOf(7, { player: true, teams: 6 }), [LIVERY]);
  for (let f = 0; f < 1500; f++) {
    step(f % 7 === 0 ? 1 / 30 : 1 / 60, thumbsAt(f));
    if (f % 50 === 0) take(`race ${f}`);
  }
  game.view({ watch: 1, hands: false, look: true, end: null });
  for (let f = 0; f < 120; f++) {
    step(1 / 60, IDLE);
    if (f % 30 === 0) take(`watching ${f}`);
  }
  game.view({ watch: 0, hands: false, look: false, end: 'sunk' });
  for (let f = 0; f < 120; f++) {
    step(1 / 60, IDLE);
    if (f % 30 === 0) take(`ending ${f}`);
  }
  let budget = 900;
  const seconds = game.hasten(() => budget-- > 0);
  take(`hastened ${seconds.toFixed(6)}`);
  game.anchor();
  for (let f = 0; f < 30; f++) {
    step(1 / 60, thumbsAt(f));
    if (f % 15 === 0) take(`anchored ${f}`);
  }
}
