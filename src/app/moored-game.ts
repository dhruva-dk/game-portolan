import { createGame } from '../play/game.ts';
import { openingPose } from '../play/lobby-camera.ts';
import { watersOf } from '../play/depths-client.ts';
import { sunAt } from '../planet/sky/sun.ts';
import { createInput } from '../ui/sea/input.ts';
import { MOORED_SHIP } from './moored-ship.ts';
import type { DeviceSettings } from './settings-store.ts';
import type { Stage } from './stage.ts';

export async function mooredGame(
  s: Stage,
  two: boolean,
  settings: DeviceSettings
) {
  const { waters, berth } = await watersOf(s.world.seed, s.world.land);
  const { climate } = s.world,
    sun = sunAt(climate.sunPlaces, climate.timeOfDay, s.start.at);
  const opening = openingPose(s.start.at, s.world.wind(s.start.at), sun);
  const start = { at: s.start.at, bearing: opening.bearing };
  const game = createGame(s.world, s.anchors, waters, start, MOORED_SHIP);
  game.moor(two, opening.side);
  const input = createInput(s.canvas, () => game.steering(), settings.get);
  return { game, input, berth };
}

export type Moored = Awaited<ReturnType<typeof mooredGame>>;
