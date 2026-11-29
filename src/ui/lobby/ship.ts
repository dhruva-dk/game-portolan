import { whenStill } from '../base/still.ts';
import { tween } from '../base/timers.ts';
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
import { piece, screen } from '../base/page.ts';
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

type Act = { slot: 0 | 1; build: BuildView } | 'focus' | 'pick' | null;

type ShipPricing = (line: Line) => ShipView;

export function createShip(calls: LobbyCalls) {
  const el = screen();
  el.hidden = true;
  const side = piece(el, 'bottom right', false, true);
  side.style.width = `${SIDE.w}px`;
  side.style.height = `${SIDE.h}px`;
  const scene = `calc(${-(SIDE.w + SPACE.margin) / 2}px * var(--k))`;
  const prev = piece(el, 'left middle', false, true);
  const next = piece(el, 'right middle', false, true);
  next.style.marginRight = `calc(${SIDE.w + SPACE.gap}px * var(--k))`;
  const stops = piece(el, 'bottom center', false, true);
  stops.style.marginLeft = scene;
  stops.dataset.guide = 'stops';
  const paint = piece(el, 'top left', false, true);
  const burst = document.createElement('div');
  burst.className = 'mark';
  burst.style.left = `calc(50% + ${scene})`;
  burst.style.top = '46%';
  el.append(burst);

  let price: ShipPricing | null = null,
    view: ShipView | null = null,
    line: Line = 'sails',
    svg: SVGSVGElement | null = null,
    stopSvg: SVGSVGElement | null = null,
    chosen: [GunKind | null, GunKind | null] = [null, null],
    acted: Act = null,
    counting: () => void = () => undefined;

  const part = (id: string) => svg?.querySelector<SVGElement>(`#${id}`) ?? null;

  function replay(target: Element | null | undefined, name: string) {
    if (!target) return;
    target.classList.remove(name);
    void target.getBoundingClientRect();
    target.classList.add(name);
  }

  const refuse = (target: Element | null) => {
    trace('screen', `refused on screen: ${nameOf(target)}`);
    replay(target?.querySelector('.face') ?? target, 'refuse');
  };

  function effective(row: ShipRowView): BuildView {
    const kind = chosen[row.slot];
    return row.fits?.find((f) => f.kind === kind)?.build ?? row.build;
  }

  function aimed(v: ShipView, row: ShipRowView): number {
    const kind = chosen[row.slot] ?? row.fits?.find((f) => f.fitted)?.kind;
    return v.kinds?.find((k) => k.kind === kind)?.design ?? v.design;
  }

  function drawStops(v: ShipView) {
    const w = stopX(LINES.length - 1) + STOPS.r + 8,
      h = STOP_Y + STOPS.r + 6;
    stopSvg = svgNode(w, h, stopRow(v));
    stops.replaceChildren(stopSvg);
    stops.style.width = `${w}px`;
    v.stops.forEach((_, i) =>
      pressable(
        stopSvg?.querySelector<SVGElement>(`#stop-${i}`) ?? null,
        () => go(i),
        `stop-${i}`
      )
    );
  }

  function moveStops(v: ShipView) {
    const ring = stopSvg?.querySelector<SVGElement>('#stop-ring'),
      designer = stopSvg?.querySelector<SVGElement>('#stop-designer');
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

  function fitsArt(row: ShipRowView, top: number) {
    const fits = row.fits;
    if (!fits) return '';
    const L = GUNNED,
      fy = top + L.fits,
      pick = chosen[row.slot] ?? fits.find((f) => f.fitted)?.kind,
      index = Math.max(
        0,
        fits.findIndex((f) => f.kind === pick)
      );
    let s = `<g data-guide="fits"><rect x="${PAD + L.fitX}" y="${r2(fy - L.fitH / 2)}" width="${L.fitW * fits.length}" height="${L.fitH}" fill="none"/></g><g id="fit-mark-${row.slot}" class="picked" style="transform:translateX(${r2(index * L.fitW)}px)">${slip(PAD + L.fitX + 2, fy - L.fitH / 2, L.fitW - 4, L.fitH, { fill: GILT, bold: true, flat: true, rule: false })}</g>`;
    fits.forEach((f, i) => {
      const cx = PAD + L.fitX + L.fitW * (i + 0.5);
      s +=
        `<g id="fit-${row.slot}-${i}"><rect x="${r2(cx - L.fitW / 2)}" y="${r2(fy - L.fitH / 2 - 5)}" width="${L.fitW}" height="${L.fitH + 10}" fill="transparent"/><g class="face">` +
        glyph(kindGlyph(f.kind), cx, fy, 19) +
        (f.fitted
          ? `<circle cx="${r2(cx)}" cy="${fy}" r="13.5" fill="none" stroke="${INK.iron}" stroke-width="1.4"/>`
          : '') +
        '</g></g>';
    });
    return s;
  }

  function barArt(v: ShipView, row: ShipRowView) {
    const L = layout(v),
      b = effective(row);
    return levelBar(
      `fitted-bar-${row.slot}`,
      PAD + ROW.barX,
      L.top + row.slot * L.h + L.line,
      INNER - ROW.barX,
      ROW.barH,
      {
        value: row.fitted,
        most: v.scale.most,
        tick: aimed(v, row),
        ghost: b.to,
        loss: b.down ? b.to : undefined,
      }
    );
  }

  function rowArt(v: ShipView, row: ShipRowView) {
    const L = layout(v),
      top = L.top + row.slot * L.h,
      ly = top + L.line;
    return (
      `<g id="row-${row.slot}">` +
      sailor(row, PAD + ROW.sailor / 2 + 2, ly) +
      `<g id="fitted-${row.slot}">${figure(PAD + ROW.numeral, ly + 1, grouped(row.fitted, 1), TYPE.figure - 2, { anchor: 'end', weight: 600 })}</g>` +
      `<g id="bar-${row.slot}">${barArt(v, row)}</g>` +
      fitsArt(row, top) +
      `<g id="build-${row.slot}" data-guide="build"><g class="face">${buildFace(effective(row), top + L.build, L.buildH)}</g></g>` +
      '</g>'
    );
  }

  function content(v: ShipView) {
    const L = layout(v),
      split = L.top + L.h - (v.kinds ? 4 : 10);
    return (
      head(v) +
      kindsRow(v) +
      `<path d="M${PAD + 20} ${split}H${SIDE.w - PAD - 20}" stroke="${INK.iron}" stroke-width=".5" opacity=".4"/>` +
      `<g id="rows" data-guide="rows">${v.rows.map((row) => rowArt(v, row)).join('')}</g>` +
      `<g id="focus-box">${focusArt(v)}</g>`
    );
  }

  function draw(v: ShipView, turn: 'next' | 'prev' | null) {
    svg = svgNode(
      SIDE.w,
      SIDE.h,
      sheet(0, 0, SIDE.w, SIDE.h, { seed: 37 }) +
        `<g id="content"${turn ? ` class="turn-${turn}"` : ''}>${content(v)}</g>`
    );
    side.replaceChildren(svg);
    bindRows(v);
    bindFocus();
    v.kinds?.forEach((k, i) => {
      const target = part(`kind-${i}`);
      pressable(target, () => pickKind(k, target), `kind-${i}`);
    });
  }

  function bindRows(v: ShipView) {
    v.rows.forEach((row) => {
      const b = part(`build-${row.slot}`);
      pressable(b, () => build(row.slot, b), `build-${row.slot}`);
      row.fits?.forEach((f, i) =>
        pressable(
          part(`fit-${row.slot}-${i}`),
          () => fit(row.slot, f.kind),
          `fit-${row.slot}-${i}`
        )
      );
    });
  }

  function bindFocus() {
    const focus = part('focus');
    pressable(focus, () => focusOn(focus), 'focus');
  }

  function build(slot: 0 | 1, target: SVGElement | null) {
    const row = view?.rows[slot];
    if (!row) return;
    const b = effective(row);
    if (b.faint) {
      refuse(target);
      return;
    }
    acted = { slot, build: b };
    const refused = calls.send(
      b.fit
        ? { type: 'FitGun', team: 0, slot, kind: b.fit }
        : { type: 'Build', team: 0, slot, line }
    );
    if (refused) {
      acted = null;
      refuse(target);
    }
  }

  function fit(slot: 0 | 1, kind: GunKind) {
    const v = view,
      row = v?.rows[slot],
      fits = row?.fits;
    if (!v || !row || !fits) return;
    const fitted = fits.find((f) => f.fitted)?.kind ?? null;
    chosen[slot] = kind === fitted ? null : kind;
    const index = fits.findIndex((f) => f.kind === kind),
      mark = part(`fit-mark-${slot}`);
    if (mark) mark.style.transform = `translateX(${r2(index * GUNNED.fitW)}px)`;
    const bar = part(`bar-${slot}`);
    if (bar) bar.innerHTML = barArt(v, row);
    const face = part(`build-${slot}`)?.querySelector<SVGElement>('.face');
    if (!face) return;
    face.innerHTML = buildFace(
      effective(row),
      GUNNED.top + slot * GUNNED.h + GUNNED.build,
      GUNNED.buildH
    );
    replay(face, 'answer');
    replay(part(`fit-${slot}-${index}`)?.querySelector('.face'), 'answer');
  }

  function sent(did: Act, command: Command) {
    acted = did;
    if (calls.send(command)) {
      acted = null;
      return false;
    }
    return true;
  }

  function pickKind(k: KindView, target: SVGElement | null) {
    if (!sent('pick', { type: 'PickGun', team: 0, kind: k.kind }))
      refuse(target);
  }

  function focusOn(target: SVGElement | null) {
    const v = view;
    if (!v) return;
    const focus = v.focus.on ? null : { line };
    if (v.focus.faint || !sent('focus', { type: 'SetFocus', team: 0, focus }))
      refuse(target);
  }

  function countUp(
    id: string,
    from: number,
    to: number,
    said = (n: number) => grouped(n, 1)
  ) {
    const text = part(id)?.querySelector('text');
    if (!text || from === to) return;
    counting();
    text.textContent = said(from);
    counting = tween(MOTION.number.ms, (t) => {
      const e = 1 - (1 - t) ** 3;
      text.textContent = said(from + (to - from) * e);
    });
  }

  function grow(id: string, from: number, to: number, most: number) {
    const bar = part(id);
    if (!bar) return;
    bar.style.transition = 'none';
    bar.style.transform = `scaleX(${r2(from / most)})`;
    void bar.getBoundingClientRect();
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
    svg?.append(g);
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

  function landBuild(v: ShipView, before: ShipView, slot: 0 | 1, b: BuildView) {
    const rows = part('rows');
    if (rows) rows.innerHTML = v.rows.map((row) => rowArt(v, row)).join('');
    bindRows(v);
    const was = before.rows[slot].fitted,
      now = v.rows[slot].fitted;
    grow(`fitted-bar-${slot}`, was, now, v.scale.most);
    countUp(`fitted-${slot}`, was, now);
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

  function landFocus(v: ShipView, before: ShipView) {
    const box = part('focus-box');
    if (box) box.innerHTML = focusArt(v);
    bindFocus();
    countUp(
      'focus-gain',
      before.focus.gain,
      v.focus.gain,
      (n) => `+${grouped(n, 1)}`
    );
    replay(part('focus')?.querySelector('.face'), 'answer');
    moveStops(v);
    calls.scene.jolt('focused');
  }

  function landPick(v: ShipView, before: ShipView) {
    draw(v, null);
    const marker = part('kind-designer');
    if (marker) {
      marker.style.transition = 'none';
      marker.setAttribute('style', pickAt(v, before.pick));
      void marker.getBoundingClientRect();
      marker.setAttribute('style', pickAt(v));
    }
    countUp('design-figure', before.design, v.design);
    grow('design-bar', before.design, v.design, v.scale.most);
    const at = v.kinds?.findIndex((k) => k.kind === v.pick) ?? -1;
    replay(part(`kind-${at}`)?.querySelector('.face'), 'answer');
    calls.scene.jolt('focused');
  }

  function go(index: number) {
    if (price) calls.stop(index);
  }

  function moved(to: Line): ShipView | null {
    if (!price || to === line) return null;
    const from = LINES.indexOf(line),
      ahead = (LINES.indexOf(to) - from + LINES.length) % LINES.length;
    line = to;
    chosen = [null, null];
    const v = price(to);
    view = v;
    draw(v, ahead <= LINES.length / 2 ? 'next' : 'prev');
    moveStops(v);
    return v;
  }

  function step(by: number) {
    go(LINES.indexOf(line) + by);
  }

  return {
    el,
    open(stop = 0) {
      line = LINES[stop] ?? 'sails';
      chosen = [null, null];
      view = null;
      svg = null;
      acted = null;
    },
    show(stop: number, pricing: ShipPricing): ShipView {
      price = pricing;
      const went = svg && view ? moved(LINES[stop] ?? line) : null;
      if (went) return went;
      const v = price(line),
        before = view,
        did = acted;
      acted = null;
      view = v;
      if (!svg || !before) {
        prev.replaceChildren(arrow('prev-stop', true));
        next.replaceChildren(arrow('next-stop', false));
        paintButton();
        drawStops(v);
        draw(v, null);
      } else if (JSON.stringify(before) === JSON.stringify(v)) return v;
      else if (did === 'pick') landPick(v, before);
      else if (did === 'focus') landFocus(v, before);
      else if (did) {
        chosen[did.slot] = null;
        landBuild(v, before, did.slot, did.build);
      } else {
        draw(v, null);
        moveStops(v);
      }
      return v;
    },
    reset() {
      svg = null;
      view = null;
      acted = null;
      chosen = [null, null];
      counting();
    },
  };
}
