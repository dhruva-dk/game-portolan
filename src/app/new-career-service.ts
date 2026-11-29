import { newCareerView } from '../career/views/new-career.ts';
import { PLAIN, lookOf } from '../play/livery-look.ts';
import type { Look } from '../render/snapshot.ts';
import { uiLayer } from '../ui/base/page.ts';
import { createNewCareer } from '../ui/lobby/new-career.ts';
import type { NewCareerCalls } from '../ui/lobby/calls.ts';
import { begun, type Begun } from './launch.ts';

type Visit = {
  existing: boolean;
  started(begun: Begun): void;
  closed(): void;
  wear(look: Look): void;
};

export function createNewCareerService(roll: () => string) {
  let visit: Visit | null = null;
  const calls: NewCareerCalls = {
    start: (options) => visit?.started(begun(options)),
    close: () => visit?.closed(),
    roll,
    scene: {
      wear(livery, emblem) {
        visit?.wear(
          livery === null
            ? { ...PLAIN, emblem: emblem ?? PLAIN.emblem }
            : lookOf({ ...livery, emblem: emblem ?? undefined })
        );
      },
    },
  };
  const screen = createNewCareer(calls);
  screen.el.dataset.ui = 'new-career';
  return {
    el: screen.el,
    open(next: Visit) {
      visit = next;
      uiLayer().append(screen.el);
      const rolled = roll();
      screen.open((form) =>
        newCareerView(form, { rolled, existing: next.existing })
      );
    },
  };
}

export type NewCareerService = ReturnType<typeof createNewCareerService>;
