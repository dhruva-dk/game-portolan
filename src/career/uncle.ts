import { LOBBY } from './uncle/lobby.ts';
import { PLANET } from './uncle/planet.ts';
import { SEA, type SeaFacts } from './uncle/sea.ts';
import { TEAM } from './uncle/team.ts';
import { DEAL, NEGOTIATION } from './uncle/deal.ts';
import type { LobbyView } from './views/lobby.ts';
import type { PlanetView } from './views/planet.ts';
import type { TeamView } from './views/team.ts';
import type { DealView } from './views/deal.ts';
import type { NegotiationView } from './views/negotiation.ts';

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
  'sea',
] as const;
export type Spoken = (typeof SPOKEN)[number];
export type Facts = {
  lobby: LobbyView;
  planet: PlanetView;
  team: TeamView;
  deal: DealView;
  negotiation: NegotiationView;
  sea: SeaFacts;
};

export type Line = {
  key: string;
  at: string;
  says: string;
  closes: string | null;
};

export const UNCLE: { [S in Spoken]: readonly Said<Facts[S]>[] } = {
  lobby: LOBBY,
  planet: PLANET,
  team: TEAM,
  deal: DEAL,
  negotiation: NEGOTIATION,
  sea: SEA,
};

export const keyOf = (screen: Spoken, id: string): string => `${screen}.${id}`;

export const SAID: ReadonlySet<string> = new Set(
  SPOKEN.flatMap((screen) =>
    UNCLE[screen].map((line) => keyOf(screen, line.id))
  )
);

const said = <F>(screen: Spoken, line: Said<F>, facts: F): Line => ({
  key: keyOf(screen, line.id),
  at: typeof line.at === 'string' ? line.at : line.at(facts),
  says: line.says,
  closes: line.closes ?? null,
});

export function linesOf<S extends Spoken>(screen: S, facts: Facts[S]): Line[] {
  const table: readonly Said<Facts[S]>[] = UNCLE[screen];
  return table
    .filter((line) => line.if?.(facts) ?? true)
    .map((line) => said(screen, line, facts));
}

export function lineOf<S extends Spoken>(
  screen: S,
  id: string,
  facts: Facts[S]
): Line | null {
  const table: readonly Said<Facts[S]>[] = UNCLE[screen];
  const line = table.find((one) => one.id === id);
  return line ? said(screen, line, facts) : null;
}
