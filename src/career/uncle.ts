import type { LobbyView } from './views/lobby.ts';

type Said<F> = {
  id: string;
  at: string;
  says: string;
  if?: (facts: F) => boolean;
  closes?: string;
};

export type SeaFacts = {
  live: boolean;
  sunk: boolean;
  near: boolean;
  gust: number;
  hit: boolean;
  sea: number;
  closing: boolean;
  offered: boolean;
};

export const SPOKEN = ['lobby', 'sea'] as const;
export type Spoken = (typeof SPOKEN)[number];
type Facts = { lobby: LobbyView; sea: SeaFacts };

export type Line = {
  key: string;
  at: string;
  says: string;
  closes: string | null;
};

const raced = (v: LobbyView, n: number) => (v.race?.race ?? Infinity) > n;

const afloat = (f: SeaFacts) => f.live && !f.sunk;

export const UNCLE: { [S in Spoken]: readonly Said<Facts[S]>[] } = {
  lobby: [
    {
      id: 'team',
      at: 'team',
      says: "Hire somebody. I can't do everything.",
      closes: 'team',
    },
    {
      id: 'ship',
      at: 'ship',
      says: 'A designer makes the ship less bad.',
      if: (v) => v.designer,
      closes: 'ship',
    },
    {
      id: 'sponsors',
      at: 'sponsors',
      says: 'Sponsors pay. Take the money.',
      if: (v) => raced(v, 1),
      closes: 'sponsors',
    },
    {
      id: 'opponents',
      at: 'opponents',
      says: "That's everyone better than us.",
      if: (v) => raced(v, 2),
      closes: 'opponents',
    },
  ],
  sea: [
    {
      id: 'steer',
      at: 'stick',
      says: 'Thumb here. Point where you want to go.',
      if: afloat,
      closes: 'steer',
    },
    {
      id: 'fire',
      at: 'fire',
      says: 'Hold to fire. Drag to aim.',
      if: (f) => afloat(f) && f.near,
      closes: 'fire',
    },
    {
      id: 'gust',
      at: 'gust',
      says: 'Tap for a sprint.',
      if: (f) => afloat(f) && f.near && f.gust >= 1,
      closes: 'gust',
    },
    {
      id: 'heal',
      at: 'heal',
      says: "That's a heal. Tap it when you're hurt.",
      if: (f) => afloat(f) && f.hit,
      closes: 'heal',
    },
    {
      id: 'home',
      at: 'sea',
      says: "That's our water. More water, faster shield.",
      if: (f) => afloat(f) && f.sea > 0,
    },
    {
      id: 'storm',
      at: 'storm',
      says: "Storm's closing. Stay inside the ring.",
      if: (f) => afloat(f) && f.closing,
    },
    {
      id: 'sunk',
      at: 'watch',
      says: 'Happens to everyone. Mostly me.',
      if: (f) => f.sunk && f.offered,
      closes: 'watch',
    },
  ],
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
