import type { Hearing } from '../audio/listen.ts';
import type { Screen } from '../play/player.ts';
import type { Eye } from '../render/snapshot.ts';
import { onBeats } from '../ui/base/beats.ts';
import { view } from '../ui/base/page.ts';
import { onPressed } from '../ui/base/touch.ts';
import type { Services } from './services.ts';

export function mooredLoop(
  { stage, moored: { game, input }, audio, settings }: Services,
  o: {
    layer: HTMLElement;
    screen(): Screen;
    tapped(): boolean;
    cued(): boolean;
    sky?(dt: number, ground: Eye): Eye | null;
  }
) {
  const status = Object.assign({}, game.status(), game.kit());
  const hearing: Hearing = {
    scene: game.snapshot(),
    status,
    screen: o.screen(),
    map: false,
  };
  onPressed(o.layer, () => {
    if (o.tapped()) audio.tap(hearing.screen);
  });
  onBeats(o.layer, (b) => {
    if (o.cued()) audio.cue(b);
  });
  stage.draw((dt) => {
    game.step(dt, input.read());
    const scene = game.snapshot();
    const sky = o.sky?.(dt, scene.eye) ?? null;
    if (sky) scene.eye = sky;
    hearing.scene = scene;
    hearing.status = Object.assign(
      status,
      game.status(view.w, view.h),
      game.kit()
    );
    hearing.screen = o.screen();
    audio.update(hearing, settings.get().sound, dt);
    return scene;
  });
}
