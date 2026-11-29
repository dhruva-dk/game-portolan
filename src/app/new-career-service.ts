import { newCareerView } from '../career/views/new-career.ts';
import { PLAIN, lookOf } from '../play/livery-look.ts';
import type { Look } from '../render/snapshot.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';
import { uiLayer } from '../ui/base/page.ts';
import { createNewCareer } from '../ui/lobby/new-career.ts';
import type { NewCareerCalls } from '../ui/lobby/calls.ts';
import { begun, type Begun } from './launch.ts';

export type Visit = {
  existing: boolean;
  started(begun: Begun): void;
  closed(): void;
  wear(look: Look): void;
};

export interface Visiting {
  readonly visit: Visit | null;
  readonly opens: number;
}

export type VisitEvent = { readonly type: 'Open'; readonly visit: Visit };

export const unvisited: Visiting = { visit: null, opens: 0 };

export const visited = (s: Visiting, e: VisitEvent | Clocked): Visiting =>
  e.type === 'Open' ? { visit: e.visit, opens: s.opens + 1 } : s;

export interface NewCareerService {
  readonly el: HTMLElement;
  open(next: Visit): void;
}

export function createNewCareerService(roll: () => string): NewCareerService {
  const calls: NewCareerCalls = {
    start: (options) => held.state.visit?.started(begun(options)),
    close: () => held.state.visit?.closed(),
    roll,
    scene: {
      wear(livery, emblem) {
        held.state.visit?.wear(
          livery === null
            ? { ...PLAIN, emblem: emblem ?? PLAIN.emblem }
            : lookOf({ ...livery, emblem: emblem ?? undefined })
        );
      },
    },
  };
  const screen = createNewCareer(calls);
  screen.el.dataset.ui = 'new-career';
  const held = hold<Visiting, VisitEvent>(unvisited, visited, (_, s) => {
    const visit = s.visit;
    if (!visit) return;
    uiLayer().append(screen.el);
    const rolled = roll();
    screen.open((form) =>
      newCareerView(form, { rolled, existing: visit.existing })
    );
  });
  return { el: screen.el, open: (visit) => held.send({ type: 'Open', visit }) };
}
