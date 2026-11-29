import { crewOf } from '../../src/sim/battle.ts';
import { botAt, type Bot, type Own, type Seen } from '../../src/sim/bot/bot.ts';
import { DEFAULT_BRAIN, type Brain } from '../../src/sim/bot/tuning.ts';
import { driver } from '../../src/sim/bot/driver.ts';
import { evenSetup, type EvenOptions } from '../../tools/sim/even-setup.ts';
import type { GunKind } from '../../src/sim/gun-kinds.ts';
import type {
  DriverStats,
  MatchSetup,
  ShipValues,
} from '../../src/sim/setup.ts';

const LEVEL = 50,
  STAT = 10,
  RATING = 3;

const SPAN = {
  topSpeed: [20, 45],
  gather: [0.9, 2.0],
  turnRate: [0.45, 0.8],
  hullPoints: [80, 200],
  spreadFactor: [1.3, 0.6],
  reloadFactor: [1.2, 0.6],
  damageFactor: [0.6, 4.6],
  assistCone: [0.06, 0.1],
  gustCapacity: [3, 8],
} as const;

const TENDING = {
  shieldRate: [2, 0.2],
  healTime: [2.2, -0.07],
  healFactor: [0.9, 0.03],
} as const;

export const valuesAt = (
  level: number,
  gun: GunKind = 'cannon',
  mechanic = STAT
): ShipValues => {
  const f = level / 100,
    at = ([least, most]: readonly [number, number]) =>
      least * (1 - f) + most * f,
    tended = ([base, perPoint]: readonly [number, number]) =>
      base + perPoint * mechanic;
  return {
    topSpeed: at(SPAN.topSpeed),
    gather: at(SPAN.gather),
    turnRate: at(SPAN.turnRate),
    hullPoints: at(SPAN.hullPoints),
    spreadFactor: at(SPAN.spreadFactor),
    reloadFactor: at(SPAN.reloadFactor),
    gun,
    damageFactor: at(SPAN.damageFactor),
    assistCone: at(SPAN.assistCone),
    gustCapacity: at(SPAN.gustCapacity),
    shieldRate: tended(TENDING.shieldRate),
    healTime: tended(TENDING.healTime),
    healFactor: tended(TENDING.healFactor),
  };
};

export const EVEN_SHIP: ShipValues = valuesAt(LEVEL);
export const WORST = valuesAt(0),
  BEST = valuesAt(100);

export const UNTENDED = valuesAt(LEVEL, 'cannon', 1),
  TENDED = valuesAt(LEVEL, 'cannon', 20);

export const HANDY: ShipValues = {
  ...EVEN_SHIP,
  topSpeed: 16,
  gather: 1.3,
  turnRate: 0.6,
};

type Sighted = Omit<Seen, 'hull' | 'shield'> &
  Partial<Pick<Seen, 'hull' | 'shield'>>;

export const ownOf = (s: Sighted, values: ShipValues = EVEN_SHIP): Own => {
  const crew = s.crew ?? crewOf(s.id, values);
  return {
    ...s,
    crew,
    hull: s.hull ?? crew.health.hull,
    shield: s.shield ?? crew.health.shield,
  };
};

export const TENS: DriverStats = {
  gunnery: STAT,
  helm: STAT,
  nerve: STAT,
  territory: STAT,
  stormcraft: STAT,
  lookout: STAT,
};

export const setupOf = (
  match: number,
  over: Partial<EvenOptions> = {}
): MatchSetup =>
  evenSetup({
    planet: 'test',
    match,
    storm: RATING,
    heals: RATING,
    values: EVEN_SHIP,
    stats: TENS,
    ...over,
  });

export const statsWith = (over: Partial<DriverStats> = {}): DriverStats => ({
  ...TENS,
  ...over,
});

export const botOf = (
  seed: number,
  stats: DriverStats = TENS,
  brain: Brain = DEFAULT_BRAIN
): Bot => botAt(seed, brain, driver(stats));
