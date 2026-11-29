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

export type Refusal = Reason;

export type LobbyCalls = {
  send(command: Command): Refusal | null;
  open(screen: ScreenName, argument?: ScreenArgument): void;
  close(): void;
  enlarge(card: Role | number | null): void;
  stop(index: number): void;
  replay(): void;
  scene: {
    wear(livery: Livery | null, emblem: number | null): void;
    planet(on: boolean): void;
    jolt(kind: Jolt): void;
  };
  chart(): Chart | null;
  marks(): PlanetMarks | null;
};

export type NewCareerCalls = {
  start(options: {
    seed: string;
    name: string;
    livery: Livery;
    emblem: number;
  }): void;
  close(): void;
  roll(): string;
  scene: { wear(livery: Livery | null, emblem: number | null): void };
};
