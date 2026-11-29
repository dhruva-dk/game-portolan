import { bubble, type Side } from '../widgets/speech-bubble.ts';
import { MOTION } from '../base/tokens.ts';
import { INK, svg } from '../draw/ink.ts';
import { onTap } from '../base/touch.ts';
import { viewport } from '../base/page.ts';
import { endless, whenStill } from '../base/still.ts';
import { trace } from '../base/trace.ts';

export type Beside = { el: Element; side: Side; aim?: number };

export type Anchor = (at: string) => Beside | null;

export const nowhere: Anchor = () => null;

const within = (x: number, y: number, b: DOMRect) =>
  x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;

function seen(el: Element, x: number, y: number) {
  if (x < 0 || y < 0 || x > viewport().w || y > viewport().h) return false;
  for (let up = el.parentElement; up; up = up.parentElement)
    if (
      getComputedStyle(up).overflow !== 'visible' &&
      !within(x, y, up.getBoundingClientRect())
    )
      return false;
  return true;
}

export const named =
  (root: ParentNode): Anchor =>
  (at) => {
    const all = root.querySelectorAll(
      `[data-tap="${at}"], [data-guide="${at}"]`
    );
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.closest('[hidden], .gone')) continue;
      const r = el.getBoundingClientRect(),
        y = r.top + r.height / 2;
      if (r.width === 0 && r.height === 0) continue;
      if (!seen(el, r.left + r.width / 2, y)) continue;
      return { el, side: y > viewport().h / 2 ? 'down' : 'up' };
    }
    return null;
  };

const SPOKEN = { gap: 4, edge: 10, clear: 70, tries: 4 } as const;

type Placed = { left: number; top: number; html: string };

function placeBubble(
  line: string,
  target: { left: number; top: number; right: number; bottom: number },
  side: Side,
  screen: { w: number; h: number; k: number },
  lean = 0.5
): Placed {
  const { k, w: sw, h: sh } = screen,
    gap = SPOKEN.gap * k,
    edge = SPOKEN.edge * k,
    clear = SPOKEN.clear * k;
  const cx = (target.left + target.right) / 2,
    cy = (target.top + target.bottom) / 2;
  const [ax, ay] =
    side === 'down'
      ? [cx, target.top - gap]
      : side === 'up'
        ? [cx, target.bottom + gap]
        : side === 'right'
          ? [target.left - gap, cy]
          : [target.right + gap, cy];
  const across = side === 'down' || side === 'up';
  let aim = lean,
    b = bubble(line, aim, side);
  for (let i = 0; across && i < SPOKEN.tries; i++) {
    const wide = b.w * k,
      tall = b.h * k,
      from = ax - b.tip[0] * k,
      top = side === 'down' ? ay - tall : ay;
    const inside = (x: number) => Math.min(Math.max(x, edge), sw - edge - wide);
    let to = inside(from);
    const middle = top < sh / 2 + clear && top + tall > sh / 2 - clear;
    if (middle && to < sw / 2 + clear && to + wide > sw / 2 - clear)
      to = inside(
        ax < sw / 2
          ? Math.min(to, sw / 2 - clear - wide)
          : Math.max(to, sw / 2 + clear)
      );
    if (Math.abs(to - from) < 1) break;
    aim = Math.min(1, Math.max(0, aim + (from - to) / wide));
    b = bubble(line, aim, side);
  }
  const left = ax - b.tip[0] * k,
    top = Math.min(
      Math.max(ay - b.tip[1] * k, edge),
      Math.max(edge, sh - edge - b.h * k)
    );
  return { left, top, html: svg(b.w, b.h, b.svg) };
}

export type Box = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly w: number;
  readonly h: number;
  readonly k: number;
};

export function measured(el: Element): Box {
  const r = el.getBoundingClientRect(),
    { w, h, k } = viewport();
  return {
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
    w,
    h,
    k,
  };
}

export const empty = (b: Box) => b.width === 0 && b.height === 0;

const spot = (b: Box) =>
  `${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.width)},${Math.round(b.height)},${b.w},${b.h}`;

export const sameSpot = (a: Box, b: Box) => spot(a) === spot(b);

const styled = (el: Element) =>
  el instanceof HTMLElement || el instanceof SVGElement ? el : null;

export function glow(el: Element, t: number) {
  const s = styled(el);
  if (!s) return;
  const shine = (1 - Math.cos((2 * Math.PI * t) / MOTION.beckon.ms)) / 2,
    r = MOTION.beckon.glow * shine,
    a = Math.round(255 * shine)
      .toString(16)
      .padStart(2, '0');
  s.style.filter =
    shine < 0.01
      ? ''
      : `drop-shadow(0 0 ${r.toFixed(2)}px ${INK.gold}${a}) drop-shadow(0 0 ${(r / 3).toFixed(2)}px ${INK.gold}${a})`;
}

export const bubbleIn = (host: Element): HTMLElement | null =>
  Array.from(host.children).find(
    (el): el is HTMLElement =>
      el instanceof HTMLElement &&
      el.dataset.said !== undefined &&
      !el.classList.contains('folding')
  ) ?? null;

export function placeOn(
  el: HTMLElement,
  says: string,
  by: Beside,
  box: Box,
  again: boolean
) {
  const p = placeBubble(
    says,
    {
      left: box.left,
      top: box.top,
      right: box.left + box.width,
      bottom: box.top + box.height,
    },
    by.side,
    box,
    by.aim
  );
  el.style.left = `${p.left.toFixed(1)}px`;
  el.style.top = `${p.top.toFixed(1)}px`;
  el.innerHTML = p.html;
  if (again) el.querySelector('.said')?.classList.add('settled');
}

export function openBubble(
  host: HTMLElement,
  key: string,
  tapped: () => void
): HTMLElement {
  trace('guide', `says ${key}`);
  const el = document.createElement('div');
  el.className = 'press';
  el.style.cssText = `position:absolute;transform-origin:0 0;scale:var(--k)`;
  el.setAttribute('data-tap', 'bubble');
  el.dataset.said = key;
  onTap(el, () => {
    if (!el.classList.contains('folding')) tapped();
  });
  host.appendChild(el);
  return el;
}

export function beckon(el: Element) {
  el.classList.add('beckon');
  endless(el, 'filter');
}

export function foldBubble(going: HTMLElement | null, key: string, by: Beside) {
  trace('guide', `folds ${key}`);
  by.el.classList.remove('beckon');
  endless(by.el, null);
  const s = styled(by.el);
  if (s) s.style.filter = '';
  if (!going) return;
  going.classList.add('folding');
  whenStill(going, () => going.remove(), { subtree: true });
}
