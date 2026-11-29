import { apply } from '../career/apply.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { MatchSetup } from '../sim/setup.ts';
import { rehearsed } from '../career/staged.ts';
import { BACKUP_KEY, CAREER_KEY, type Store } from './save.ts';

export const DEMO = {
  seed: 'oar',
  races: 5,
  hull: 0.25,
  stormSpeed: 4,
  session: 'portolan.demo',
} as const;

export function demoCareer(): CareerState {
  const sailed = rehearsed(DEMO.seed, DEMO.races),
    driver = sailed.teams[YOURS].seats.driver;
  if (driver === null) throw new Error('demo: no driver to release');
  const released = apply(sailed, {
    type: 'Release',
    team: YOURS,
    person: driver,
  });
  if (!released.ok)
    throw new Error(`demo: Release refused (${released.reason})`);
  return released.state;
}

export const demoRace = (setup: MatchSetup): MatchSetup => ({
  ...setup,
  stormSpeed: DEMO.stormSpeed,
  ships: setup.ships.map((ship) =>
    ship.hands === 'player'
      ? { ...ship, hullPoints: ship.hullPoints * DEMO.hull }
      : ship
  ),
});

export async function stageDemo(
  store: Store,
  session: Pick<Storage, 'getItem' | 'setItem'>
): Promise<void> {
  if (session.getItem(DEMO.session) !== null) return;
  const saved = JSON.stringify(demoCareer());
  await store.write({ [CAREER_KEY]: saved, [BACKUP_KEY]: saved });
  session.setItem(DEMO.session, 'staged');
}
