import { MOTION, SIZE, SPACE, TYPE } from '../base/tokens.ts';
import { figure, paperDisc, r2, slip } from '../draw/ink.ts';
import { now } from '../base/clock.ts';
import { own, told } from '../base/tap-gate.ts';
import { hold, type Clocked } from '../base/hold.ts';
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

export type Repeat = {
  readonly down: boolean;
  readonly count: number;
  readonly gap: number;
  readonly due: number;
  readonly fired: number;
  readonly times: number;
  readonly frames: boolean;
};

export type RepeatEvent = { type: 'Press'; at: number } | { type: 'Lift' };

export const unpressed: Repeat = {
  down: false,
  count: 0,
  gap: MOTION.hold.first,
  due: 0,
  fired: 0,
  times: 1,
  frames: false,
};

export function repeated(s: Repeat, e: RepeatEvent | Clocked): Repeat {
  const { delay, first, least, quicken, burst } = MOTION.hold;
  switch (e.type) {
    case 'Press':
      return {
        down: true,
        count: 0,
        gap: first,
        due: e.at + delay,
        fired: s.fired + 1,
        times: 1,
        frames: true,
      };
    case 'Lift':
      return s.down || s.frames ? { ...s, down: false, frames: false } : s;
    case 'Frame': {
      if (!s.frames || e.at < s.due) return s;
      const count = s.count + 1,
        gap = Math.max(least, s.gap * quicken);
      return {
        ...s,
        count,
        gap,
        due: e.at + gap,
        fired: s.fired + 1,
        times: burst.find((b) => count >= b.after)?.times ?? 1,
      };
    }
    case 'Woke':
      return s;
  }
}

export function holdable(
  el: SVGElement | null,
  act: (times: number) => void,
  name: string
): void {
  if (!el) return;
  own(el);
  el.classList.add('press', 'tap');
  el.setAttribute('data-tap', name);
  const repeat = hold<Repeat, RepeatEvent>(unpressed, repeated, (a, b) => {
    if (b.down !== a.down) el.classList.toggle('down', b.down);
    if (b.fired !== a.fired) act(b.times);
  });
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    trace('tap', `fired step ${nameOf(el)}`);
    told(name);
    repeat.send({ type: 'Press', at: now() });
  });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const)
    el.addEventListener(end, () => repeat.send({ type: 'Lift' }));
}
