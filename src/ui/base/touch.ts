import { own, tappable } from './tap-gate.ts';
import { hold, type Clocked } from './hold.ts';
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

export interface Dragging {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly t: number;
  readonly moved: readonly [number, number, number] | null;
  readonly lifted: { readonly still: number } | null;
}

export type DragEvent = {
  readonly type: 'Down' | 'Move' | 'Up';
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly t: number;
};

export const undragging: Dragging = {
  id: -1,
  x: 0,
  y: 0,
  t: 0,
  moved: null,
  lifted: null,
};

export function dragging(d: Dragging, e: DragEvent | Clocked): Dragging {
  switch (e.type) {
    case 'Down':
      return d.id !== -1
        ? d
        : { ...d, id: e.id, x: e.x, y: e.y, t: e.t, moved: [0, 0, 0] };
    case 'Move':
      return e.id !== d.id
        ? d
        : {
            ...d,
            x: e.x,
            y: e.y,
            t: e.t,
            moved: [e.x - d.x, e.y - d.y, e.t - d.t],
          };
    case 'Up':
      return e.id !== d.id || d.id === -1
        ? d
        : { ...d, id: -1, lifted: { still: e.t - d.t } };
    default:
      return d;
  }
}

export function onDrag(
  el: HTMLElement,
  drag: {
    move(dx: number, dy: number, ms: number): void;
    lift(still: number): void;
  }
) {
  own(el);
  const held = hold<Dragging, DragEvent>(undragging, dragging, (was, d) => {
    if (was.id === -1 && d.id !== -1) trace('tap', `fired drag ${nameOf(el)}`);
    if (d.moved !== was.moved && d.moved) drag.move(...d.moved);
    if (d.lifted !== was.lifted && d.lifted) drag.lift(d.lifted.still);
  });
  const sent = (type: DragEvent['type'], e: PointerEvent) =>
    held.send({
      type,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: eventTime(e),
    });
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (held.state.id !== -1) return;
    el.setPointerCapture(e.pointerId);
    sent('Down', e);
  });
  el.addEventListener('pointermove', (e) => sent('Move', e));
  for (const end of ['pointerup', 'pointercancel'] as const)
    el.addEventListener(end, (e) => {
      if (e.pointerId !== held.state.id) return;
      e.stopPropagation();
      sent('Up', e);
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
