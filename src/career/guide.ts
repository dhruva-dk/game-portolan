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

export type Said<F> = {
  id: string;
  at: string | ((facts: F) => string);
  says: string;
  if?: (facts: F) => boolean;
  closes?: string;
};

export const SPOKEN = [
  'lobby',
  'planet',
  'team',
  'deal',
  'negotiation',
  'ship',
  'sponsors',
  'opponents',
  'result',
  'paper',
  'offseason',
  'sea',
] as const;
export type Spoken = (typeof SPOKEN)[number];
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

export const keyOf = (screen: Spoken, id: string): string => `${screen}.${id}`;

export const SAID: ReadonlySet<string> = new Set(
  SPOKEN.flatMap((screen) =>
    GUIDE_LINES[screen].map((line) => keyOf(screen, line.id))
  )
);

const said = <F>(screen: Spoken, line: Said<F>, facts: F): Line => ({
  key: keyOf(screen, line.id),
  at: typeof line.at === 'string' ? line.at : line.at(facts),
  says: line.says,
  closes: line.closes ?? null,
});

export function linesOf<S extends Spoken>(screen: S, facts: Facts[S]): Line[] {
  const table: readonly Said<Facts[S]>[] = GUIDE_LINES[screen];
  return table
    .filter((line) => line.if?.(facts) ?? true)
    .map((line) => said(screen, line, facts));
}

export function lineOf<S extends Spoken>(
  screen: S,
  id: string,
  facts: Facts[S]
): Line | null {
  const table: readonly Said<Facts[S]>[] = GUIDE_LINES[screen];
  const line = table.find((one) => one.id === id);
  return line ? said(screen, line, facts) : null;
}
