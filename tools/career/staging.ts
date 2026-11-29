import { apply } from '../../src/career/apply.ts';
import { perKind, type GunKind } from '../../src/sim/gun-kinds.ts';
import { YOURS, type CareerState } from '../../src/career/state.ts';

export const gunned = (
  state: CareerState,
  levels: Partial<Record<GunKind, number>>
): CareerState => ({
  ...state,
  teams: state.teams.map((t, i) =>
    i === YOURS
      ? {
          ...t,
          design: {
            ...t.design,
            guns: perKind((k) => levels[k] ?? t.design.guns[k]),
          },
        }
      : t
  ),
});

export function reported(state: CareerState, id: number): CareerState {
  const applied = apply(state, { type: 'BuyReport', team: YOURS, person: id });
  return applied.ok ? applied.state : state;
}

export function sponsored(state: CareerState, count: number): CareerState {
  let now = state;
  for (let n = 0; n < count; n++) {
    const team = now.teams[YOURS],
      slot = team.sponsors.findIndex((held) => held === null);
    if (slot < 0 || team.offers.length === 0) break;
    const applied = apply(now, {
      type: 'SignSponsor',
      team: YOURS,
      offer: 0,
      slot,
    });
    if (!applied.ok) throw new Error(`SignSponsor refused (${applied.reason})`);
    now = applied.state;
  }
  return now;
}
