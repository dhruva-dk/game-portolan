import { MOTION, SIZE, SPACE, TYPE } from '../base/tokens.ts';
import { figure, paperDisc, r2, slip } from '../draw/ink.ts';
import { now } from '../base/clock.ts';
import { own, told } from '../base/tap-gate.ts';
import { loop } from '../base/timers.ts';
import { nameOf, trace } from '../base/trace.ts';

const STEPPER = { r: SIZE.slip / 2, sign: TYPE.figure } as const;

export function stepperFace(
  id: string,
  x: number,
  cy: number,
  w: number,
  text: string
) {
  const { r, sign } = STEPPER,
    h = SIZE.slip,
    inner = w - 4 * r - 2 * SPACE.hair,
    sx = x + 2 * r + SPACE.hair;
  return (
    `<g id="${id}-minus">${paperDisc(x + r, cy, r)}${figure(x + r, cy - 1, '−', sign, { weight: 600 })}</g>` +
    slip(sx, cy - h / 2, inner, h) +
    `<g id="${id}-value">${stepperValue(sx + inner / 2, cy, text)}</g>` +
    `<g id="${id}-plus">${paperDisc(x + w - r, cy, r)}${figure(x + w - r, cy - 1, '+', sign, { weight: 600 })}</g>`
  );
}

export const stepperValue = (cx: number, cy: number, text: string) =>
  `<g class="ticked">${figure(r2(cx), cy, text, TYPE.figure - 2, { weight: 600 })}</g>`;

export function holdable(
  el: SVGElement | null,
  act: (times: number) => void,
  name: string
): void {
  if (!el) return;
  own(el);
  el.classList.add('press', 'tap');
  el.setAttribute('data-tap', name);
  let stop: () => void = () => undefined;
  const halt = () => {
    stop();
    el.classList.remove('down');
  };
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    halt();
    el.classList.add('down');
    trace('tap', `fired step ${nameOf(el)}`);
    told(name);
    act(1);
    let count = 0,
      gap: number = MOTION.hold.first,
      due = now() + MOTION.hold.delay;
    stop = loop((at) => {
      if (at < due) return true;
      count++;
      act(MOTION.hold.burst.find((b) => count >= b.after)?.times ?? 1);
      gap = Math.max(MOTION.hold.least, gap * MOTION.hold.quicken);
      due = at + gap;
      return true;
    });
  });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const)
    el.addEventListener(end, halt);
}
