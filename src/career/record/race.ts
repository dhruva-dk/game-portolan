import type { MatchResult, ShipResult } from '../../sim/result.ts';
import { seatHolder } from '../people.ts';
import { developed } from '../design.ts';
import { gainRate, gainedLevel } from '../rules/development.ts';
import { standings, teamPoints } from '../rules/standing.ts';
import {
  STATS,
  type CareerState,
  type Line,
  type Phase,
  type Team,
} from '../state.ts';
import { LEAGUE } from '../tuning.ts';

export const shipOf = (team: number, slot: number): number =>
  team * LEAGUE.shipsPerTeam + slot;

export const teamOfShip = (ship: number): number =>
  Math.floor(ship / LEAGUE.shipsPerTeam);

export const teamShips = (result: MatchResult, team: number): ShipResult[] =>
  result.ships.slice(shipOf(team, 0), shipOf(team + 1, 0));

export const bestPlaceOf = (result: MatchResult, team: number): number =>
  Math.min(...teamShips(result, team).map((ship) => ship.place));

export function placedTeam(result: MatchResult, place: number): number {
  const ship = result.ships.findIndex((s) => s.place === place);
  return teamOfShip(ship);
}

export const racePoints = (result: MatchResult, team: number): number =>
  teamPoints(teamShips(result, team));

export const scoreRace = (
  state: CareerState,
  result: MatchResult
): CareerState => ({
  ...state,
  lastStanding: standings(state),
  points: state.points.map((points, team) => points + racePoints(result, team)),
  bestPlace: state.bestPlace.map((best, team) =>
    Math.min(best, bestPlaceOf(result, team))
  ),
});

function developTeam(state: CareerState, index: number): Team {
  const team = state.teams[index];
  const designer = seatHolder(state, index, 'designer');
  if (designer === null) return team;
  const skill = (line: Line): number =>
    designer.stats[STATS.designer.indexOf(line)];
  return {
    ...team,
    design: developed(team, (level, line) =>
      gainedLevel(level, skill(line), gainRate(team.focus, line))
    ),
  };
}

export const develop = (state: CareerState): CareerState => ({
  ...state,
  teams: state.teams.map((_, index) => developTeam(state, index)),
});

export const seasonOver = (state: CareerState): boolean =>
  state.race >= LEAGUE.racesPerSeason;

export const enterPhase = (state: CareerState, phase: Phase): CareerState => ({
  ...state,
  phase,
});

export const nextRaceLobby = (state: CareerState): CareerState => ({
  ...state,
  race: state.race + 1,
  phase: 'lobby',
});

export const publishNews = (state: CareerState): CareerState => ({
  ...state,
  news: state.pendingEvents,
  pendingEvents: [],
});
