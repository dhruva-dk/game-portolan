import { onward, pressable, ribbon, roundButton } from '../widgets/button.ts';
import { ONWARD, TYPE } from '../base/tokens.ts';
import { glyph, slip, svgNode } from '../draw/ink.ts';
import { spyglass } from '../draw/marks.ts';
import { rise } from '../widgets/sheet.ts';
import { piece, screen } from '../base/page.ts';
import { word } from '../draw/word.ts';

const LOOK = { w: 236, h: 84, ribbon: 170 } as const;
const SWITCH = { r: 22, arrow: 22, spread: 64, glass: 46, slip: 72 } as const;

export function createAfter(act: {
  watch(): void;
  result(): void;
  switch(by: number): void;
}) {
  const el = screen();
  const look = piece(el, 'bottom center', false, true),
    leave = piece(el, 'bottom right', false, true);
  const cx = LOOK.w / 2,
    cy = LOOK.h / 2;
  const arrow = (by: number) => {
    const x = cx + by * SWITCH.spread,
      art = glyph('arrow', x, cy, SWITCH.arrow);
    return `<g id="${by < 0 ? 'previous' : 'next'}-ship">${roundButton(
      x,
      cy,
      SWITCH.r,
      by < 0 ? `<g transform="rotate(180 ${x} ${cy})">${art}</g>` : art
    )}</g>`;
  };
  const looking = svgNode(
    LOOK.w,
    LOOK.h,
    `<g id="watch">${ribbon(cx, cy, LOOK.ribbon, word(cx, cy + 1, 'Watch', TYPE.ribbon, { weight: 700 }))}</g>` +
      `<g id="switch" class="gone" opacity="0">${slip(cx - SWITCH.slip / 2, cy - 19, SWITCH.slip, 38)}${spyglass(cx, cy, SWITCH.glass)}${arrow(-1)}${arrow(1)}</g>`
  );
  look.append(looking);
  const { w, h } = ONWARD,
    rw = LOOK.ribbon + 14,
    rx = w - rw / 2 - 4,
    ry = h - cy;
  const leaving = svgNode(
    w,
    h,
    `<g id="result">${onward(rx, ry, rw, word(rx - 6, ry + 1, 'Result', TYPE.ribbon, { weight: 700 }))}</g>`
  );
  leave.append(leaving);
  const watch = looking.querySelector<SVGGElement>('#watch');
  pressable(watch, () => act.watch(), 'watch');
  const switcher = looking.querySelector<SVGGElement>('#switch');
  for (const by of [-1, 1]) {
    const id = `${by < 0 ? 'previous' : 'next'}-ship`;
    pressable(
      looking.querySelector<SVGGElement>(`#${id}`),
      () => act.switch(by),
      id
    );
  }
  const result = leaving.querySelector<SVGGElement>('#result');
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
