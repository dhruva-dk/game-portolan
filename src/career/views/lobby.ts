import type { Command } from '../commands.ts';
import { healRating, nextRace, planetName, stormRating } from '../fit.ts';
import { interestOn } from '../rules/money.ts';
import { standings } from '../rules/standing.ts';
import { YOURS, type CareerState } from '../state.ts';
import { LEAGUE } from '../tuning.ts';

export type LobbyButton = 'ship' | 'team' | 'sponsors' | 'opponents';

export const LOBBY_BUTTONS: readonly LobbyButton[] = [
  'ship',
  'team',
  'sponsors',
  'opponents',
];

export type LobbyView = {
  seed: string;
  next: { planet: string; storm: number; heals: number };
  money: { balance: number; interest: number | null };
  standing: { place: number; moved: number };
  race: { race: number; of: number } | null;
  designer: boolean;
  sail: Command[];
};

export function lobbyView(state: CareerState): LobbyView {
  const team = state.teams[YOURS];
  const place = standings(state)[YOURS];
  return {
    sail: sailOrders(state),
    seed: state.seed,
    next: {
      planet: planetName(state),
      storm: stormRating(state),
      heals: healRating(state),
    },
    money: {
      balance: team.balance,
      interest: team.balance < 0 ? interestOn(team.balance) : null,
    },
    standing: { place, moved: state.lastStanding[YOURS] - place },
    race:
      state.phase === 'offseason'
        ? null
        : { race: nextRace(state).race, of: LEAGUE.racesPerSeason },
    designer: team.seats.designer !== null,
  };
}

export const sailOrders = (state: CareerState): Command[] => [
  ...(state.phase === 'offseason'
    ? [{ type: 'FinishOffseason', team: YOURS } as const]
    : []),
  { type: 'StartRace', team: YOURS },
];
