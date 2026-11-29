import { runNewCareer } from '../../src/app/new-career-scene.ts';
import { planetSeed } from '../../src/career/fit.ts';
import { rehearsed } from '../../src/career/staged.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import { uiLayer } from '../../src/ui/base/page.ts';
import { FIXED_PLANET, lobbyAt } from './career-screens.ts';
import { number, params, safeArea, setupOf, type Setup } from './params.ts';
import type { Plan } from './plan.ts';

export function newCareer(release: Setup): Plan {
  const seed = params.get('seed'),
    races = Math.max(0, Math.floor(number('races', 0)));
  const existing = seed === null ? null : rehearsed(seed, races);
  const planet = existing === null ? FIXED_PLANET : planetSeed(existing);
  return {
    kind: 'scene',
    setup: {
      ...setupOf(release),
      seed: seedOf(planet),
      name: planet,
      meter: params.has('meter'),
    },
    two: false,
    hands: 'right',
    run(services, cover) {
      safeArea(uiLayer());
      runNewCareer(services, existing, {
        ready: () => cover.show(false),
        started({ options }) {
          lobbyAt({
            seed: options.seed,
            name: options.name,
            dye: String(options.livery.dye),
            pattern: String(options.livery.pattern),
            emblem: String(options.emblem),
          });
        },
        closed() {
          if (seed !== null) lobbyAt({ seed, races: String(races) });
        },
      });
    },
  };
}
