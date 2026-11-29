import type { Thumbs } from '../../play/thumbs.ts';
import { clamp } from '../../math/scalar.ts';
import { viewport } from '../base/page.ts';
import { aimed } from './aim.ts';
import { trace } from '../base/trace.ts';
import { hold, type Clocked } from '../base/hold.ts';

export const STICK = 56;
const LEFT = 0.45;
const KEYS = {
  right: ['KeyD', 'ArrowRight'],
  left: ['KeyA', 'ArrowLeft'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
} as const;

interface Finger {
  readonly x: number;
  readonly y: number;
}

interface Thumb extends Finger {
  readonly id: number;
  readonly cx: number;
  readonly cy: number;
}

export type Hands = { leftHanded: boolean; sensitivity: number };

const RIGHT_HANDED: Hands = { leftHanded: false, sensitivity: 1 };

export interface Fingers {
  readonly looks: ReadonlyMap<number, Finger>;
  readonly thumb: Thumb | null;
  readonly keys: ReadonlySet<string>;
  readonly lookX: number;
  readonly lookY: number;
  readonly fired: boolean;
  readonly holding: boolean;
  readonly healed: number | null;
  readonly gusted: boolean;
  readonly aiming: boolean;
}

export type FingersEvent =
  | {
      readonly type: 'Down';
      readonly id: number;
      readonly x: number;
      readonly y: number;
      readonly side: boolean;
      readonly steering: boolean;
      readonly reach: number;
      readonly w: number;
      readonly h: number;
    }
  | {
      readonly type: 'Move';
      readonly id: number;
      readonly x: number;
      readonly y: number;
      readonly k: number;
    }
  | { readonly type: 'Lift'; readonly id: number }
  | { readonly type: 'Key'; readonly code: string; readonly down: boolean }
  | { readonly type: 'Blur' }
  | { readonly type: 'Fire'; readonly down: boolean }
  | {
      readonly type: 'Aim';
      readonly x: number;
      readonly y: number;
      readonly held: boolean;
    }
  | { readonly type: 'Heal'; readonly slot: number }
  | { readonly type: 'Gust' }
  | { readonly type: 'Read' };

export const unfingered = (): Fingers => ({
  looks: new Map(),
  thumb: null,
  keys: new Set(),
  lookX: 0,
  lookY: 0,
  fired: false,
  holding: false,
  healed: null,
  gusted: false,
  aiming: false,
});

export const thumbing = (f: Fingers, e: { side: boolean; steering: boolean }) =>
  f.thumb === null && e.steering && e.side;

const without = <K, V>(m: ReadonlyMap<K, V>, k: K) => {
  const next = new Map(m);
  next.delete(k);
  return next;
};

export function fingered(f: Fingers, e: FingersEvent | Clocked): Fingers {
  switch (e.type) {
    case 'Down': {
      if (!thumbing(f, e))
        return { ...f, looks: new Map(f.looks).set(e.id, { x: e.x, y: e.y }) };
      const within = (v: number, size: number) =>
        clamp(v, e.reach, size - e.reach);
      return {
        ...f,
        thumb: {
          id: e.id,
          x: e.x,
          y: e.y,
          cx: within(e.x, e.w),
          cy: within(e.y, e.h),
        },
      };
    }
    case 'Move': {
      if (f.thumb && e.id === f.thumb.id)
        return { ...f, thumb: { ...f.thumb, x: e.x, y: e.y } };
      const was = f.looks.get(e.id);
      if (!was) return f;
      return {
        ...f,
        looks: new Map(f.looks).set(e.id, { x: e.x, y: e.y }),
        lookX: f.lookX + (e.x - was.x) * e.k,
        lookY: f.lookY + (e.y - was.y) * e.k,
      };
    }
    case 'Lift':
      if (f.thumb && e.id === f.thumb.id) return { ...f, thumb: null };
      return f.looks.has(e.id) ? { ...f, looks: without(f.looks, e.id) } : f;
    case 'Key': {
      if (f.keys.has(e.code) === e.down) return f;
      const keys = new Set(f.keys);
      if (e.down) keys.add(e.code);
      else keys.delete(e.code);
      return { ...f, keys };
    }
    case 'Blur':
      return {
        ...f,
        keys: new Set(),
        looks: new Map(),
        thumb: null,
        holding: false,
        aiming: false,
      };
    case 'Fire':
      return { ...f, holding: e.down, fired: f.fired || e.down };
    case 'Aim':
      return {
        ...f,
        lookX: f.lookX + e.x,
        lookY: f.lookY + e.y,
        aiming: e.held,
      };
    case 'Heal':
      return { ...f, healed: e.slot };
    case 'Gust':
      return { ...f, gusted: true };
    case 'Read':
      return f.lookX === 0 &&
        f.lookY === 0 &&
        !f.fired &&
        !f.gusted &&
        f.healed === null
        ? f
        : {
            ...f,
            lookX: 0,
            lookY: 0,
            fired: false,
            gusted: false,
            healed: null,
          };
    default:
      return f;
  }
}

export function thumbsOf(f: Fingers, reach: number): Thumbs {
  const pressed = (codes: readonly string[]) =>
    codes.some((c) => f.keys.has(c)) ? 1 : 0;
  const thumb = f.thumb;
  let stick: Thumbs['stick'] = null;
  if (thumb) {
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
  return {
    stick,
    look: { x: f.lookX, y: f.lookY, held: f.looks.size > 0 || f.aiming },
    fire: f.fired || f.holding || f.keys.has('Space'),
    heal: f.healed,
    gust: f.gusted,
  };
}

export interface Input {
  read(): Thumbs;
  fire(down: boolean): void;
  aim(dx: number, dy: number, aiming: boolean): void;
  heal(slot: number): void;
  gust(): void;
  dispose(): void;
}

export function createInput(
  element: HTMLElement,
  steers: () => boolean,
  hands: () => Hands = () => RIGHT_HANDED
): Input {
  const held = hold<Fingers, FingersEvent>(
    unfingered(),
    fingered,
    () => undefined
  );
  const send = held.send;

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
    const steering = steers(),
      f = held.state;
    trace(
      'sea',
      `canvas down → ${thumbing(f, { side, steering }) ? 'thumb' : 'look'}`,
      {
        id: e.pointerId,
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        side,
        steers: steering,
        thumbHeldBy: f.thumb?.id ?? -1,
        looks: f.looks.size,
        touchAction: getComputedStyle(element).touchAction,
      }
    );
    send({
      type: 'Down',
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      side,
      steering,
      reach: STICK * viewport().k,
      w: viewport().w,
      h: viewport().h,
    });
  });
  element.addEventListener('pointermove', (e) =>
    send({
      type: 'Move',
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      k: hands().sensitivity,
    })
  );
  const lift = (e: PointerEvent) => {
    const f = held.state;
    trace(
      'sea',
      `canvas ${e.type} ${e.pointerId === f.thumb?.id ? 'thumb' : f.looks.has(e.pointerId) ? 'look' : 'unknown'}`,
      { id: e.pointerId }
    );
    send({ type: 'Lift', id: e.pointerId });
  };
  element.addEventListener('pointerup', lift);
  element.addEventListener('pointercancel', lift);
  element.addEventListener('lostpointercapture', (e) => {
    const f = held.state;
    if (e.pointerId === f.thumb?.id || f.looks.has(e.pointerId))
      trace('sea', 'canvas lost capture of a finger it still holds', {
        id: e.pointerId,
      });
  });
  const down = (e: KeyboardEvent) =>
    send({ type: 'Key', code: e.code, down: true });
  const up = (e: KeyboardEvent) =>
    send({ type: 'Key', code: e.code, down: false });
  const blur = () => {
    trace('sea', 'window blur: fingers dropped');
    send({ type: 'Blur' });
  };
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  addEventListener('blur', blur);

  return {
    read(): Thumbs {
      const thumbs = thumbsOf(held.state, STICK * viewport().k);
      send({ type: 'Read' });
      return thumbs;
    },
    fire(down: boolean) {
      send({ type: 'Fire', down });
    },
    aim(dx: number, dy: number, aiming: boolean) {
      const [x, y] = aimed([dx, dy], hands().sensitivity);
      send({ type: 'Aim', x, y, held: aiming });
    },
    heal(slot: number) {
      send({ type: 'Heal', slot });
    },
    gust() {
      send({ type: 'Gust' });
    },
    dispose() {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', blur);
    },
  };
}
