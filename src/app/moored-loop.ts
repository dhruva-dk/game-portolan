import type { Hearing } from '../audio/listen.ts';
import type { Screen } from '../play/player.ts';
import type { Eye } from '../render/snapshot.ts';
import { onBeats } from '../ui/base/beats.ts';
import { uiLayer, view } from '../ui/base/page.ts';
import { onPressed } from '../ui/base/touch.ts';
import type { Services } from './services.ts';

export function mooredLoop(
  { stage, moored: { game, input }, audio, settings }: Services,
  o: {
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
  onPressed(uiLayer(), () => {
    if (o.tapped()) audio.tap(hearing.screen);
  });
  onBeats(uiLayer(), (b) => {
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
