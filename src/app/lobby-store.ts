import type { CareerState } from '../career/state.ts';
import { compact, trace, watch } from '../ui/base/trace.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';
import { careerSummary, changedFields, commandOf } from './career-trace.ts';
import { check } from './lobby-fit.ts';
import { startNav, type World } from './lobby-frames.ts';
import { navigate, type NavEvent, type Outcome } from './lobby-nav.ts';
import type { SaveQueue } from './save.ts';

type Stepped = { before: World; outcome: Outcome; saved: Promise<void> | null };

export interface Step {
  readonly event: NavEvent;
  readonly before: World;
  readonly outcome: Outcome;
}

export interface Storing {
  readonly world: World;
  readonly version: number;
  readonly step: Step | null;
}

export type StoreEvent = {
  readonly type: 'Step';
  readonly event: NavEvent;
  readonly before: World;
  readonly outcome: Outcome;
};

export const unstored = (career: CareerState): Storing => ({
  world: { career, nav: startNav(career) },
  version: 0,
  step: null,
});

export function stored(s: Storing, e: StoreEvent | Clocked): Storing {
  if (e.type !== 'Step') return s;
  const outcome = e.before === s.world ? e.outcome : navigate(s.world, e.event);
  return {
    world: outcome.world,
    version:
      outcome.world.career !== s.world.career ? s.version + 1 : s.version,
    step: { event: e.event, before: s.world, outcome },
  };
}

export interface LobbyStore {
  world(): World;
  dispatch(event: NavEvent): Outcome;
}

export function createLobbyStore(
  career: CareerState,
  queue: SaveQueue,
  stepped: (s: Stepped) => void
): LobbyStore {
  const held = hold<Storing, StoreEvent>(unstored(career), stored, (_, s) => {
    const { step, world, version } = s;
    if (!step) return;
    const { event, before, outcome } = step;
    trace('nav', `${eventName(event)} → ${outcome.said}`, {
      ...(event.type === 'Send' && { command: commandOf(event.command) }),
      ...(world.nav !== before.nav && { nav: world.nav }),
    });
    const broken = check(world);
    if (broken.length > 0) trace('nav', 'BROKEN', broken);
    const saved =
      world.career === before.career ? null : save(step, world, version);
    stepped({ before, outcome, saved });
  });

  function save({ before, outcome }: Step, world: World, version: number) {
    trace('career', `v${version}`, {
      applied: outcome.applied.map((c) => c.type),
      changed: changedFields(before.career, world.career),
    });
    trace('career', 'yours', careerSummary(world.career));
    return queue.save(before.career, world.career);
  }

  watch('nav', () => held.state.world.nav, true);
  watch('career', () => ({
    version: held.state.version,
    ...careerSummary(held.state.world.career),
  }));

  return {
    world: () => held.state.world,
    dispatch(event) {
      const before = held.state.world,
        outcome = navigate(before, event);
      held.send({ type: 'Step', event, before, outcome });
      return outcome;
    },
  };
}

const eventName = (event: NavEvent) =>
  event.type === 'Open'
    ? `Open ${event.screen}${event.argument ? ` ${compact(event.argument)}` : ''}`
    : event.type === 'Send'
      ? `Send ${event.command.type}`
      : event.type === 'Enlarge'
        ? `Enlarge ${event.card}`
        : event.type;
