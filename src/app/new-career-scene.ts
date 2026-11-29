import type { CareerState } from '../career/state.ts';
import { newCareerView } from '../career/views/new-career.ts';
import { PLAIN, lookOf } from '../play/livery-look.ts';
import { rolled } from '../planet/seeds.ts';
import { uiLayer } from '../ui/base/page.ts';
import { createNewCareer } from '../ui/lobby/new-career.ts';
import type { NewCareerPort } from '../ui/lobby/port.ts';
import { BESIDE } from './framings.ts';
import { painter } from './repaint.ts';
import { begun, type Founded } from './launch.ts';
import { mooredLoop } from './moored-loop.ts';
import type { Services } from './services.ts';

export function runNewCareer(
  services: Services,
  existing: CareerState | null,
  o: { ready(): Promise<void>; started(founded: Founded): void; closed(): void }
) {
  const { stage: s, moored } = services,
    { game } = moored;
  game.paint(PLAIN);
  game.stage({ framing: BESIDE });
  uiLayer();
  const repaint = painter((look) => game.paint(look), PLAIN);
  const port: NewCareerPort = {
    start: (options) => o.started(begun(options)),
    close: () => o.closed(),
    scene: {
      wear(livery, emblem) {
        repaint(
          livery === null
            ? { ...PLAIN, emblem: emblem ?? PLAIN.emblem }
            : lookOf({ ...livery, emblem: emblem ?? undefined })
        );
      },
    },
  };
  const screen = createNewCareer(port);
  const seed = rolled(Math.random),
    existed = existing !== null;
  void s.ready.then(() => {
    void o.ready();
    screen.show((form) =>
      newCareerView(form, { rolled: seed, existing: existed })
    );
  });
  mooredLoop(services, {
    layer: uiLayer(),
    screen: () => 'lobby',
    tapped: () => true,
    cued: () => true,
  });
}
