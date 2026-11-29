import type { Thumbs } from '../../play/thumbs.ts';
import { clamp } from '../../math/scalar.ts';
import { viewport } from '../base/page.ts';
import { aimed } from './aim.ts';
import { trace } from '../base/trace.ts';

export const STICK = 56;
const LEFT = 0.45;
const KEYS = {
  right: ['KeyD', 'ArrowRight'],
  left: ['KeyA', 'ArrowLeft'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
} as const;

interface Finger {
  x: number;
  y: number;
}

export type Hands = { leftHanded: boolean; sensitivity: number };

const RIGHT_HANDED: Hands = { leftHanded: false, sensitivity: 1 };

export function createInput(
  element: HTMLElement,
  steers: () => boolean,
  hands: () => Hands = () => RIGHT_HANDED
) {
  const looks = new Map<number, Finger>();
  const thumb = { id: -1, x: 0, y: 0, cx: 0, cy: 0 };
  const keys = new Set<string>();
  let lookX = 0,
    lookY = 0,
    fired = false,
    holding = false,
    healed: number | null = null,
    gusted = false,
    aiming = false;

  element.addEventListener('pointerdown', (e) => {
    try {
      element.setPointerCapture(e.pointerId);
    } catch (error) {
      trace('sea', 'setPointerCapture threw', { error: String(error) });
      throw error;
    }
    const side = hands().leftHanded
      ? e.clientX > viewport().w * (1 - LEFT)
      : e.clientX < viewport().w * LEFT;
    const steering = steers();
    trace(
      'sea',
      `canvas down → ${thumb.id < 0 && steering && side ? 'thumb' : 'look'}`,
      {
        id: e.pointerId,
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        side,
        steers: steering,
        thumbHeldBy: thumb.id,
        looks: looks.size,
        touchAction: getComputedStyle(element).touchAction,
      }
    );
    if (thumb.id < 0 && steering && side) {
      const reach = STICK * viewport().k,
        within = (v: number, size: number) => clamp(v, reach, size - reach);
      [thumb.id, thumb.x, thumb.y] = [e.pointerId, e.clientX, e.clientY];
      [thumb.cx, thumb.cy] = [
        within(e.clientX, viewport().w),
        within(e.clientY, viewport().h),
      ];
    } else looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  element.addEventListener('pointermove', (e) => {
    if (e.pointerId === thumb.id) {
      thumb.x = e.clientX;
      thumb.y = e.clientY;
      return;
    }
    const f = looks.get(e.pointerId);
    if (!f) return;
    const k = hands().sensitivity;
    lookX += (e.clientX - f.x) * k;
    lookY += (e.clientY - f.y) * k;
    f.x = e.clientX;
    f.y = e.clientY;
  });
  const lift = (e: PointerEvent) => {
    trace(
      'sea',
      `canvas ${e.type} ${e.pointerId === thumb.id ? 'thumb' : looks.has(e.pointerId) ? 'look' : 'unknown'}`,
      { id: e.pointerId }
    );
    if (e.pointerId === thumb.id) thumb.id = -1;
    else looks.delete(e.pointerId);
  };
  element.addEventListener('pointerup', lift);
  element.addEventListener('pointercancel', lift);
  element.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === thumb.id || looks.has(e.pointerId))
      trace('sea', 'canvas lost capture of a finger it still holds', {
        id: e.pointerId,
      });
  });
  const down = (e: KeyboardEvent) => keys.add(e.code);
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  const blur = () => {
    trace('sea', 'window blur: fingers dropped');
    keys.clear();
    looks.clear();
    thumb.id = -1;
    holding = false;
    aiming = false;
  };
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  addEventListener('blur', blur);

  const pressed = (codes: readonly string[]) => {
    for (const c of codes) if (keys.has(c)) return 1;
    return 0;
  };

  return {
    read(): Thumbs {
      let stick: Thumbs['stick'] = null;
      if (thumb.id >= 0) {
        const reach = STICK * viewport().k;
        const x = (thumb.x - thumb.cx) / reach,
          y = (thumb.cy - thumb.y) / reach,
          over = Math.max(1, Math.hypot(x, y));
        stick = { x: x / over, y: y / over, center: [thumb.cx, thumb.cy] };
      } else {
        const x = pressed(KEYS.right) - pressed(KEYS.left),
          y = pressed(KEYS.up) - pressed(KEYS.down);
        const size = Math.hypot(x, y);
        if (size > 0) stick = { x: x / size, y: y / size, center: null };
      }
      const look = { x: lookX, y: lookY, held: looks.size > 0 || aiming };
      lookX = lookY = 0;
      const fire = fired || holding || keys.has('Space'),
        heal = healed,
        gust = gusted;
      fired = gusted = false;
      healed = null;
      return { stick, look, fire, heal, gust };
    },
    fire(down: boolean) {
      holding = down;
      if (down) fired = true;
    },
    aim(dx: number, dy: number, held: boolean) {
      const [x, y] = aimed([dx, dy], hands().sensitivity);
      lookX += x;
      lookY += y;
      aiming = held;
    },
    heal(slot: number) {
      healed = slot;
    },
    gust() {
      gusted = true;
    },
    dispose() {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', blur);
    },
  };
}
