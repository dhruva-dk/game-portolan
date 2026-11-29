import type { GunKind, Line } from '../../career/commands.ts';
import type {
  BuildView,
  KindView,
  ShipRowView,
  ShipView,
} from '../../career/views/ship.ts';
import { roundButton } from '../widgets/button.ts';
import { grouped } from '../base/number-text.ts';
import { portrait, standInPortrait } from '../draw/gull.ts';
import { FAINT, MOTION, SIZE, SPACE, TYPE } from '../base/tokens.ts';
import { GILT, INK, WASH, figure, glyph, r2, slip } from '../draw/ink.ts';
import { STAT, least } from '../draw/stat-names.ts';
import { measured, word, type Word } from '../draw/word.ts';

export const SIDE = { w: 216, h: 360 } as const;
export const PAD = SPACE.pad;
export const INNER = SIDE.w - 2 * PAD;
const HEAD = { y: 27, glyph: 28, size: 34, bar: 56, barH: 9 } as const;
const KINDS = { y: 80, glyph: 24, level: 100, h: 44, portrait: 14 } as const;
const PLAIN = { top: 76, h: 116, line: 16, build: 40, buildH: 40 } as const;
export const GUNNED = {
  top: 110,
  h: 96,
  line: 14,
  fits: 42,
  fitH: 26,
  fitW: 31,
  fitX: 40,
  build: 60,
  buildH: 32,
} as const;
export const ROW = { sailor: 24, numeral: 80, barX: 88, barH: 8 } as const;
const PALE = 4;
const FOCUS = { h: 42, portrait: 24 } as const;
export const ARROW = { r: 20, size: 22 } as const;
export const STOPS = { r: 18, step: 46, glyph: 22, portrait: 18 } as const;
export const PAINT = { w: 64, h: 82, r: SIZE.disc } as const;
export const BURST = { size: 200, rays: 13, chips: 10 } as const;

export const LINES: readonly Line[] = [
  'sails',
  'rigging',
  'rudder',
  'hull',
  'keel',
  'mounts',
  'gun',
];

export const kindGlyph = (kind: GunKind) => `weapon.${kind}` as const;
const PER: Word = '/ race';

function tile(seed: number | null, cx: number, cy: number, size: number) {
  const s = size + 4;
  return (
    slip(cx - s / 2, cy - s / 2, s, s, { rule: false, flat: true }) +
    `<g transform="translate(${r2(cx - size / 2)} ${r2(cy - size / 2)})">${seed === null ? standInPortrait(size) : portrait(seed, size)}</g>`
  );
}

const outline = (cx: number, cy: number, size: number) =>
  `<rect x="${r2(cx - size / 2 - 2)}" y="${r2(cy - size / 2 - 2)}" width="${size + 4}" height="${size + 4}" fill="none" stroke="${INK.iron}" stroke-width="1" stroke-dasharray="3 2.4" opacity=".75"/>`;

type Bar = {
  value: number;
  most: number;
  tick?: number;
  ghost?: number;
  loss?: number;
};

export function levelBar(
  id: string,
  x: number,
  cy: number,
  w: number,
  h: number,
  { value, most, tick, ghost, loss }: Bar
) {
  const top = cy - h / 2,
    inset = 1.5,
    inner = w - 2 * inset,
    span = (from: number, to: number) =>
      `x="${r2(x + inset + (inner * from) / most)}" y="${r2(top + inset)}" width="${r2((inner * (to - from)) / most)}" height="${r2(h - 2 * inset)}"`,
    fill = (to: number) => span(0, to);
  let s = `<rect x="${r2(x)}" y="${r2(top)}" width="${r2(w)}" height="${r2(h)}" fill="${GILT}" fill-opacity=".45" stroke="${INK.iron}" stroke-width=".9"/>`;
  if (ghost !== undefined)
    s +=
      `<g id="${id}-ghost"><rect ${fill(ghost)} fill="${WASH.ochre}" opacity=".35"/>` +
      `<rect ${fill(ghost)} fill="url(#h-open)" opacity=".55"/>` +
      ((inner * (ghost - value)) / most >= PALE
        ? `<rect ${span(value, ghost)} fill="none" data-guide="ghost"/>`
        : '') +
      '</g>';
  s += `<rect id="${id}" class="bar level" x="${r2(x + inset)}" y="${r2(top + inset)}" width="${r2(inner)}" height="${r2(h - 2 * inset)}" fill="${WASH.ochre}" opacity=".9" style="transform:scaleX(${r2(value / most)})"/>`;
  if (loss !== undefined && loss < value)
    s +=
      `<g id="${id}-loss" data-guide="downgrade"><rect ${span(loss, value)} fill="${WASH.vermilion}" opacity=".4"/>` +
      `<rect ${span(loss, value)} fill="url(#h-loss)"/></g>`;
  for (let i = 1; i < 4; i++)
    s += `<path d="M${r2(x + (w * i) / 4)} ${r2(top)}v${r2(h * 0.35)}" stroke="${INK.iron}" stroke-width=".6" opacity=".5"/>`;
  if (tick !== undefined) {
    const tx = x + inset + (inner * tick) / most;
    s += `<path d="M${r2(tx)} ${r2(top - 3.5)}V${r2(top + h + 3.5)}" stroke="${INK.iron}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  return s;
}

export function buildFace(b: BuildView, y: number, h: number) {
  const x = PAD,
    w = INNER,
    cy = y + h / 2,
    coin = least('coin'),
    size = TYPE.figure - 3,
    said = word(x + PAD, cy, 'Build', TYPE.word + 1, {
      anchor: 'start',
      weight: 600,
    });
  if (b.why === 'same')
    return (
      slip(x, y, w, h) +
      `<g opacity="${FAINT + 0.1}">${said}</g>` +
      `<g class="done">${glyph('tick', x + w - PAD - 9, cy, least('tick') + 2)}</g>`
    );
  const cost = grouped(b.cost),
    to = grouped(b.to, 1),
    toW = measured(to, size, { italic: true, weight: 700 }),
    pointer = least('arrow') - 2,
    costW =
      coin + SPACE.hair + measured(cost, size, { italic: true, weight: 600 }),
    right = x + w - PAD,
    ax = right - toW - SPACE.hair - pointer / 2,
    cx = ax - pointer / 2 - SPACE.hair - costW;
  const body =
    said +
    glyph('coin', cx + coin / 2, cy, coin) +
    figure(cx + costW, cy, cost, size, { anchor: 'end', weight: 600 }) +
    glyph('arrow', ax, cy, pointer, { opacity: 0.85 }) +
    figure(right, cy, to, size, {
      anchor: 'end',
      weight: 700,
      fill: b.down ? INK.rubric : INK.iron,
    });
  return (
    `<g${b.fit ? ' data-guide="refit"' : ''}>${slip(x, y, w, h, b.faint ? {} : { fill: GILT })}</g>` +
    (b.faint ? `<g opacity="${FAINT + 0.1}">${body}</g>` : body) +
    (b.why === 'funds'
      ? glyph('cross', cx + coin / 2, cy, coin + 3, { ink: 'rubric' })
      : '')
  );
}

export function burstArt() {
  const c = BURST.size / 2;
  let rays = '',
    chips = '';
  for (let i = 0; i < BURST.rays; i++) {
    const a = (i / BURST.rays) * Math.PI * 2 + 0.2,
      from = 22 + (i % 3) * 5,
      to = 58 + (i % 4) * 11;
    rays += `<path d="M${r2(c + from * Math.cos(a))} ${r2(c + from * Math.sin(a))}L${r2(c + to * Math.cos(a))} ${r2(c + to * Math.sin(a))}" stroke="${INK.iron}" stroke-width="${i % 2 ? 1.3 : 2.3}" stroke-linecap="round"/>`;
  }
  for (let i = 0; i < BURST.chips; i++) {
    const a = (i / BURST.chips) * Math.PI * 2 + 0.55,
      d = 46 + (i % 3) * 18,
      x = c + d * Math.cos(a),
      y = c + d * Math.sin(a);
    chips += `<rect x="${r2(x - 3.5)}" y="${r2(y - 1.8)}" width="7" height="3.6" rx="1" fill="${i % 3 ? WASH.ochre : WASH.gold}" stroke="${INK.iron}" stroke-width=".6" transform="rotate(${(i * 47) % 180} ${r2(x)} ${r2(y)})"/>`;
  }
  const origin = `transform-origin:${c}px ${c}px`;
  return (
    `<g class="burst" style="${origin}"><circle cx="${c}" cy="${c}" r="34" fill="none" stroke="${INK.iron}" stroke-width="1.6" stroke-dasharray="5 4"/>${rays}</g>` +
    `<g class="burst" style="${origin};animation-delay:${MOTION.built.chips}ms">${chips}</g>`
  );
}

export const stopX = (i: number) => STOPS.r + 6 + i * STOPS.step;
export const STOP_Y = STOPS.portrait + STOPS.r - 2;

export const layout = (v: ShipView) => (v.kinds ? GUNNED : PLAIN);

export function designerAt(v: ShipView) {
  const at = v.stops.findIndex((st) => st.focused);
  return `transform:translateX(${r2(Math.max(0, at) * STOPS.step)}px);opacity:${at < 0 ? 0 : 1};transition-property:transform,opacity`;
}

export function stopRow(v: ShipView) {
  let s = '';
  for (const [i, stop] of v.stops.entries()) {
    const cx = stopX(i);
    s += `<g id="stop-${i}"><g class="face">${roundButton(cx, STOP_Y, STOPS.r, glyph(STAT[stop.line].glyph, cx, STOP_Y, STOPS.glyph))}</g></g>`;
  }
  s += `<g id="stop-ring" class="picked" style="transform:translateX(${r2(v.stop * STOPS.step)}px)"><circle cx="${r2(stopX(0))}" cy="${STOP_Y}" r="${STOPS.r + 2.5}" fill="none" stroke="${INK.gold}" stroke-width="3.2"/><circle cx="${r2(stopX(0))}" cy="${STOP_Y}" r="${STOPS.r + 4.8}" fill="none" stroke="${INK.iron}" stroke-width=".9"/></g>`;
  if (v.designer !== null)
    s += `<g id="stop-designer" class="picked" style="${designerAt(v)}">${tile(v.designer, stopX(0) + STOPS.r * 0.72, STOP_Y - STOPS.r - 1, STOPS.portrait)}</g>`;
  return s;
}

export function head(v: ShipView) {
  const mark = STAT[v.line];
  return (
    `<g data-guide="head-${v.line}">` +
    glyph(mark.glyph, PAD + HEAD.glyph / 2, HEAD.y, HEAD.glyph) +
    word(PAD + HEAD.glyph + SPACE.gap, HEAD.y, mark.word, TYPE.name + 1, {
      anchor: 'start',
      weight: 600,
    }) +
    '</g>' +
    `<g id="design-figure" data-guide="design">${figure(SIDE.w - PAD, HEAD.y + 1, grouped(v.design, 1), HEAD.size, { anchor: 'end', weight: 700 })}</g>` +
    levelBar('design-bar', PAD, HEAD.bar, INNER, HEAD.barH, {
      value: v.design,
      most: v.scale.most,
    })
  );
}

const kindX = (i: number, n: number) => PAD + (INNER / n) * (i + 0.5);

export function pickAt(v: ShipView, kind = v.pick) {
  const n = v.kinds?.length ?? 1,
    at = Math.max(0, v.kinds?.findIndex((k) => k.kind === kind) ?? 0);
  return `transform:translateX(${r2(kindX(at, n) - kindX(0, n))}px)`;
}

function kindCell(
  v: ShipView,
  k: KindView,
  i: number,
  n: number,
  still: boolean
) {
  const cw = INNER / n,
    cx = kindX(i, n),
    picked = k.kind === v.pick;
  return (
    `<g id="kind-${i}"${still ? ' data-guide="still"' : ''}><rect x="${r2(cx - cw / 2)}" y="${KINDS.y - KINDS.h / 2 + 8}" width="${r2(cw)}" height="${KINDS.h}" fill="transparent"/><g class="face">` +
    `<g data-guide="gun-${k.kind}">${glyph(kindGlyph(k.kind), cx, KINDS.y, KINDS.glyph)}</g>` +
    figure(cx, KINDS.level, grouped(k.design, 1), TYPE.small + 1, {
      weight: picked ? 700 : 600,
      fill: picked ? INK.iron : INK.sepia,
    }) +
    '</g></g>'
  );
}

export function kindsRow(v: ShipView) {
  const kinds = v.kinds;
  if (!kinds) return '';
  const px = kindX(0, kinds.length) + 14,
    py = KINDS.y - 8,
    still = kinds.findIndex((k) => k.kind !== v.pick);
  return (
    `<path d="M${PAD} ${HEAD.bar + 12}H${SIDE.w - PAD}" stroke="${INK.iron}" stroke-width=".5" opacity=".45"/>` +
    '<g data-guide="kinds">' +
    kinds.map((k, i) => kindCell(v, k, i, kinds.length, i === still)).join('') +
    '</g>' +
    `<g id="kind-designer" data-guide="pick" class="picked" style="${pickAt(v)}">` +
    (v.designer === null
      ? outline(px, py, KINDS.portrait)
      : tile(v.designer, px, py, KINDS.portrait)) +
    '</g>'
  );
}

export function sailor(row: ShipRowView, cx: number, cy: number) {
  if (row.sailor.who === 'you')
    return (
      slip(cx - 14, cy - 14, 28, 28, { rule: false, flat: true }) +
      glyph('role.owner', cx, cy, ROW.sailor - 2)
    );
  return tile(
    row.sailor.who === 'driver' ? row.sailor.portrait : null,
    cx,
    cy,
    ROW.sailor
  );
}

export function focusArt(v: ShipView) {
  const y = SIDE.h - PAD - FOCUS.h,
    cy = y + FOCUS.h / 2,
    said = measured('Focus', TYPE.word + 1, { weight: 600 }),
    px = PAD + PAD + said + SPACE.gap + FOCUS.portrait / 2,
    right = SIDE.w - 2 * PAD,
    per = measured(PER, TYPE.small + 1, { italic: true, weight: 600 }),
    on = v.focus.on;
  const body =
    word(PAD + PAD, cy, 'Focus', TYPE.word + 1, {
      anchor: 'start',
      weight: 600,
    }) +
    (v.designer === null
      ? outline(px, cy, FOCUS.portrait)
      : tile(v.designer, px, cy, FOCUS.portrait)) +
    `<g id="focus-gain" data-guide="gain">${figure(
      right - per - SPACE.hair,
      cy,
      `+${grouped(v.focus.gain, 1)}`,
      TYPE.figure - 3,
      { anchor: 'end', weight: 700, fill: INK.green }
    )}</g>` +
    word(right, cy + 1, PER, TYPE.small + 1, {
      anchor: 'end',
      italic: true,
      weight: 600,
      fill: INK.sepia,
    });
  return (
    `<g id="focus"><g class="face">` +
    slip(PAD, y, INNER, FOCUS.h, on ? { fill: GILT, bold: true } : {}) +
    (on
      ? `<rect x="${PAD + 4}" y="${y + 4}" width="${INNER - 8}" height="${FOCUS.h - 8}" fill="${INK.iron}" opacity=".1"/>`
      : '') +
    (v.focus.faint ? `<g opacity="${FAINT + 0.1}">${body}</g>` : body) +
    '</g></g>'
  );
}
