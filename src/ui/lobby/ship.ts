import { sizedPx } from '../base/style.ts';
import { whenStill } from '../base/still.ts';
import { now } from '../base/clock.ts';
import { hold, type Clocked } from '../base/hold.ts';
import type { Command, GunKind, Line } from '../../career/commands.ts';
import type {
  BuildView,
  KindView,
  ShipRowView,
  ShipView,
} from '../../career/views/ship.ts';
import { pressable, roundButton } from '../widgets/button.ts';
import { grouped } from '../base/number-text.ts';
import { MOTION, SPACE, TYPE } from '../base/tokens.ts';
import {
  GILT,
  INK,
  WASH,
  figure,
  glyph,
  r2,
  slip,
  svgNode,
} from '../draw/ink.ts';
import { dyePot } from '../draw/marks.ts';
import { sheet } from '../widgets/sheet.ts';
import { piece, screen, reflow } from '../base/page.ts';
import { word } from '../draw/word.ts';
import type { LobbyCalls } from './calls.ts';
import { nameOf, trace } from '../base/trace.ts';
import {
  ARROW,
  BURST,
  GUNNED,
  INNER,
  LINES,
  PAD,
  PAINT,
  ROW,
  SIDE,
  STOPS,
  STOP_Y,
  buildFace,
  burstArt,
  designerAt,
  focusArt,
  head,
  kindGlyph,
  kindsRow,
  layout,
  levelBar,
  pickAt,
  sailor,
  stopRow,
  stopX,
} from './ship-art.ts';

type Built = { readonly slot: 0 | 1; readonly build: BuildView };

type Act = Built | 'focus' | 'pick' | null;

type Chosen = readonly [GunKind | null, GunKind | null];

type ShipPricing = (line: Line) => ShipView;

export interface ShipCount {
  readonly id: string;
  readonly from: number;
  readonly to: number;
  readonly gain: boolean;
  readonly start: number;
  readonly t: number;
}

export type ShipLanding =
  | { readonly kind: 'build'; readonly before: ShipView; readonly did: Built }
  | { readonly kind: 'focus'; readonly before: ShipView }
  | { readonly kind: 'pick'; readonly before: ShipView };

export interface Shipping {
  readonly priced: boolean;
  readonly view: ShipView | null;
  readonly line: Line;
  readonly drawn: boolean;
  readonly chosen: Chosen;
  readonly acted: Act;
  readonly framed: number;
  readonly builds: number;
  readonly turn: 'next' | 'prev' | null;
  readonly moves: number;
  readonly landed: ShipLanding | null;
  readonly fitting: { readonly slot: 0 | 1; readonly index: number } | null;
  readonly asked: { readonly command: Command; readonly id: string } | null;
  readonly refused: { readonly id: string } | null;
  readonly count: ShipCount | null;
  readonly frames: boolean;
}

export type ShipEvent =
  | { readonly type: 'Open'; readonly stop: number }
  | {
      readonly type: 'Show';
      readonly line: Line;
      readonly view: ShipView;
      readonly at: number;
    }
  | { readonly type: 'Build'; readonly slot: 0 | 1 }
  | { readonly type: 'Fit'; readonly slot: 0 | 1; readonly kind: GunKind }
  | { readonly type: 'Pick'; readonly kind: GunKind; readonly i: number }
  | { readonly type: 'Focus' }
  | { readonly type: 'Refused'; readonly id: string }
  | { readonly type: 'Reset' };

const NONE: Chosen = [null, null];

export const unshipped: Shipping = {
  priced: false,
  view: null,
  line: 'sails',
  drawn: false,
  chosen: NONE,
  acted: null,
  framed: 0,
  builds: 0,
  turn: null,
  moves: 0,
  landed: null,
  fitting: null,
  asked: null,
  refused: null,
  count: null,
  frames: false,
};

export function effective(chosen: Chosen, row: ShipRowView): BuildView {
  const kind = chosen[row.slot];
  return row.fits?.find((f) => f.kind === kind)?.build ?? row.build;
}

const counting = (
  id: string,
  from: number,
  to: number,
  at: number,
  gain = false
): ShipCount => ({ id, from, to, gain, start: at, t: 0 });

function recounted(
  s: Shipping,
  count: ShipCount,
  drops: (id: string) => boolean
): Shipping {
  if (count.from !== count.to) return { ...s, count, frames: true };
  return s.count && drops(s.count.id)
    ? { ...s, count: null, frames: false }
    : s;
}

const redrawn = (s: Shipping, turn: Shipping['turn']): Shipping => ({
  ...s,
  builds: s.builds + 1,
  turn,
  count: null,
  frames: false,
});

function shipShown(
  s: Shipping,
  e: { line: Line; view: ShipView; at: number }
): Shipping {
  const before = s.view,
    v = e.view;
  if (s.drawn && before && e.line !== s.line) {
    const from = LINES.indexOf(s.line),
      ahead = (LINES.indexOf(e.line) - from + LINES.length) % LINES.length;
    return redrawn(
      {
        ...s,
        priced: true,
        line: e.line,
        chosen: NONE,
        view: v,
        moves: s.moves + 1,
      },
      ahead <= LINES.length / 2 ? 'next' : 'prev'
    );
  }
  const did = s.acted,
    shown: Shipping = { ...s, priced: true, view: v, acted: null };
  if (!s.drawn || !before)
    return redrawn({ ...shown, drawn: true, framed: shown.framed + 1 }, null);
  if (JSON.stringify(before) === JSON.stringify(v))
    return s.acted === null && s.priced ? s : shown;
  if (did === 'pick')
    return recounted(
      redrawn({ ...shown, landed: { kind: 'pick', before } }, null),
      counting('design-figure', before.design, v.design, e.at),
      () => false
    );
  if (did === 'focus')
    return recounted(
      { ...shown, landed: { kind: 'focus', before } },
      counting('focus-gain', before.focus.gain, v.focus.gain, e.at, true),
      (id) => id === 'focus-gain'
    );
  if (did) {
    const chosen: Chosen =
      did.slot === 0 ? [null, s.chosen[1]] : [s.chosen[0], null];
    return recounted(
      { ...shown, chosen, landed: { kind: 'build', before, did } },
      counting(
        `fitted-${did.slot}`,
        before.rows[did.slot].fitted,
        v.rows[did.slot].fitted,
        e.at
      ),
      (id) => id.startsWith('fitted-')
    );
  }
  return redrawn({ ...shown, moves: shown.moves + 1 }, null);
}

function built(s: Shipping, slot: 0 | 1): Shipping {
  const row = s.view?.rows[slot];
  if (!row) return s;
  const b = effective(s.chosen, row),
    id = `build-${slot}`;
  if (b.faint) return { ...s, refused: { id } };
  const command: Command = b.fit
    ? { type: 'FitGun', team: 0, slot, kind: b.fit }
    : { type: 'Build', team: 0, slot, line: s.line };
  return { ...s, acted: { slot, build: b }, asked: { command, id } };
}

function fitted(s: Shipping, slot: 0 | 1, kind: GunKind): Shipping {
  const fits = s.view?.rows[slot]?.fits;
  if (!fits) return s;
  const was = fits.find((f) => f.fitted)?.kind ?? null,
    pick = kind === was ? null : kind;
  return {
    ...s,
    chosen: slot === 0 ? [pick, s.chosen[1]] : [s.chosen[0], pick],
    fitting: { slot, index: fits.findIndex((f) => f.kind === kind) },
  };
}

function focused(s: Shipping): Shipping {
  const v = s.view;
  if (!v) return s;
  if (v.focus.faint) return { ...s, refused: { id: 'focus' } };
  const focus = v.focus.on ? null : { line: s.line };
  return {
    ...s,
    acted: 'focus',
    asked: { command: { type: 'SetFocus', team: 0, focus }, id: 'focus' },
  };
}

function counted(s: Shipping, at: number): Shipping {
  const c = s.count;
  if (!c) return s;
  const ms = MOTION.number.ms,
    t = ms > 0 ? Math.min(1, (at - c.start) / ms) : 1;
  return { ...s, count: { ...c, t }, frames: t < 1 };
}

export function shipped(s: Shipping, e: ShipEvent | Clocked): Shipping {
  switch (e.type) {
    case 'Open':
      return {
        ...s,
        line: LINES[e.stop] ?? 'sails',
        chosen: NONE,
        view: null,
        drawn: false,
        acted: null,
      };
    case 'Show':
      return shipShown(s, e);
    case 'Build':
      return built(s, e.slot);
    case 'Fit':
      return fitted(s, e.slot, e.kind);
    case 'Pick':
      return {
        ...s,
        acted: 'pick',
        asked: {
          command: { type: 'PickGun', team: 0, kind: e.kind },
          id: `kind-${e.i}`,
        },
      };
    case 'Focus':
      return focused(s);
    case 'Refused':
      return { ...s, acted: null, refused: { id: e.id } };
    case 'Reset':
      return {
        ...s,
        drawn: false,
        view: null,
        acted: null,
        chosen: NONE,
        count: null,
        frames: false,
      };
    case 'Frame':
      return counted(s, e.at);
    default:
      return s;
  }
}

export const shipLine = (s: Shipping, stop: number): Line =>
  s.drawn && s.view ? (LINES[stop] ?? s.line) : s.line;

export interface Ship {
  readonly el: HTMLElement;
  open(stop?: number): void;
  show(stop: number, pricing: ShipPricing): ShipView;
  reset(): void;
}

export function createShip(calls: LobbyCalls): Ship {
  const el = screen();
  el.hidden = true;
  const side = piece(el, 'bottom right', false, true);
  side.style.width = `${SIDE.w}px`;
  side.style.height = `${SIDE.h}px`;
  const scene = sizedPx(-(SIDE.w + SPACE.margin) / 2);
  const prev = piece(el, 'left middle', false, true);
  const next = piece(el, 'right middle', false, true);
  next.style.marginRight = sizedPx(SIDE.w + SPACE.gap);
  const stops = piece(el, 'bottom center', false, true);
  stops.style.marginLeft = scene;
  stops.dataset.guide = 'stops';
  const paint = piece(el, 'top left', false, true);
  const burst = document.createElement('div');
  burst.className = 'mark';
  burst.style.left = `calc(50% + ${scene})`;
  burst.style.top = '46%';
  el.append(burst);

  const sheetSvg = () => side.querySelector<SVGSVGElement>('svg');
  const stopSvg = () => stops.querySelector<SVGSVGElement>('svg');
  const part = (id: string) =>
    sheetSvg()?.querySelector<SVGElement>(`#${id}`) ?? null;

  function replay(target: Element | null | undefined, name: string) {
    if (!target) return;
    target.classList.remove(name);
    reflow(target);
    target.classList.add(name);
  }

  const refuse = (target: Element | null) => {
    trace('screen', `refused on screen: ${nameOf(target)}`);
    replay(target?.querySelector('.face') ?? target, 'refuse');
  };

  function aimed(v: ShipView, chosen: Chosen, row: ShipRowView): number {
    const kind = chosen[row.slot] ?? row.fits?.find((f) => f.fitted)?.kind;
    return v.kinds?.find((k) => k.kind === kind)?.design ?? v.design;
  }

  const go = (index: number) => {
    if (held.state.priced) calls.stop(index);
  };

  const step = (by: number) => go(LINES.indexOf(held.state.line) + by);

  function drawStops(v: ShipView) {
    const w = stopX(LINES.length - 1) + STOPS.r + 8,
      h = STOP_Y + STOPS.r + 6;
    const art = svgNode(w, h, stopRow(v));
    stops.replaceChildren(art);
    stops.style.width = `${w}px`;
    v.stops.forEach((_, i) =>
      pressable(
        art.querySelector<SVGElement>(`#stop-${i}`),
        () => go(i),
        `stop-${i}`
      )
    );
  }

  function moveStops(v: ShipView) {
    const ring = stopSvg()?.querySelector<SVGElement>('#stop-ring'),
      designer = stopSvg()?.querySelector<SVGElement>('#stop-designer');
    if (ring) ring.style.transform = `translateX(${r2(v.stop * STOPS.step)}px)`;
    if (designer) designer.setAttribute('style', designerAt(v));
    else if (v.designer !== null) drawStops(v);
  }

  function arrow(id: string, back: boolean) {
    const d = 2 * ARROW.r + 6,
      c = d / 2,
      art = glyph('arrow', c, c, ARROW.size);
    const node = svgNode(
      d,
      d,
      `<g id="${id}"><g class="face">${roundButton(c, c, ARROW.r, back ? `<g transform="rotate(180 ${c} ${c})">${art}</g>` : art)}</g></g>`
    );
    pressable(node.querySelector(`#${id}`), () => step(back ? -1 : 1), id);
    return node;
  }

  function paintButton() {
    const cx = PAINT.w / 2,
      cy = PAINT.r + 2;
    const art = svgNode(
      PAINT.w,
      PAINT.h,
      `<g id="paint">${roundButton(cx, cy, PAINT.r, dyePot(cx, cy + 3, 30, WASH.vermilion))}` +
        word(cx, cy + PAINT.r + 13, 'Paint', TYPE.word, {
          weight: 600,
          halo: 'rgba(247,238,219,.92)',
        }) +
        '</g>'
    );
    paint.replaceChildren(art);
    pressable(art.querySelector('#paint'), () => calls.open('paint'), 'paint');
  }

  function fitsArt(row: ShipRowView, chosen: Chosen, top: number) {
    const fits = row.fits;
    if (!fits) return '';
    const L = GUNNED,
      fy = top + L.fits,
      pick = chosen[row.slot] ?? fits.find((f) => f.fitted)?.kind,
      index = Math.max(
        0,
        fits.findIndex((f) => f.kind === pick)
      );
    const mark = `<g data-guide="fits"><rect x="${PAD + L.fitX}" y="${r2(fy - L.fitH / 2)}" width="${L.fitW * fits.length}" height="${L.fitH}" fill="none"/></g><g id="fit-mark-${row.slot}" class="picked" style="transform:translateX(${r2(index * L.fitW)}px)">${slip(PAD + L.fitX + 2, fy - L.fitH / 2, L.fitW - 4, L.fitH, { fill: GILT, bold: true, flat: true, rule: false })}</g>`;
    return fits.reduce((s, f, i) => {
      const cx = PAD + L.fitX + L.fitW * (i + 0.5);
      return (
        s +
        `<g id="fit-${row.slot}-${i}"><rect x="${r2(cx - L.fitW / 2)}" y="${r2(fy - L.fitH / 2 - 5)}" width="${L.fitW}" height="${L.fitH + 10}" fill="transparent"/><g class="face">` +
        glyph(kindGlyph(f.kind), cx, fy, 19) +
        (f.fitted
          ? `<circle cx="${r2(cx)}" cy="${fy}" r="13.5" fill="none" stroke="${INK.iron}" stroke-width="1.4"/>`
          : '') +
        '</g></g>'
      );
    }, mark);
  }

  function barArt(v: ShipView, chosen: Chosen, row: ShipRowView) {
    const L = layout(v),
      b = effective(chosen, row);
    return levelBar(
      `fitted-bar-${row.slot}`,
      PAD + ROW.barX,
      L.top + row.slot * L.h + L.line,
      INNER - ROW.barX,
      ROW.barH,
      {
        value: row.fitted,
        most: v.scale.most,
        tick: aimed(v, chosen, row),
        ghost: b.to,
        loss: b.down ? b.to : undefined,
      }
    );
  }

  function rowArt(v: ShipView, chosen: Chosen, row: ShipRowView) {
    const L = layout(v),
      top = L.top + row.slot * L.h,
      ly = top + L.line;
    return (
      `<g id="row-${row.slot}">` +
      sailor(row, PAD + ROW.sailor / 2 + 2, ly) +
      `<g id="fitted-${row.slot}">${figure(PAD + ROW.numeral, ly + 1, grouped(row.fitted, 1), TYPE.figure - 2, { anchor: 'end', weight: 600 })}</g>` +
      `<g id="bar-${row.slot}">${barArt(v, chosen, row)}</g>` +
      fitsArt(row, chosen, top) +
      `<g id="build-${row.slot}" data-guide="build"><g class="face">${buildFace(effective(chosen, row), top + L.build, L.buildH)}</g></g>` +
      '</g>'
    );
  }

  function content(v: ShipView, chosen: Chosen) {
    const L = layout(v),
      split = L.top + L.h - (v.kinds ? 4 : 10);
    return (
      head(v) +
      kindsRow(v) +
      `<path d="M${PAD + 20} ${split}H${SIDE.w - PAD - 20}" stroke="${INK.iron}" stroke-width=".5" opacity=".4"/>` +
      `<g id="rows" data-guide="rows">${v.rows.map((row) => rowArt(v, chosen, row)).join('')}</g>` +
      `<g id="focus-box">${focusArt(v)}</g>`
    );
  }

  function bindRows(v: ShipView) {
    v.rows.forEach((row) => {
      pressable(
        part(`build-${row.slot}`),
        () => held.send({ type: 'Build', slot: row.slot }),
        `build-${row.slot}`
      );
      row.fits?.forEach((f, i) =>
        pressable(
          part(`fit-${row.slot}-${i}`),
          () => held.send({ type: 'Fit', slot: row.slot, kind: f.kind }),
          `fit-${row.slot}-${i}`
        )
      );
    });
  }

  const bindFocus = () =>
    pressable(part('focus'), () => held.send({ type: 'Focus' }), 'focus');

  function drawSheet(v: ShipView, chosen: Chosen, turn: Shipping['turn']) {
    side.replaceChildren(
      svgNode(
        SIDE.w,
        SIDE.h,
        sheet(0, 0, SIDE.w, SIDE.h, { seed: 37 }) +
          `<g id="content"${turn ? ` class="turn-${turn}"` : ''}>${content(v, chosen)}</g>`
      )
    );
    bindRows(v);
    bindFocus();
    v.kinds?.forEach((k: KindView, i) =>
      pressable(
        part(`kind-${i}`),
        () => held.send({ type: 'Pick', kind: k.kind, i }),
        `kind-${i}`
      )
    );
  }

  function drawFit(v: ShipView, chosen: Chosen, slot: 0 | 1, index: number) {
    const row = v.rows[slot];
    const mark = part(`fit-mark-${slot}`);
    if (mark) mark.style.transform = `translateX(${r2(index * GUNNED.fitW)}px)`;
    const bar = part(`bar-${slot}`);
    if (bar) bar.innerHTML = barArt(v, chosen, row);
    const face = part(`build-${slot}`)?.querySelector<SVGElement>('.face');
    if (!face) return;
    face.innerHTML = buildFace(
      effective(chosen, row),
      GUNNED.top + slot * GUNNED.h + GUNNED.build,
      GUNNED.buildH
    );
    replay(face, 'answer');
    replay(part(`fit-${slot}-${index}`)?.querySelector('.face'), 'answer');
  }

  function drawCount(c: ShipCount) {
    const text = part(c.id)?.querySelector('text');
    if (!text) return;
    const e = 1 - (1 - c.t) ** 3,
      n = c.from + (c.to - c.from) * e;
    text.textContent = c.gain ? `+${grouped(n, 1)}` : grouped(n, 1);
  }

  function grow(id: string, from: number, to: number, most: number) {
    const bar = part(id);
    if (!bar) return;
    bar.style.transition = 'none';
    bar.style.transform = `scaleX(${r2(from / most)})`;
    reflow(bar);
    bar.style.transition = '';
    bar.style.transform = `scaleX(${r2(to / most)})`;
  }

  function floated(v: ShipView, slot: 0 | 1, b: BuildView, by: number) {
    const L = layout(v),
      y = L.top + slot * L.h + L.line,
      x = PAD + ROW.numeral + 8,
      g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'floated');
    g.innerHTML =
      by > 0
        ? figure(x, y - 4, `+${grouped(by, 1)}`, TYPE.figure, {
            anchor: 'start',
            weight: 700,
            fill: INK.green,
            halo: GILT,
            haloWidth: 3.5,
          })
        : glyph(kindGlyph(b.fit ?? 'cannon'), x + 12, y - 4, 26);
    sheetSvg()?.append(g);
    whenStill(g, () => g.remove());
  }

  function fling() {
    const art = svgNode(BURST.size, BURST.size, burstArt());
    art.style.cssText = `position:absolute;left:${-BURST.size / 2}px;top:${-BURST.size / 2}px`;
    burst.replaceChildren(art);
    whenStill(
      art,
      () => {
        if (burst.firstChild === art) art.remove();
      },
      { subtree: true }
    );
  }

  function landBuild(v: ShipView, s: Shipping, before: ShipView, did: Built) {
    const { slot, build: b } = did;
    const rows = part('rows');
    if (rows)
      rows.innerHTML = v.rows.map((row) => rowArt(v, s.chosen, row)).join('');
    bindRows(v);
    const was = before.rows[slot].fitted,
      now = v.rows[slot].fitted;
    grow(`fitted-bar-${slot}`, was, now, v.scale.most);
    if (s.count) drawCount(s.count);
    floated(v, slot, b, now - was);
    if (v.rows[slot].build.why === 'same')
      replay(part(`build-${slot}`)?.querySelector('.done'), 'stamp');
    if (b.fit) {
      const i = v.rows[slot].fits?.findIndex((f) => f.kind === b.fit) ?? -1;
      replay(part(`fit-${slot}-${i}`)?.querySelector('.face'), 'ping');
    }
    fling();
    calls.scene.jolt('built');
  }

  function landFocus(v: ShipView, s: Shipping) {
    const box = part('focus-box');
    if (box) box.innerHTML = focusArt(v);
    bindFocus();
    if (s.count) drawCount(s.count);
    replay(part('focus')?.querySelector('.face'), 'answer');
    moveStops(v);
    calls.scene.jolt('focused');
  }

  function landPick(v: ShipView, s: Shipping, before: ShipView) {
    const marker = part('kind-designer');
    if (marker) {
      marker.style.transition = 'none';
      marker.setAttribute('style', pickAt(v, before.pick));
      reflow(marker);
      marker.setAttribute('style', pickAt(v));
    }
    if (s.count) drawCount(s.count);
    grow('design-bar', before.design, v.design, v.scale.most);
    const at = v.kinds?.findIndex((k) => k.kind === v.pick) ?? -1;
    replay(part(`kind-${at}`)?.querySelector('.face'), 'answer');
    calls.scene.jolt('focused');
  }

  const draw = (was: Shipping, s: Shipping) => {
    const v = s.view;
    if (v && s.framed !== was.framed) {
      prev.replaceChildren(arrow('prev-stop', true));
      next.replaceChildren(arrow('next-stop', false));
      paintButton();
      drawStops(v);
    }
    if (v && s.builds !== was.builds) drawSheet(v, s.chosen, s.turn);
    if (v && s.moves !== was.moves) moveStops(v);
    if (v && s.landed && s.landed !== was.landed) {
      const l = s.landed;
      if (l.kind === 'build') landBuild(v, s, l.before, l.did);
      else if (l.kind === 'focus') landFocus(v, s);
      else landPick(v, s, l.before);
    } else if (s.count && s.count !== was.count) drawCount(s.count);
    if (v && s.fitting && s.fitting !== was.fitting)
      drawFit(v, s.chosen, s.fitting.slot, s.fitting.index);
    if (s.asked && s.asked !== was.asked) {
      const { command, id } = s.asked;
      if (calls.send(command)) held.send({ type: 'Refused', id });
    }
    if (s.refused && s.refused !== was.refused) refuse(part(s.refused.id));
  };

  const held = hold<Shipping, ShipEvent>(unshipped, shipped, draw);

  return {
    el,
    open(stop = 0) {
      held.send({ type: 'Open', stop });
    },
    show(stop, pricing) {
      const line = shipLine(held.state, stop),
        v = pricing(line);
      held.send({ type: 'Show', line, view: v, at: now() });
      return v;
    },
    reset() {
      held.send({ type: 'Reset' });
    },
  };
}
