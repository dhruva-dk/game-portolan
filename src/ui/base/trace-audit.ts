import { hold, type Clocked } from './hold.ts';
import { after } from './clock.ts';
import {
  TRACE,
  firedSoFar,
  isElement,
  nameOf,
  snapshot,
  trace,
  traceTime,
} from './trace.ts';

const hiddenUp = (el: Element) => el.closest('[hidden], [inert]') !== null;

const inside = (r: DOMRect, x: number, y: number, by = 0) =>
  r.width > 2 * by &&
  x >= r.left + by &&
  x <= r.right - by &&
  y >= r.top + by &&
  y <= r.bottom - by;

const clippedAt = (el: Element, x: number, y: number) =>
  [...ancestors(el)].some(
    (a) =>
      a !== el &&
      getComputedStyle(a).overflow !== 'visible' &&
      !inside(a.getBoundingClientRect(), x, y)
  );

function why(el: Element) {
  const style = getComputedStyle(el),
    blocked = [...ancestors(el)].find(
      (a) => a instanceof HTMLElement && a.style.pointerEvents === 'none'
    );
  return {
    tap: nameOf(el),
    pe: style.pointerEvents,
    gone: el.closest('.gone') !== null,
    blockedBy: blocked ? nameOf(blocked) : null,
    opacity: style.opacity,
  };
}

function* ancestors(el: Element) {
  for (let at: Element | null = el; at; at = at.parentElement) yield at;
}

const targetsAt = (x: number, y: number) =>
  Array.from(document.querySelectorAll('.ui [data-tap]')).filter((el) => {
    if (hiddenUp(el)) return false;
    return (
      inside(el.getBoundingClientRect(), x, y, TRACE.edge) &&
      !clippedAt(el, x, y)
    );
  });

export function audit(reason: string): void {
  if (typeof document === 'undefined') return;
  const layer = document.querySelector('.ui');
  const screens = layer
    ? Array.from(layer.children).flatMap((el) =>
        el instanceof HTMLElement && !el.hidden
          ? [
              {
                ui: nameOf(el),
                gone: el.classList.contains('gone'),
                press: el.classList.contains('press'),
                opacity: el.style.opacity || '',
              },
            ]
          : []
      )
    : [];
  const catchers = Array.from(
    document.querySelectorAll('.ui .screen.press:not(.gone)')
  ).flatMap((el) => (hiddenUp(el) ? [] : [nameOf(el)]));
  const off = Array.from(
    document.querySelectorAll('.ui [style*="pointer-events"]')
  )
    .filter(
      (el) =>
        el instanceof HTMLElement &&
        el.style.pointerEvents === 'none' &&
        !hiddenUp(el) &&
        el.querySelector('[data-tap]') !== null
    )
    .map((el) => nameOf(el, true));
  const covered = Array.from(
    document.querySelectorAll('.ui [data-tap]')
  ).flatMap((el) => {
    if (hiddenUp(el) || el.closest('.gone')) return [];
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return [];
    const hit = document.elementFromPoint(
      r.left + r.width / 2,
      r.top + r.height / 2
    );
    return hit && (hit === el || el.contains(hit))
      ? []
      : [{ tap: nameOf(el), by: nameOf(hit) }];
  });
  trace('audit', reason, {
    screens,
    catchers,
    off,
    covered,
    state: snapshot(false),
  });
}

type Press = {
  x: number;
  y: number;
  at: number;
  el: Element | null;
  name: string;
  fired: number;
  under: Element[];
};

export type Presses = ReadonlyMap<number, Press>;

export type PressEvent =
  | { type: 'Down'; id: number; press: Press }
  | { type: 'Up'; id: number };

export function pressed(s: Presses, e: PressEvent | Clocked): Presses {
  switch (e.type) {
    case 'Down':
      return new Map(s).set(e.id, e.press);
    case 'Up': {
      if (!s.has(e.id)) return s;
      const left = new Map(s);
      left.delete(e.id);
      return left;
    }
    default:
      return s;
  }
}

export function touches() {
  const presses = hold<Presses, PressEvent>(
    new Map(),
    pressed,
    () => undefined
  );
  const spot = (e: PointerEvent) => ({
    id: e.pointerId,
    kind: e.pointerType,
    x: Math.round(e.clientX),
    y: Math.round(e.clientY),
  });
  addEventListener(
    'pointerdown',
    (e) => {
      const el = isElement(e.target) ? e.target : null,
        name = nameOf(el);
      presses.send({
        type: 'Down',
        id: e.pointerId,
        press: {
          x: e.clientX,
          y: e.clientY,
          at: traceTime(),
          el,
          name,
          fired: firedSoFar(),
          under: el?.closest('[data-tap]')
            ? []
            : targetsAt(e.clientX, e.clientY),
        },
      });
      const under = document.elementFromPoint(e.clientX, e.clientY);
      trace('touch', `down ${name}`, {
        ...spot(e),
        ...(under !== el && { under: nameOf(under) }),
        ...snapshot(true),
      });
    },
    true
  );
  addEventListener(
    'pointerup',
    (e) => {
      const p = presses.state.get(e.pointerId);
      presses.send({ type: 'Up', id: e.pointerId });
      const moved = p ? Math.hypot(e.clientX - p.x, e.clientY - p.y) : -1;
      trace('touch', `up ${nameOf(e.target)}`, {
        ...spot(e),
        ms: p ? Math.round(traceTime() - p.at) : null,
        moved: Math.round(moved),
      });
      if (!p) return;
      const detached = p.el !== null && !p.el.isConnected;
      if (detached) trace('touch', `${p.name} was redrawn during the press`);
      if (moved > TRACE.tap) return;
      const tapped = p.el?.closest('[data-tap]') ?? null;
      if (!tapped) {
        const missed = targetsAt(e.clientX, e.clientY).filter((t) =>
          p.under.includes(t)
        );
        if (missed.length > 0) {
          trace(
            'touch',
            `MISSED ${missed.map((el) => nameOf(el, true)).join(' ')} under the finger; it hit ${p.name}`,
            missed.map(why)
          );
          audit('missed tap');
        }
        return;
      }
      if (tapped.matches('input, textarea')) return;
      after(TRACE.deadMs, () => {
        if (firedSoFar() !== p.fired) return;
        trace(
          'touch',
          `DEAD ${p.name}: pressed and lifted, nothing fired${detached ? '; DETACHED: it was removed during the press' : ''}`
        );
        audit('dead tap');
      });
    },
    true
  );
  for (const kind of ['pointercancel', 'lostpointercapture'] as const)
    addEventListener(
      kind,
      (e) => {
        if (kind === 'pointercancel')
          presses.send({ type: 'Up', id: e.pointerId });
        trace('touch', `${kind} ${nameOf(e.target)}`, spot(e));
      },
      true
    );
  for (const kind of ['touchstart', 'touchend', 'touchcancel'] as const)
    addEventListener(
      kind,
      (e) =>
        trace('touch', `${kind} ${nameOf(e.target)}`, {
          fingers: e.touches.length,
          changed: e.changedTouches.length,
        }),
      { capture: true, passive: true }
    );
}
