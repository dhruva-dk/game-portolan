import type { CareerState } from '../career/state.ts';
import { PLAIN } from '../play/livery-look.ts';
import { uiLayer } from '../ui/base/page.ts';
import { BESIDE } from './framings.ts';
import { painter } from './repaint.ts';
import type { Founded } from './launch.ts';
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
  void s.ready.then(() => {
    void o.ready();
    services.founding.open({
      existing: existing !== null,
      started: o.started,
      closed: o.closed,
      wear: repaint,
    });
  });
  mooredLoop(services, {
    layer: uiLayer(),
    screen: () => 'lobby',
    tapped: () => true,
    cued: () => true,
  });
}
