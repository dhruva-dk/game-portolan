import type { Screen } from '../play/status.ts';
import type { Eye } from '../render/snapshot.ts';
import { onBeats } from '../ui/base/beats.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';
import { viewport } from '../ui/base/page.ts';
import { onPressed } from '../ui/base/touch.ts';
import type { Services } from './services.ts';

export interface Idling {
  readonly screen: Screen;
}

export type IdleEvent = { readonly type: 'Heard'; readonly screen: Screen };

export const idled = (s: Idling, e: IdleEvent | Clocked): Idling =>
  e.type === 'Heard' && e.screen !== s.screen ? { screen: e.screen } : s;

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
  const heard = hold<Idling, IdleEvent>(
    { screen: o.screen() },
    idled,
    () => undefined
  );
  onPressed(o.layer, () => {
    if (o.tapped()) audio.tap(heard.state.screen);
  });
  onBeats(o.layer, (b) => {
    if (o.cued()) audio.cue(b);
  });
  stage.draw((dt) => {
    game.step(dt, input.read());
    const scene = game.snapshot();
    const sky = o.sky?.(dt, scene.eye) ?? null;
    if (sky) scene.eye = sky;
    const screen = o.screen();
    heard.send({ type: 'Heard', screen });
    audio.update(
      {
        scene,
        status: { ...game.status(viewport().w, viewport().h), ...game.kit() },
        screen,
        map: false,
      },
      settings.get().sound,
      dt
    );
    return scene;
  });
}
