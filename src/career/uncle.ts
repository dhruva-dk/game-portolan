import { LOBBY } from './uncle/lobby.ts';
import { PLANET } from './uncle/planet.ts';
import { SEA, type SeaFacts } from './uncle/sea.ts';
import type { LobbyView } from './views/lobby.ts';
import type { PlanetView } from './views/planet.ts';

export type Said<F> = {
  id: string;
  at: string;
  says: string;
  if?: (facts: F) => boolean;
  closes?: string;
};

export const SPOKEN = ['lobby', 'planet', 'sea'] as const;
export type Spoken = (typeof SPOKEN)[number];
export type Facts = { lobby: LobbyView; planet: PlanetView; sea: SeaFacts };

export type Line = {
  key: string;
  at: string;
  says: string;
  closes: string | null;
};

export const UNCLE: { [S in Spoken]: readonly Said<Facts[S]>[] } = {
  lobby: LOBBY,
  planet: PLANET,
  sea: SEA,
};

export const keyOf = (screen: Spoken, id: string): string => `${screen}.${id}`;

export const SAID: ReadonlySet<string> = new Set(
  SPOKEN.flatMap((screen) =>
    UNCLE[screen].map((line) => keyOf(screen, line.id))
  )
);

export function linesOf<S extends Spoken>(screen: S, facts: Facts[S]): Line[] {
  const table: readonly Said<Facts[S]>[] = UNCLE[screen];
  return table
    .filter((line) => line.if?.(facts) ?? true)
    .map((line) => ({
      key: keyOf(screen, line.id),
      at: line.at,
      says: line.says,
      closes: line.closes ?? null,
    }));
}
