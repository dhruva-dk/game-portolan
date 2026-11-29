import { own, tappable } from './tap-gate.ts';
import { nameOf, trace } from './trace.ts';

const TAP = 8;

export const eventTime = (e: Event) => e.timeStamp;

export const dragged = (x0: number, y0: number, x1: number, y1: number) =>
  Math.hypot(x1 - x0, y1 - y0) > TAP;

export function onTap(el: Element, act: (e: PointerEvent) => void) {
  tappable(el, act);
}

export function onHold(
  el: GlobalEventHandlers & Pick<Element, 'setPointerCapture'>,
  held: (on: boolean) => void
) {
  if (el instanceof Element) own(el);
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
  own(el);
  let id = -1,
    x = 0,
    y = 0,
    t = 0;
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (id !== -1) return;
    el.setPointerCapture(e.pointerId);
    [id, x, y, t] = [e.pointerId, e.clientX, e.clientY, eventTime(e)];
    trace('tap', `fired drag ${nameOf(el)}`);
    drag.move(0, 0, 0);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    drag.move(e.clientX - x, e.clientY - y, eventTime(e) - t);
    [x, y, t] = [e.clientX, e.clientY, eventTime(e)];
  });
  for (const end of ['pointerup', 'pointercancel'] as const)
    el.addEventListener(end, (e) => {
      if (e.pointerId !== id) return;
      e.stopPropagation();
      id = -1;
      drag.lift(eventTime(e) - t);
    });
}

export function keep(el: Element) {
  own(el);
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
