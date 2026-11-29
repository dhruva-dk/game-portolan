import { bubble, type Side } from '../widgets/speech-bubble.ts';
import { MOTION } from '../base/tokens.ts';
import { INK, svg } from '../draw/ink.ts';
import { onTap } from '../base/touch.ts';
import { view } from '../base/page.ts';
import { trace } from '../base/trace.ts';

export type Beside = { el: Element; side: Side; aim?: number };

export type Anchor = (at: string) => Beside | null;

export const nowhere: Anchor = () => null;

const within = (x: number, y: number, b: DOMRect) =>
  x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;

function seen(el: Element, x: number, y: number) {
  if (x < 0 || y < 0 || x > view.w || y > view.h) return false;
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
      return { el, side: y > view.h / 2 ? 'down' : 'up' };
    }
    return null;
  };

const ending = (a: Animation) => {
  const end = a.effect?.getComputedTiming().endTime;
  return typeof end === 'number' && Number.isFinite(end);
};

export const still = (el: Element) =>
  !el.ownerDocument.getAnimations().some((a) => {
    const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
    return a.playState === 'running' && ending(a) && !!target?.contains(el);
  });

const SPOKEN = { gap: 4, edge: 10, clear: 70, tries: 4, late: 8 } as const;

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

type Saying = { key: string; says: string };

const styled = (el: Element) =>
  el instanceof HTMLElement || el instanceof SVGElement ? el : null;

function glow(el: Element, t: number) {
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

function unlit(el: Element) {
  el.classList.remove('beckon');
  const s = styled(el);
  if (s) s.style.filter = '';
}

export function createSaid(host: HTMLElement, tapped: (key: string) => void) {
  let up: Saying | null = null,
    said: HTMLDivElement | null = null,
    beside: Beside | null = null,
    where = '';

  const place = () => {
    if (!said || !up || !beside) return;
    const r = beside.el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    const key = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)},${beside.side},${view.w},${view.h}`;
    if (key === where) return;
    const first = where === '';
    where = key;
    const p = placeBubble(up.says, r, beside.side, view, beside.aim);
    said.style.left = `${p.left.toFixed(1)}px`;
    said.style.top = `${p.top.toFixed(1)}px`;
    said.innerHTML = p.html;
    if (!first) said.querySelector('.said')?.classList.add('settled');
  };

  const fold = () => {
    const going = said;
    if (up) trace('guide', `folds ${up.key}`);
    if (beside) unlit(beside.el);
    said = null;
    up = null;
    beside = null;
    where = '';
    if (!going) return;
    going.classList.add('folding');
    going.addEventListener('animationend', (e) => {
      if (e.animationName === 'guide-out') going.remove();
    });
    window.setTimeout(
      () => going.remove(),
      SPOKEN.late * (MOTION.guide.fold + MOTION.guide.away)
    );
  };

  const open = (next: Saying, by: Beside) => {
    trace('guide', `says ${next.key}`);
    up = next;
    beside = by;
    const el = document.createElement('div');
    el.className = 'press';
    el.style.cssText = `position:absolute;transform-origin:0 0;scale:var(--k)`;
    el.setAttribute('data-tap', 'bubble');
    el.dataset.said = next.key;
    onTap(el, () => {
      if (said === el) tapped(next.key);
    });
    host.appendChild(el);
    said = el;
    place();
    by.el.classList.add('beckon');
    const lit = performance.now();
    const follow = (t: number) => {
      if (said !== el) return;
      place();
      glow(by.el, t - lit);
      requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);
  };

  return {
    say(next: Saying | null, by: Beside | null) {
      const same = next?.key === up?.key && by?.el === beside?.el;
      if (same) return;
      if (said) fold();
      if (next !== null && by) open(next, by);
    },
    get showing() {
      return up?.key ?? null;
    },
  };
}
