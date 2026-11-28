import { pressable, ribbon, roundButton } from '../base/button.ts';
import { TYPE } from '../base/house.ts';
import { glyph, slip, svgNode } from '../base/ink.ts';
import { spyglass } from '../base/marks.ts';
import { rise } from '../base/sheet.ts';
import { piece, screen } from '../base/ui.ts';
import { word } from '../base/word.ts';

export const AFTER = { w: 380, h: 84, ribbon: 170, cy: 42 } as const;
const SWITCH = { r: 22, arrow: 22, spread: 58, glass: 46, slip: 64 } as const;

export function createAfter(act: {
  watch(): void;
  result(): void;
  switch(by: number): void;
}) {
  const el = screen();
  const body = piece(el, 'bottom center', false, true);
  body.style.width = `${AFTER.w}px`;
  body.style.height = `${AFTER.h}px`;
  const { w, ribbon: rw, cy } = AFTER,
    left = rw / 2 + 4,
    right = w - rw / 2 - 4;
  const arrow = (by: number) => {
    const x = left + by * SWITCH.spread,
      art = glyph('arrow', x, cy, SWITCH.arrow);
    return `<g id="${by < 0 ? 'previous' : 'next'}-ship">${roundButton(
      x,
      cy,
      SWITCH.r,
      by < 0 ? `<g transform="rotate(180 ${x} ${cy})">${art}</g>` : art
    )}</g>`;
  };
  const art = svgNode(
    w,
    AFTER.h,
    `<g id="watch">${ribbon(left, cy, rw, word(left, cy + 1, 'Watch', TYPE.ribbon, { weight: 700 }))}</g>` +
      `<g id="switch" class="gone" opacity="0">${slip(left - SWITCH.slip / 2, cy - 19, SWITCH.slip, 38)}${spyglass(left, cy, SWITCH.glass)}${arrow(-1)}${arrow(1)}</g>` +
      `<g id="result">${ribbon(right, cy, rw, word(right, cy + 1, 'Result', TYPE.ribbon, { weight: 700 }), true)}</g>`
  );
  body.append(art);
  const watch = art.querySelector<SVGGElement>('#watch');
  pressable(watch, () => act.watch(), 'watch');
  const switcher = art.querySelector<SVGGElement>('#switch');
  for (const by of [-1, 1]) {
    const id = `${by < 0 ? 'previous' : 'next'}-ship`;
    pressable(
      art.querySelector<SVGGElement>(`#${id}`),
      () => act.switch(by),
      id
    );
  }
  const result = art.querySelector<SVGGElement>('#result');
  pressable(result, () => act.result(), 'settle');
  let shown = false;
  return {
    el,
    result,
    show(on: boolean, watching = false) {
      if (watch) watch.style.opacity = watching ? '0' : '1';
      watch?.classList.toggle('gone', watching);
      switcher?.classList.toggle('gone', !watching);
      switcher?.setAttribute('opacity', watching ? '1' : '0');
      if (on === shown) return;
      shown = on;
      rise(el, on);
    },
  };
}
