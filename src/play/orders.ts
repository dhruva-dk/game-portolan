import { STICK } from './tuning.ts';
import { add, scale, type Vec3 } from '../math/sphere.ts';
import type { Hands } from '../sim/controls.ts';
import type { Sight } from '../sim/sight.ts';
import type { Helm } from '../sim/ship.ts';
import type { Thumbs } from './player.ts';

export interface Pressed {
  readonly fire: boolean;
  readonly heal: number | null;
  readonly gust: boolean;
}

export const UNPRESSED: Pressed = { fire: false, heal: null, gust: false };

export const stopped = (): Helm => ({ course: null, throttle: 0 });

export function helmOf(
  stick: Thumbs['stick'],
  axes: () => { ahead: Vec3; right: Vec3 }
): Helm {
  const push = stick ? Math.hypot(stick.x, stick.y) : 0;
  if (!stick || push < STICK.dead) return stopped();
  const { ahead, right } = axes();
  return {
    course: add(scale(ahead, stick.y), right, stick.x),
    throttle: Math.min(1, (push - STICK.dead) / (1 - STICK.dead)),
  };
}

export const pressed = (was: Pressed, thumbs: Thumbs): Pressed => ({
  fire: was.fire || thumbs.fire,
  heal: thumbs.heal !== null ? thumbs.heal : was.heal,
  gust: was.gust || thumbs.gust,
});

export const handsOf = (
  helm: Helm,
  aim: Sight,
  down: Pressed,
  afloat: boolean
): Hands => ({
  course: helm.course,
  throttle: helm.throttle,
  aim,
  fire: afloat && down.fire,
  gust: down.gust,
  heal: down.heal,
});

export const sent = (down: Pressed): Pressed => ({
  fire: down.fire,
  heal: null,
  gust: false,
});

export const stepped = (down: Pressed, steps: number): Pressed =>
  steps > 0 ? { ...down, fire: false } : down;
