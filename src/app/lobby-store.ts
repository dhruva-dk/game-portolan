import type { CareerState } from '../career/state.ts';
import { compact, trace, watch } from '../ui/base/trace.ts';
import { careerSummary, changedFields, commandOf } from './career-trace.ts';
import { check } from './lobby-fit.ts';
import { startNav, type World } from './lobby-frames.ts';
import { navigate, type NavEvent, type Outcome } from './lobby-nav.ts';
import type { SaveQueue } from './save.ts';

type Stepped = { before: World; outcome: Outcome; saved: Promise<void> | null };

export function createLobbyStore(
  career: CareerState,
  queue: SaveQueue,
  stepped: (s: Stepped) => void
) {
  let world: World = { career, nav: startNav(career) },
    version = 0;

  watch('nav', () => world.nav, true);
  watch('career', () => ({ version, ...careerSummary(world.career) }));

  return {
    world: () => world,
    dispatch(event: NavEvent): Outcome {
      const before = world;
      const outcome = navigate(world, event);
      world = outcome.world;
      trace('nav', `${eventName(event)} → ${outcome.said}`, {
        ...(event.type === 'Send' && { command: commandOf(event.command) }),
        ...(world.nav !== before.nav && { nav: world.nav }),
      });
      const broken = check(world);
      if (broken.length > 0) trace('nav', 'BROKEN', broken);
      let saved: Promise<void> | null = null;
      if (world.career !== before.career) {
        version++;
        trace('career', `v${version}`, {
          applied: outcome.applied.map((c) => c.type),
          changed: changedFields(before.career, world.career),
        });
        trace('career', 'yours', careerSummary(world.career));
        saved = queue.save(before.career, world.career);
      }
      stepped({ before, outcome, saved });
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
