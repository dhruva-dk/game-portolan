import type {
  OpponentsView,
  StandingRow,
} from '../../career/views/opponents.ts';
import { pressable } from '../widgets/button.ts';
import { emblemAt, liveryColors } from '../draw/emblem.ts';
import { MOTION, SPACE, TYPE } from '../base/tokens.ts';
import { GILT, INK, figure, glyph, r2, svgNode } from '../draw/ink.ts';
import { least } from '../draw/stat-names.ts';
import { createList } from '../widgets/list.ts';
import { hold, type Clocked } from '../base/hold.ts';
import { LEVELS, rangeBar } from '../draw/rangebar.ts';
import { sheet } from '../widgets/sheet.ts';
import { piece, placed, screen, reflow } from '../base/page.ts';
import { fitted, label } from '../draw/word.ts';
import { grouped } from '../base/number-text.ts';
import type { LobbyCalls } from './calls.ts';
import { TEAM_SHEET, createTeamSheet, type SheetShown } from './team-sheet.ts';

const PAD = SPACE.pad - 2;
const GAP = SPACE.gap;
const H = TEAM_SHEET.h;
const STAND = { w: 648 - TEAM_SHEET.w - GAP, h: H } as const;
const SIDE = TEAM_SHEET;
const ROW = 26;
const LIST = {
  x: PAD,
  y: PAD,
  w: STAND.w - 2 * PAD,
  h: STAND.h - 2 * PAD,
} as const;
const COLS = {
  place: 24,
  move: 34,
  emblem: 76,
  emblemSize: 19,
  name: 90,
  points: 232,
  bar: 258,
  barH: 7,
  end: LIST.w - 16,
} as const;

function arrow(moved: number, x: number, cy: number) {
  if (moved === 0) return '';
  const up = moved > 0,
    a = least('arrow');
  return (
    `<g class="moved" style="--hop:${up ? MOTION.moved.hop : -MOTION.moved.hop}px">` +
    `<g transform="rotate(${up ? -90 : 90} ${r2(x + a / 2)} ${r2(cy)})">${glyph('arrow', x + a / 2, cy, a, { ink: up ? undefined : 'rubric' })}</g>` +
    figure(x + a + 1, cy, Math.abs(moved), TYPE.word + 1, {
      anchor: 'start',
      weight: 600,
      fill: up ? INK.iron : INK.rubric,
    }) +
    '</g>'
  );
}

function rowArt(row: StandingRow, mean: number) {
  const cy = ROW / 2,
    w = LIST.w,
    burst = least('starburst');
  let s = `<rect data-guide="row" x="0" y="0" width="${w}" height="${ROW}" fill="transparent"/>`;
  if (row.yours) {
    const [dye] = liveryColors(row.livery);
    s +=
      `<rect x="1" y="1.5" width="${w - 2}" height="${ROW - 3}" rx="3" fill="${GILT}" opacity=".85"/>` +
      `<rect x="1" y="1.5" width="4" height="${ROW - 3}" rx="1.5" fill="${dye}" stroke="${INK.iron}" stroke-width=".6"/>`;
  }
  s +=
    `<g class="chosen"><rect x="1" y="1.5" width="${w - 2}" height="${ROW - 3}" rx="3" fill="none" stroke="${INK.iron}" stroke-width="1.1"/>` +
    `<path class="point" d="M${w - 9} ${cy - 5}L${w - 4} ${cy}L${w - 9} ${cy + 5}" fill="none" stroke="${INK.iron}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  s += `<path d="M6 ${ROW - 0.5}H${w - 6}" stroke="${INK.iron}" stroke-width=".5" opacity=".18"/>`;
  s += figure(COLS.place, cy + 0.5, row.place, TYPE.name + 1, {
    anchor: 'end',
    weight: 700,
  });
  s += arrow(row.moved, COLS.move, cy);
  s += emblemAt(
    row.emblem,
    liveryColors(row.livery),
    COLS.emblem,
    cy,
    COLS.emblemSize
  );
  const room = COLS.points - COLS.name - 34;
  s += label(COLS.name, cy + 0.5, row.name, fitted(row.name, TYPE.name, room), {
    anchor: 'start',
  });
  s +=
    '<g data-guide="points">' +
    figure(COLS.points, cy + 0.5, grouped(row.points), TYPE.name + 1, {
      anchor: 'end',
      weight: 600,
    }) +
    glyph('starburst', COLS.points + 3 + burst / 2, cy, burst) +
    '</g>';
  const bw = COLS.end - COLS.bar;
  s +=
    `<g class="drawn" data-guide="strength">${rangeBar(COLS.bar, cy, bw, COLS.barH, { scale: LEVELS, lo: row.strength.lo, hi: row.strength.hi, notches: 4 })}</g>` +
    `<path class="ticked-in" d="M${r2(COLS.bar + 1.4 + ((bw - 2.8) * mean) / 100)} ${r2(cy - COLS.barH / 2 - 2.5)}v${COLS.barH + 5}" stroke="${INK.iron}" stroke-width="1.8" stroke-linecap="round"/>`;
  return s;
}

const rowsKey = (v: OpponentsView) => JSON.stringify(v);

function shake(el: Element | null) {
  if (!el) return;
  el.classList.remove('refuse');
  reflow(el);
  el.classList.add('refuse');
}

export interface Opposing {
  readonly view: OpponentsView | null;
  readonly sheet: SheetShown | null;
  readonly team: number | null;
  readonly shows: number;
  readonly key: string;
  readonly fresh: boolean;
  readonly draws: number;
  readonly inking: boolean;
  readonly chosen: number | null;
  readonly brings: number;
  readonly resets: number;
  readonly shook: { readonly team: number } | null;
  readonly asked: { readonly team: number } | null;
}

export type OpponentsEvent =
  | {
      readonly type: 'Show';
      readonly view: OpponentsView;
      readonly sheet: SheetShown | null;
    }
  | { readonly type: 'Open' }
  | { readonly type: 'Reset' }
  | { readonly type: 'Tap'; readonly team: number };

export const unopposed: Opposing = {
  view: null,
  sheet: null,
  team: null,
  shows: 0,
  key: '',
  fresh: true,
  draws: 0,
  inking: false,
  chosen: null,
  brings: 0,
  resets: 0,
  shook: null,
  asked: null,
};

export function opposed(s: Opposing, e: OpponentsEvent | Clocked): Opposing {
  switch (e.type) {
    case 'Show': {
      const team = e.sheet?.view.team ?? null,
        key = rowsKey(e.view),
        drawn = key !== s.key,
        brought = team !== s.team;
      return {
        ...s,
        view: e.view,
        sheet: e.sheet,
        team,
        shows: s.shows + 1,
        key,
        fresh: false,
        draws: drawn ? s.draws + 1 : s.draws,
        inking: drawn ? s.fresh : s.inking,
        chosen: drawn || brought ? team : s.chosen,
        brings: brought && team !== null ? s.brings + 1 : s.brings,
      };
    }
    case 'Open':
      return { ...s, fresh: true, key: '' };
    case 'Reset':
      return {
        ...s,
        sheet: null,
        team: null,
        chosen: null,
        resets: s.resets + 1,
      };
    case 'Tap':
      if (s.team === e.team) return { ...s, shook: { team: e.team } };
      return { ...s, chosen: e.team, asked: { team: e.team } };
    default:
      return s;
  }
}

export interface Opponents {
  readonly el: HTMLElement;
  show(v: OpponentsView, sheet: SheetShown | null): void;
  open(): void;
  reset(): void;
}

export function createOpponents(calls: LobbyCalls): Opponents {
  const el = screen();
  el.hidden = true;
  const left = piece(el, 'bottom left', false, true);
  left.style.width = `${STAND.w}px`;
  left.style.height = `${STAND.h}px`;
  placed(left, 0, 0, STAND.w, STAND.h).append(
    svgNode(STAND.w, STAND.h, sheet(0, 0, STAND.w, STAND.h, { seed: 37 }))
  );
  const list = createList(left, LIST, ROW);
  const right = piece(el, 'bottom right', false, true);
  right.style.width = `${SIDE.w}px`;
  right.style.height = `${SIDE.h}px`;
  const sheets = createTeamSheet(calls, right);

  function choose(v: OpponentsView, team: number | null) {
    const rows = list.rows();
    for (const [i, row] of v.rows.entries())
      rows[i]?.classList.toggle('on', row.team === team);
  }

  function still(div: HTMLElement) {
    div
      .querySelectorAll('.drawn, .moved, .ticked-in')
      .forEach((e) => e.classList.remove('drawn', 'moved', 'ticked-in'));
  }

  function drawRows(v: OpponentsView, inking: boolean) {
    const rows = v.rows.map((row) => {
      const div = document.createElement('div');
      div.className = 'row';
      const svg = svgNode(
        LIST.w,
        ROW,
        `<g id="row-${row.place}">${rowArt(row, v.mean)}</g>`
      );
      div.append(svg);
      pressable(
        svg.querySelector<SVGElement>(`#row-${row.place}`),
        () => held.send({ type: 'Tap', team: row.team }),
        `row-${row.place}`
      );
      return div;
    });
    list.show(rows);
    if (!inking) {
      rows.forEach(still);
      return;
    }
    list.to(v.open, true);
    const first = rows.findIndex((_, i) => list.near(i));
    for (const [i, div] of rows.entries()) {
      if (!list.near(i)) {
        still(div);
        continue;
      }
      const svg = div.firstElementChild;
      if (!(svg instanceof SVGElement)) continue;
      const d = MOTION.rows.after + (i - first) * MOTION.rows.stagger;
      svg.classList.add('inked-row');
      svg.style.setProperty('--d', `${d}ms`);
    }
  }

  const draw = (was: Opposing, s: Opposing) => {
    const v = s.view;
    if (s.resets !== was.resets) sheets.reset();
    if (s.shows !== was.shows) sheets.show(s.sheet);
    if (!v) return;
    if (s.draws !== was.draws) drawRows(v, s.inking);
    if (s.draws !== was.draws || s.chosen !== was.chosen) choose(v, s.chosen);
    if (s.brings !== was.brings && s.team !== null) {
      const team = s.team,
        row = v.rows.findIndex((r) => r.team === team);
      if (row >= 0 && !list.near(row)) list.to(row);
    }
    if (s.shook !== was.shook && s.shook) {
      const team = s.shook.team,
        row = v.rows.findIndex((r) => r.team === team);
      shake(list.rows()[row]?.firstElementChild ?? null);
    }
    if (s.asked !== was.asked && s.asked)
      calls.open('teamSheet', { team: s.asked.team });
  };

  const held = hold<Opposing, OpponentsEvent>(unopposed, opposed, draw);

  return {
    el,
    show: (view, sheet) => held.send({ type: 'Show', view, sheet }),
    open: () => held.send({ type: 'Open' }),
    reset: () => held.send({ type: 'Reset' }),
  };
}
