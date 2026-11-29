import type { CareerState, Role } from '../career/state.ts';

export type Sheet = { team: number; enlarged: number | null };

export type Frame =
  | { screen: 'team'; enlarged: Role | null; holder: number | null }
  | { screen: 'deal'; role: Role; enlarged: number | null }
  | { screen: 'negotiation'; person: number }
  | { screen: 'ship'; stop: number }
  | { screen: 'paint' }
  | { screen: 'sponsors' }
  | { screen: 'opponents'; sheet: Sheet | null }
  | { screen: 'planet' }
  | { screen: 'settings' }
  | { screen: 'newCareer' };

export type Flow =
  | { screen: 'result'; step: number }
  | { screen: 'offseason'; page: number }
  | { screen: 'paper'; sheet: Sheet | null };

export type Nav = { stack: readonly Frame[]; flow: Flow | null };

export type World = { career: CareerState; nav: Nav };

export const PARENT: Record<
  Frame['screen'],
  readonly (Frame['screen'] | null)[]
> = {
  team: [null],
  ship: [null],
  planet: [null],
  sponsors: [null],
  opponents: [null],
  settings: [null],
  deal: ['team'],
  negotiation: ['team', 'deal'],
  paint: ['ship'],
  newCareer: ['settings'],
};

export function startNav(career: CareerState): Nav {
  return {
    stack: [],
    flow:
      career.unread && career.lastRace !== null
        ? { screen: 'result', step: 1 }
        : null,
  };
}

export const topOf = (nav: Nav): Frame | null => nav.stack.at(-1) ?? null;

export type Framing = 'lifted' | 'beside' | 'ship' | null;

export function framing(nav: Nav): Framing {
  for (let i = nav.stack.length - 1; i >= 0; i--) {
    switch (nav.stack[i].screen) {
      case 'paint':
      case 'opponents':
      case 'newCareer':
        return 'beside';
      case 'ship':
        return 'ship';
      case 'team':
      case 'sponsors':
        return 'lifted';
    }
  }
  return null;
}
