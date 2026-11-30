import { apply } from '../career/apply.ts';
import { racedCareer, racedOn } from '../career/raced.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import type { MatchSetup } from '../sim/setup.ts';
import { trace } from '../ui/base/trace.ts';
import { BACKUP_KEY, CAREER_KEY, type Store } from './save.ts';

export const DEMO = {
  team: {
    seed: 'agentic',
    name: 'Claude GP',
    livery: { dye: 0, pattern: 0 },
    emblem: 0,
  },
  races: 5,
  approach: 163,
  hull: 0.25,
  stormSpeed: 4,
  session: 'portolan.demo',
} as const;

export function demoCareer(): CareerState | null {
  const raced = racedCareer(DEMO.team, DEMO.races - 1);
  if (!raced.ok) return null;
  const driver = raced.state.teams[YOURS].seats.driver;
  if (driver === null) return null;
  const released = apply(raced.state, {
    type: 'Release',
    team: YOURS,
    person: driver,
  });
  if (!released.ok) return null;
  const approached = apply(released.state, {
    type: 'Approach',
    team: YOURS,
    person: DEMO.approach,
  });
  if (!approached.ok) return null;
  const last = racedOn(approached.state, 1, false);
  return last.ok ? last.state : null;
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
