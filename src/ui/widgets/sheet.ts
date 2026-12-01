import { sizedPx } from '../base/style.ts';
import { closeButton } from './button.ts';
import { MOTION, SIZE } from '../base/tokens.ts';
import { INK, r2, roughRect, shadowed } from '../draw/ink.ts';
import { interrupt, whenStill } from '../base/still.ts';
import { nameOf, trace } from '../base/trace.ts';
import { reflow } from '../base/page.ts';

export const RISE = 28;

export function sheet(
  x: number,
  y: number,
  w: number,
  h: number,
  o: { close?: string; seed?: number } = {}
) {
  const rule = SIZE.rule + 2;
  return (
    `${shadowed('path', `d="${roughRect(x, y, w, h, o.seed ?? 17)}"`, `fill="url(#pg)" stroke="${INK.iron}" stroke-width="1.3"`)}` +
    `<rect x="${r2(x + rule)}" y="${r2(y + rule)}" width="${r2(w - 2 * rule)}" height="${r2(h - 2 * rule)}" fill="none" stroke="${INK.iron}" stroke-width=".6" opacity=".55"/>` +
    (o.close ? `<g id="${o.close}">${closeButton(x + w - 6, y + 6)}</g>` : '')
  );
}

export function rise(
  el: HTMLElement,
  on: boolean,
  instant = false,
  settled?: () => void
) {
  const name = nameOf(el, true);
  trace(
    'show',
    `rise ${on ? 'on' : 'off'} ${name}${instant ? ' instant' : ''}`,
    { hidden: el.hidden, gone: el.classList.contains('gone') }
  );
  interrupt(el);
  el.inert = !on;
  const { ms, ease, leave, leaveEase } = MOTION.sheet;
  const lift = `translateY(${sizedPx(RISE)})`;
  if (instant) {
    el.style.transition = 'none';
    el.style.transform = '';
    el.style.opacity = on ? '1' : '0';
    el.hidden = !on;
    settled?.();
    return;
  }
  if (on) {
    if (el.hidden) {
      el.style.transition = 'none';
      el.style.transform = lift;
      el.style.opacity = '0';
      el.hidden = false;
      reflow(el);
    }
    el.style.transition = `transform ${ms}ms ${ease}, opacity ${ms * 0.7}ms ease`;
    el.style.transform = '';
    el.style.opacity = '1';
    el.classList.remove('gone');
    whenStill(el, () => settled?.());
  } else if (!el.hidden) {
    el.classList.add('gone');
    el.style.transition = `transform ${leave}ms ${leaveEase}, opacity ${leave}ms ease`;
    el.style.transform = lift;
    el.style.opacity = '0';
    whenStill(el, () => {
      el.hidden = true;
      el.classList.remove('gone');
      trace('show', `risen off ${name}`);
      settled?.();
    });
  } else settled?.();
}
