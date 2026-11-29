import { FLEET_SIZE, EVEN_SETUP, HEAL_COUNT, STORM_FACTOR } from './tuning.ts';
import { KINDS } from './gun-kinds.ts';
import { PLAYER } from './match.ts';
import type { DriverStats, MatchSetup, ShipSpec, ShipValues } from './setup.ts';

const STATS = [
  'gunnery',
  'helm',
  'nerve',
  'territory',
  'stormcraft',
  'lookout',
] as const satisfies readonly (keyof DriverStats)[];

const VALUES = [
  'topSpeed',
  'gather',
  'turnRate',
  'hullPoints',
  'spreadFactor',
  'reloadFactor',
  'damageFactor',
  'assistCone',
  'gustCapacity',
  'shieldRate',
  'healTime',
  'healFactor',
] as const satisfies readonly Exclude<keyof ShipValues, 'gun'>[];

const isWhole = (n: unknown, least: number, most: number): boolean =>
  Number.isInteger(n) && Number(n) >= least && Number(n) <= most;

const rated = (table: object, rating: unknown): boolean =>
  Number.isInteger(rating) && Object.hasOwn(table, String(rating));

function checkedShip(s: ShipSpec, id: number): void {
  if (!Number.isInteger(s.team) || s.team < 0)
    throw new RangeError(`ship ${id}'s team is ${s.team}`);
  if (s.slot !== 0 && s.slot !== 1)
    throw new RangeError(`ship ${id}'s slot is ${s.slot}`);
  const { best, worst } = EVEN_SETUP.standing;
  if (!isWhole(s.standing, best, worst))
    throw new RangeError(
      `ship ${id}'s standing is ${s.standing}, not ${best} to ${worst}`
    );
  if (!KINDS.includes(s.gun))
    throw new RangeError(`ship ${id}'s gun is ${s.gun}`);
  for (const k of VALUES)
    if (!Number.isFinite(s[k]))
      throw new RangeError(`ship ${id}'s ${k} is ${s[k]}`);
  if (s.hands === 'player') {
    if (id !== PLAYER)
      throw new RangeError(`ship ${id} has the player's hands`);
    return;
  }
  const hands: unknown = s.hands;
  if (typeof hands !== 'object' || hands === null)
    throw new RangeError(`ship ${id}'s hands are ${String(hands)}`);
  for (const k of STATS)
    if (!Number.isFinite(s.hands[k]))
      throw new RangeError(`ship ${id}'s ${k} is ${s.hands[k]}`);
}

export function checkedSetup(setup: MatchSetup): MatchSetup {
  const { ships } = setup;
  if (typeof setup.planet !== 'string')
    throw new RangeError(`the planet is ${String(setup.planet)}`);
  if (!Number.isFinite(setup.match))
    throw new RangeError(`the match seed is ${setup.match}`);
  if (!rated(STORM_FACTOR, setup.storm))
    throw new RangeError(
      `the storm rating is ${setup.storm}, not one of ${Object.keys(STORM_FACTOR).join(', ')}`
    );
  if (
    setup.stormSpeed !== undefined &&
    !(Number.isFinite(setup.stormSpeed) && setup.stormSpeed > 0)
  )
    throw new RangeError(`the storm speed is ${setup.stormSpeed}`);
  if (!rated(HEAL_COUNT, setup.heals))
    throw new RangeError(
      `the heal rating is ${setup.heals}, not one of ${Object.keys(HEAL_COUNT).join(', ')}`
    );
  if (ships.length < FLEET_SIZE.least || ships.length > FLEET_SIZE.most)
    throw new RangeError(
      `a match has ${FLEET_SIZE.least} to ${FLEET_SIZE.most} ships, not ${ships.length}`
    );
  const slots: (0 | 1)[][] = [];
  for (const [id, s] of ships.entries()) {
    checkedShip(s, id);
    (slots[s.team] ??= []).push(s.slot);
  }
  for (let t = 0; t < slots.length; t++) {
    const taken = slots[t] ?? [];
    if (taken.length < 1 || taken.length > 2)
      throw new RangeError(`team ${t} has ${taken.length} ships`);
    if (taken[0] === taken[1])
      throw new RangeError(`team ${t} has two ships in slot ${taken[0]}`);
  }
  return setup;
}
