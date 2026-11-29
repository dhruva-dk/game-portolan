import { LARGE } from '../widgets/card.ts';
import { MOTION } from '../base/tokens.ts';
import { r2 } from '../draw/ink.ts';
import { interrupt, whenStill } from '../base/still.ts';
import { nameOf, trace } from '../base/trace.ts';
import { reflow } from '../base/page.ts';

type Enlarging = { large: HTMLElement; under: () => readonly HTMLElement[] };

const squeezed = (cardW: number) => `scale(${r2(cardW / LARGE.w + 0.12)}, .94)`;

export function growFrom(
  on: Enlarging,
  origin: { x: number; y: number },
  cardW: number
) {
  const { large } = on,
    { ms, ease } = MOTION.card;
  trace('show', `grow ${nameOf(large, true)}`, {
    under: on.under().map((el) => nameOf(el, true)),
  });
  interrupt(large);
  large.style.transformOrigin = `${r2(origin.x)}px ${r2(origin.y)}px`;
  large.style.transition = 'none';
  large.style.transform = squeezed(cardW);
  large.style.opacity = '0';
  large.hidden = false;
  reflow(large);
  large.style.transition = `transform ${ms}ms ${ease}, opacity ${ms * 0.6}ms ease`;
  large.style.transform = '';
  large.style.opacity = '1';
  for (const c of on.under()) {
    c.style.transition = `opacity ${ms}ms ease`;
    c.style.opacity = '0';
    c.style.pointerEvents = 'none';
  }
}

export function shrinkBack(on: Enlarging, cardW: number, instant: boolean) {
  const { large } = on,
    { ms, ease } = MOTION.card;
  trace('show', `shrink ${nameOf(large, true)}${instant ? ' instant' : ''}`);
  for (const c of on.under()) {
    c.style.transition = instant ? 'none' : `opacity ${ms}ms ease`;
    c.style.opacity = '1';
    c.style.pointerEvents = '';
  }
  if (instant) {
    interrupt(large);
    large.hidden = true;
    return;
  }
  large.style.transition = `transform ${ms * 0.8}ms ${ease}, opacity ${ms * 0.6}ms ease`;
  large.style.transform = squeezed(cardW);
  large.style.opacity = '0';
  whenStill(large, () => {
    large.hidden = true;
    trace('show', `shrunk ${nameOf(large, true)}`);
  });
}
