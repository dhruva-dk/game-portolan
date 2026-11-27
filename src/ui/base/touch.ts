import { nameOf, trace } from './trace.ts';

const TAP = 8;

export const dragged = (x0: number, y0: number, x1: number, y1: number) =>
  Math.hypot(x1 - x0, y1 - y0) > TAP;

// The named button each finger went down on. A screen may redraw while a
// finger rests on a button, so the finger lifts from a new button with the
// same name in the same place; the tap belongs to that one.
const pressed = new Map<number, { name: string; x: number; y: number }>();
let forgetting = false;

const named = (el: GlobalEventHandlers) =>
  el instanceof Element && el.hasAttribute('data-tap') ? nameOf(el) : null;

function forgetLifted() {
  if (forgetting) return;
  forgetting = true;
  for (const end of ['pointerup', 'pointercancel'] as const)
    addEventListener(
      end,
      (e) => window.setTimeout(() => pressed.delete(e.pointerId)),
      true
    );
}

export function onTap(el: GlobalEventHandlers, act: (e: PointerEvent) => void) {
  let id = -1,
    x = 0,
    y = 0;
  forgetLifted();
  el.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    x = e.clientX;
    y = e.clientY;
    const name = named(el);
    if (name) pressed.set(id, { name, x, y });
    e.stopPropagation();
  });
  el.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    const name = nameOf(el),
      was = pressed.get(e.pointerId),
      redrawn =
        e.pointerId !== id && was !== undefined && was.name === named(el);
    const from = redrawn ? was : { x, y };
    if (e.pointerId !== id && !redrawn)
      trace('tap', `refused ${name}: other pointer`, {
        down: id,
        up: e.pointerId,
      });
    else if (dragged(from.x, from.y, e.clientX, e.clientY))
      trace('tap', `refused ${name}: dragged`, {
        by: Math.round(Math.hypot(e.clientX - from.x, e.clientY - from.y)),
      });
    else {
      trace(
        'tap',
        `fired ${name}${redrawn ? ' (redrawn under the finger)' : ''}`
      );
      act(e);
    }
    pressed.delete(e.pointerId);
    id = -1;
  });
  el.addEventListener('pointercancel', () => {
    if (id !== -1) trace('tap', `cancelled ${nameOf(el)}`);
    id = -1;
  });
}

export function onHold(
  el: GlobalEventHandlers & Pick<Element, 'setPointerCapture'>,
  held: (on: boolean) => void
) {
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    trace('tap', `fired hold ${nameOf(el)}`);
    held(true);
  });
  for (const lift of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const)
    el.addEventListener(lift, () => {
      trace('tap', `released hold ${nameOf(el)} (${lift})`);
      held(false);
    });
}

export function onDrag(
  el: HTMLElement,
  drag: {
    move(dx: number, dy: number, ms: number): void;
    lift(still: number): void;
  }
) {
  let id = -1,
    x = 0,
    y = 0,
    t = 0;
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (id !== -1) return;
    el.setPointerCapture(e.pointerId);
    [id, x, y, t] = [e.pointerId, e.clientX, e.clientY, e.timeStamp];
    trace('tap', `fired drag ${nameOf(el)}`);
    drag.move(0, 0, 0);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    drag.move(e.clientX - x, e.clientY - y, e.timeStamp - t);
    [x, y, t] = [e.clientX, e.clientY, e.timeStamp];
  });
  for (const end of ['pointerup', 'pointercancel'] as const)
    el.addEventListener(end, (e) => {
      if (e.pointerId !== id) return;
      e.stopPropagation();
      id = -1;
      drag.lift(e.timeStamp - t);
    });
}

export function keep(el: Element) {
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
}

export function onPressed(layer: HTMLElement, act: () => void) {
  layer.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target instanceof Element && e.target.closest('.press')) act();
    },
    true
  );
}
