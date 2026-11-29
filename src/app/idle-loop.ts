import type { Hearing } from '../audio/listen.ts';
import type { Screen } from '../play/status.ts';
import type { Eye } from '../render/snapshot.ts';
import { onBeats } from '../ui/base/beats.ts';
import { viewport } from '../ui/base/page.ts';
import { onPressed } from '../ui/base/touch.ts';
import type { Services } from './services.ts';

export function idleLoop(
  { stage, play: { game, input }, audio, settings }: Services,
  o: {
    layer: HTMLElement;
    screen(): Screen;
    tapped(): boolean;
    cued(): boolean;
    sky?(dt: number, ground: Eye): Eye | null;
  }
) {
  let hearing: Hearing = {
    scene: game.snapshot(),
    status: { ...game.status(), ...game.kit() },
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
    hearing = {
      scene,
      status: { ...game.status(viewport().w, viewport().h), ...game.kit() },
      screen: o.screen(),
      map: false,
    };
    audio.update(hearing, settings.get().sound, dt);
    return scene;
  });
}
