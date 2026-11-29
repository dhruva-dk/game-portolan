import { apply } from '../career/apply.ts';
import { racedCareer } from '../career/raced.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { MatchSetup } from '../sim/setup.ts';
import { trace } from '../ui/base/trace.ts';
import { BACKUP_KEY, CAREER_KEY, type Store } from './save.ts';

export const DEMO = {
  team: {
    seed: 'oar',
    name: 'Damp Ambition',
    livery: { dye: 0, pattern: 0 },
    emblem: 0,
  },
  races: 5,
  hull: 0.25,
  stormSpeed: 4,
  session: 'portolan.demo',
} as const;

export function demoCareer(): CareerState | null {
  const raced = racedCareer(DEMO.team, DEMO.races);
  if (!raced.ok) return null;
  const driver = raced.state.teams[YOURS].seats.driver;
  if (driver === null) return null;
  const released = apply(raced.state, {
    type: 'Release',
    team: YOURS,
    person: driver,
  });
  return released.ok ? released.state : null;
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
  const career = demoCareer();
  if (career === null) {
    trace('life', 'the demo career was refused, so none is staged');
    return;
  }
  const saved = JSON.stringify(career);
  await store.write({ [CAREER_KEY]: saved, [BACKUP_KEY]: saved });
  session.setItem(DEMO.session, 'staged');
}
