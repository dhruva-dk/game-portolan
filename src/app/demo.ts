import { apply } from '../career/apply.ts';
import { SAID } from '../career/guide.ts';
import { designedAhead, startedCareer, racedOn } from '../career/raced.ts';
import { YOURS, type CareerState } from '../career/state.ts';
import { trace } from '../ui/base/trace.ts';
import { BACKUP_KEY, CAREER_KEY, type Store } from './save.ts';

export const DEMO = {
  team: {
    seed: 'agentic',
    name: 'Claude GP',
    livery: { dye: 0, pattern: 0 },
    emblem: 0,
  },
  start: { level: 88, gun: 'repeater', balance: 100000 },
  hullAhead: 12,
  races: 5,
  approach: 163,
  session: 'portolan.demo',
} as const;

export function demoCareer(): CareerState | null {
  const raced = racedOn(
    startedCareer(DEMO.team, DEMO.start),
    DEMO.races - 1,
    true
  );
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
  const scouting =
    approached.state.teams[YOURS].scoutSeat === 'driver'
      ? approached
      : apply(approached.state, {
          type: 'SetScoutSeat',
          team: YOURS,
          role: 'driver',
        });
  if (!scouting.ok) return null;
  const last = racedOn(scouting.state, 1, false);
  return last.ok
    ? heard(designedAhead(last.state, 'hull', DEMO.hullAhead))
    : null;
}

const heard = (state: CareerState): CareerState | null =>
  [...SAID].reduce<CareerState | null>((was, id) => {
    if (was === null) return null;
    const marked = apply(was, { type: 'MarkSeen', team: YOURS, id });
    return marked.ok ? marked.state : null;
  }, state);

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
