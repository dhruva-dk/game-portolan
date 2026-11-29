import { MOTION, SIZE, TYPE } from '../base/tokens.ts';
import { FIGURES, GILT, INK, slip, svgNode } from '../draw/ink.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { keep } from '../base/touch.ts';
import { placed } from '../base/page.ts';

const FIELD = { h: SIZE.slip, inset: 8, size: TYPE.figure - 2 } as const;

export type Field = {
  el: HTMLDivElement;
  input: HTMLInputElement;
  value(): string;
  set(value: string, arrive?: boolean): void;
};

export function field(
  parent: HTMLElement,
  x: number,
  cy: number,
  w: number,
  o: { most: number; value: string; name: string; changed(value: string): void }
): Field {
  const h = FIELD.h,
    el = placed(parent, x, cy - h / 2, w, h);
  el.classList.add('field');
  el.append(
    svgNode(
      w,
      h,
      slip(0, 0, w, h, { flat: true }) +
        `<g class="lit">${slip(0, 0, w, h, { flat: true, fill: GILT, bold: true })}</g>`
    )
  );
  const input = document.createElement('input');
  Object.assign(input, {
    type: 'text',
    value: o.value,
    maxLength: o.most,
    spellcheck: false,
    autocomplete: 'off',
    enterKeyHint: 'done',
  });
  input.name = o.name;
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('data-tap', o.name);
  input.className = 'press';
  input.style.cssText =
    `position:absolute;left:${FIELD.inset}px;top:2px;width:${w - 2 * FIELD.inset}px;height:${h - 4}px;` +
    'box-sizing:border-box;border:none;outline:none;background:transparent;margin:0;padding:0;' +
    `font:italic 600 ${FIELD.size}px ${FIGURES};color:${INK.iron};caret-color:${INK.rubric};text-align:center;` +
    '-webkit-user-select:text;user-select:text;touch-action:manipulation';
  keep(input);
  el.append(input);

  const typed = hold<Typed, TypedEvent>(untyped(o.value), typedIn, (a, b) => {
    if (b.typing !== a.typing) {
      el.classList.toggle('typing', b.typing);
      if (!b.typing) window.scrollTo(0, 0);
    }
    const text = b.value.slice(0, b.shown);
    if (input.value !== text) input.value = text;
  });
  input.addEventListener('focus', () =>
    typed.send({ type: 'Focus', on: true })
  );
  input.addEventListener('blur', () =>
    typed.send({ type: 'Focus', on: false })
  );
  input.addEventListener('input', () => {
    typed.send({ type: 'Typed', value: input.value });
    o.changed(input.value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
  });

  return {
    el,
    input,
    value: () => input.value,
    set: (value, arrive = false) =>
      typed.send({ type: 'Set', value, arrive, at: now() }),
  };
}

export type Typed = {
  readonly value: string;
  readonly shown: number;
  readonly due: number;
  readonly typing: boolean;
  readonly frames: boolean;
};

export type TypedEvent =
  | { type: 'Set'; value: string; arrive: boolean; at: number }
  | { type: 'Typed'; value: string }
  | { type: 'Focus'; on: boolean };

export const untyped = (value: string): Typed => ({
  value,
  shown: value.length,
  due: 0,
  typing: false,
  frames: false,
});

export function typedIn(s: Typed, e: TypedEvent | Clocked): Typed {
  const { letter } = MOTION.roll;
  switch (e.type) {
    case 'Set':
      return e.arrive
        ? { ...s, value: e.value, shown: 0, due: e.at + letter, frames: true }
        : { ...s, value: e.value, shown: e.value.length, frames: false };
    case 'Typed':
      return { ...s, value: e.value, shown: e.value.length, frames: false };
    case 'Focus':
      return s.typing === e.on ? s : { ...s, typing: e.on };
    case 'Frame': {
      if (!s.frames) return s;
      let { shown, due } = s;
      while (e.at >= due && shown < s.value.length) {
        shown++;
        due += letter;
      }
      const frames = shown < s.value.length;
      return shown === s.shown && frames ? s : { ...s, shown, due, frames };
    }
    case 'Woke':
      return s;
  }
}
