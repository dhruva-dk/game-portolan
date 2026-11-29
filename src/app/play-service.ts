import { createGame, mooredAt } from '../play/game.ts';
import { openingPose } from '../play/lobby-camera.ts';
import { watersOf } from '../play/depths-client.ts';
import { sunAt } from '../planet/sky/sun.ts';
import { createInput, type Hands } from '../ui/sea/input.ts';
import { IDLE_SHIP } from './idle-ship.ts';
import type { Stage } from './stage.ts';

export async function createPlayService(
  s: Stage,
  two: boolean,
  hands?: () => Hands
) {
  const { waters, berth: place } = await watersOf(s.world.seed, s.world.land);
  const { climate } = s.world,
    sun = sunAt(climate.sunPlaces, climate.timeOfDay, s.start.at);
  const opening = openingPose(s.start.at, s.world.wind(s.start.at), sun);
  const start = { at: s.start.at, bearing: opening.bearing };
  const game = createGame(
    s.world,
    mooredAt(s.world, s.anchors, waters, start, IDLE_SHIP),
    start,
    IDLE_SHIP
  );
  game.moor(two, opening.side);
  const input = createInput(s.canvas, () => game.steering(), hands);
  return { game, input, place };
}

export type PlayService = Awaited<ReturnType<typeof createPlayService>>;
