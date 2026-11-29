import type { CareerState } from '../career/state.ts';
import { PLAIN } from '../play/livery-look.ts';
import { uiLayer } from '../ui/base/page.ts';
import { BESIDE } from './framings.ts';
import { painter } from './repaint.ts';
import type { Begun } from './launch.ts';
import { idleLoop } from './idle-loop.ts';
import type { Services } from './services.ts';

export function runNewCareer(
  services: Services,
  existing: CareerState | null,
  o: { ready(): Promise<void>; started(founded: Begun): void; closed(): void }
) {
  const { stage: s, play } = services,
    { game } = play;
  game.paint(PLAIN);
  game.stage({ framing: BESIDE });
  uiLayer();
  const repaint = painter((look) => game.paint(look), PLAIN);
  void s.ready.then(() => {
    void o.ready();
    services.newCareer.open({
      existing: existing !== null,
      started: o.started,
      closed: o.closed,
      wear: repaint,
    });
  });
  idleLoop(services, {
    layer: uiLayer(),
    screen: () => 'lobby',
    tapped: () => true,
    cued: () => true,
  });
}
