import { LOBBY } from './guide/lobby.ts';
import { PLANET } from './guide/planet.ts';
import { SEA, type SeaFacts } from './guide/sea.ts';
import { TEAM } from './guide/team.ts';
import { DEAL, NEGOTIATION } from './guide/deal.ts';
import { SHIP } from './guide/ship.ts';
import { SPONSORS } from './guide/sponsors.ts';
import { OPPONENTS } from './guide/opponents.ts';
import { OFFSEASON, PAPER, RESULT, type ResultFacts } from './guide/result.ts';
import type { LobbyView } from './views/lobby.ts';
import type { PlanetView } from './views/planet.ts';
import type { TeamView } from './views/team.ts';
import type { DealView } from './views/deal.ts';
import type { NegotiationView } from './views/negotiation.ts';
import type { ShipView } from './views/ship.ts';
import type { SponsorsView } from './views/sponsors.ts';
import type { OpponentsView } from './views/opponents.ts';
import type { OffseasonPages } from './views/offseason.ts';
import type { PaperView } from './views/paper.ts';
import { keyOf, RENAMED_LINES, type Said, type Spoken } from './guide/said.ts';
import type { CareerState } from './state.ts';

export type { Spoken } from './guide/said.ts';
export { SAID } from './guide/said.ts';

export type Facts = {
  lobby: LobbyView;
  planet: PlanetView;
  team: TeamView;
  deal: DealView;
  negotiation: NegotiationView;
  ship: ShipView;
  sponsors: SponsorsView;
  opponents: OpponentsView;
  result: ResultFacts;
  paper: PaperView;
  offseason: OffseasonPages;
  sea: SeaFacts;
};

export type Line = {
  key: string;
  at: string;
  says: string;
  closes: string | null;
};

export const GUIDE_LINES: { [S in Spoken]: readonly Said<Facts[S]>[] } = {
  lobby: LOBBY,
  planet: PLANET,
  team: TEAM,
  deal: DEAL,
  negotiation: NEGOTIATION,
  ship: SHIP,
  sponsors: SPONSORS,
  opponents: OPPONENTS,
  result: RESULT,
  paper: PAPER,
  offseason: OFFSEASON,
  sea: SEA,
};

export const spokenLine = <F>(
  screen: Spoken,
  line: Said<F>,
  facts: F
): Line => ({
  key: keyOf(screen, line.id),
  at: typeof line.at === 'string' ? line.at : line.at(facts),
  says: line.says,
  closes: line.closes ?? null,
});

export function linesOf<S extends Spoken>(screen: S, facts: Facts[S]): Line[] {
  const table: readonly Said<Facts[S]>[] = GUIDE_LINES[screen];
  return table
    .filter((line) => line.if?.(facts) ?? true)
    .map((line) => spokenLine(screen, line, facts));
}

export const withLinesRenamed = (state: CareerState): CareerState => ({
  ...state,
  seen: state.seen.map((key) => RENAMED_LINES.get(key) ?? key),
});
