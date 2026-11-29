import type { CareerState } from './state.ts';
import { LEAGUE } from './tuning.ts';

export const OFFSEASON_RACE = LEAGUE.racesPerSeason + 1;

export const raceKey = (state: Pick<CareerState, 'race' | 'phase'>): number =>
  state.phase === 'offseason' ? OFFSEASON_RACE : state.race;

export const knowledgeYear = (
  state: Pick<CareerState, 'season' | 'phase'>
): number => (state.phase === 'offseason' ? state.season + 1 : state.season);
