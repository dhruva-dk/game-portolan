import type { Chart, PlanetMarks } from '../../play/player.ts';
import type { Command, Livery, Reason, Role } from '../../career/commands.ts';

export type Jolt = 'built' | 'focused' | 'painted';

export type ScreenName =
  | 'ship'
  | 'paint'
  | 'team'
  | 'deal'
  | 'negotiation'
  | 'sponsors'
  | 'opponents'
  | 'teamSheet'
  | 'planet'
  | 'settings'
  | 'result'
  | 'offseason'
  | 'paper'
  | 'newCareer';

export type ScreenArgument = {
  role?: Role;
  person?: number;
  team?: number;
  stop?: number;
  step?: number;
  page?: number;
};

// A command the lobby will not send while a screen waits on an earlier one.
export type Refusal = Reason | 'busy';

export type LobbyPort = {
  send(command: Command): Refusal | null;
  open(screen: ScreenName, argument?: ScreenArgument): void;
  close(): void;
  // Enlarges a card on the top screen: a seat's on the team, an index on a deal.
  enlarge(card: Role | number | null): void;
  // Folds Uncle's bubble in the lobby; it counts as seen once folded.
  fold(id: string): void;
  scene: {
    stop(index: number | null): void;
    wear(livery: Livery | null, emblem: number | null): void;
    planet(on: boolean): void;
    jolt(kind: Jolt): void;
  };
  chart(): Chart | null;
  marks(): PlanetMarks | null;
};

export type NewCareerPort = {
  start(options: {
    seed: string;
    name: string;
    livery: Livery;
    emblem: number;
  }): void;
  close(): void;
  scene: { wear(livery: Livery | null, emblem: number | null): void };
};
