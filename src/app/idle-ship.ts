import { shipValues } from '../career/fit.ts';
import type { GunKind } from '../sim/gun-kinds.ts';

const LEVEL = 50;

const EVEN_STAT = 10;

const evenShip = (gun: GunKind) =>
  shipValues(
    {
      sails: LEVEL,
      rigging: LEVEL,
      rudder: LEVEL,
      hull: LEVEL,
      keel: LEVEL,
      mounts: LEVEL,
      gun: LEVEL,
    },
    gun,
    { shield: EVEN_STAT, healSpeed: EVEN_STAT, healAmount: EVEN_STAT }
  );

export const IDLE_SHIP = evenShip('cannon');
