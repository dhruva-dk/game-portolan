import { MOTION } from '../base/tokens.ts';
import { INK, r2 } from '../draw/ink.ts';
import { eventTime } from '../base/touch.ts';
import { viewport } from '../base/page.ts';
import { now } from '../base/clock.ts';
import { hold } from '../base/hold.ts';
import {
  EDGE,
  mostOf,
  scrolled,
  unscrolled,
  type ListEvent,
  type ListState,
} from './scroll.ts';

export type Box = { x: number; y: number; w: number; h: number };

type List = {
  el: HTMLElement;
  show(rows: readonly HTMLElement[]): void;
  to(index: number, instant?: boolean): void;
  near(index: number): boolean;
  rows(): readonly HTMLElement[];
};

const THUMB = { w: 3, inset: 2, least: 18, opacity: 0.4 } as const;

function drawList(
  el: HTMLElement,
  strip: HTMLElement,
  thumb: HTMLElement,
  a: ListState,
  b: ListState
) {
  const rows = b.rows ?? [],
    { row, h } = b;
  if (b.rows !== a.rows) {
    rows.forEach((r, i) => {
      r.style.position = 'absolute';
      r.style.left = '0';
      r.style.right = '0';
      r.style.top = `${EDGE + i * row}px`;
      r.style.height = `${row}px`;
    });
    strip.replaceChildren(...rows);
    strip.style.height = `${rows.length * row + 2 * EDGE}px`;
  }
  if (b.press?.moving && !a.press?.moving) {
    el.setPointerCapture(b.press.id);
    el.querySelectorAll('.down').forEach((down) =>
      down.classList.remove('down')
    );
  }
  if (b.rows !== a.rows || b.y !== a.y) {
    const y = b.y,
      most = mostOf(b),
      reach = MOTION.list.margin * row;
    strip.style.transform = `translateY(${r2(-y)}px)`;
    rows.forEach((r, i) => {
      const top = EDGE + i * row - y,
        far = top + row < -reach || top > h + reach;
      if (r.hidden !== far) r.hidden = far;
    });
    const content = rows.length * row + 2 * EDGE;
    if (content > h) {
      const size = Math.max(THUMB.least, (h * h) / content),
        over = y < 0 ? y : y > most ? y - most : 0,
        squeezed = Math.max(THUMB.least / 2, size - Math.abs(over)),
        at = ((Math.min(most, Math.max(0, y)) / most) * (h - size)) | 0;
      thumb.style.height = `${r2(squeezed)}px`;
      thumb.style.transform = `translateY(${r2(over < 0 ? 0 : over > 0 ? h - squeezed : at)}px)`;
    }
  }
  if (b.thumb !== a.thumb)
    thumb.style.opacity = b.thumb ? `${THUMB.opacity}` : '0';
}

export function createList(parent: HTMLElement, box: Box, row: number): List {
  const { fade } = MOTION.list.thumb;
  const el = document.createElement('div');
  el.className = 'list press';
  el.style.cssText =
    `position:absolute;left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;` +
    `overflow:hidden;touch-action:none;cursor:default;` +
    `mask-image:linear-gradient(transparent, #000 ${EDGE}px, #000 calc(100% - ${EDGE}px), transparent);` +
    `-webkit-mask-image:linear-gradient(transparent, #000 ${EDGE}px, #000 calc(100% - ${EDGE}px), transparent)`;
  parent.append(el);
  const strip = document.createElement('div');
  strip.style.cssText = 'position:absolute;left:0;top:0;right:0;';
  const thumb = document.createElement('div');
  thumb.style.cssText =
    `position:absolute;right:${THUMB.inset}px;top:0;width:${THUMB.w}px;border-radius:${THUMB.w}px;background:${INK.iron};` +
    `opacity:0;transition:opacity ${fade}ms ease;`;
  el.append(strip, thumb);

  const list = hold<ListState, ListEvent>(
    unscrolled(box.h, row),
    scrolled,
    (a, b) => drawList(el, strip, thumb, a, b)
  );
  const point = (e: PointerEvent) => ({
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    stamp: eventTime(e),
  });

  el.addEventListener(
    'pointerdown',
    (e) => list.send({ type: 'Down', ...point(e) }),
    true
  );
  el.addEventListener(
    'pointermove',
    (e) => list.send({ type: 'Move', k: viewport().k, ...point(e) }),
    true
  );
  const lift = (e: PointerEvent) =>
    list.send({
      type: 'Lift',
      id: e.pointerId,
      stamp: eventTime(e),
      at: now(),
    });
  el.addEventListener('pointerup', lift, true);
  el.addEventListener('pointercancel', lift, true);
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      list.send({ type: 'Wheel', dy: e.deltaY, k: viewport().k, at: now() });
    },
    { passive: false }
  );

  return {
    el,
    show: (rows) => list.send({ type: 'Show', rows }),
    to: (index, instant = false) =>
      list.send({ type: 'To', index, instant, at: now() }),
    rows: () => list.state.rows ?? [],
    near(index) {
      const top = EDGE + index * row - list.state.y;
      return top + row > 0 && top < box.h;
    },
  };
}
