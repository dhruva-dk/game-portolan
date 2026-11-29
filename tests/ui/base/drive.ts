import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { page } from './installed.ts';
import { animating, fingerprint, pointer, tree, type Element } from './dom.ts';
import { createFrames, type FrameHost } from '../../../src/ui/base/frames.ts';
import { snapshot, trace, traced } from '../../../src/ui/base/trace.ts';
import '../../../src/ui/base/timers.ts';

export const TRANSIENT = [
  'folding',
  'swap-out',
  'swap-away',
  'tossed',
  'leafed',
  'burst',
  'floated',
];

const clock = { t: 1000, pointer: 0, asked: 0 };
const HIDDEN_ALIGN = 1000;
const pumps = new Map<number, () => void>();
const wakes = new Map<number, { at: number; run: () => void }>();

const host: FrameHost = {
  now: () => clock.t,
  frame(run) {
    pumps.set(++clock.asked, run);
    return clock.asked;
  },
  unframe: (id) => pumps.delete(id),
  wake(run, ms) {
    const at = clock.t + ms;
    wakes.set(++clock.asked, {
      at: page.document.hidden
        ? Math.ceil(at / HIDDEN_ALIGN) * HIDDEN_ALIGN
        : at,
      run,
    });
    return clock.asked;
  },
  unwake: (id) => wakes.delete(id),
  hidden: () => page.document.hidden,
  onVisibility: (change) =>
    page.document.addEventListener('visibilitychange', change),
};

export const frames = createFrames(host);

type Step = (ms: number) => void;
const each = new Set<Step>();

export const now = () => clock.t;

export function onFrame(step: Step): () => void {
  each.add(step);
  return () => each.delete(step);
}

export async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
}

async function woken(until: number): Promise<void> {
  for (;;) {
    const next = [...wakes].sort(([, a], [, b]) => a.at - b.at)[0];
    if (next === undefined || next[1].at > until) break;
    wakes.delete(next[0]);
    clock.t = Math.max(clock.t, next[1].at);
    next[1].run();
    await settle();
  }
  clock.t = until;
}

export async function frame(ms = 16): Promise<void> {
  await woken(clock.t + ms);
  if (page.document.hidden) {
    await settle();
    return;
  }
  page.document.advance(clock.t);
  await settle();
  const due = [...pumps.values()];
  pumps.clear();
  for (const run of due) run();
  await settle();
  for (const step of [...each]) step(ms);
  page.frame(clock.t);
  await settle();
}

const since = (mark: string) => {
  const all = traced();
  return all
    .slice(all.lastIndexOf(mark) + 1)
    .map((l) => l.replace(/^\+\d+ f\d+ /, ''));
};

export async function away(
  ms: number
): Promise<{ hidden: string[]; back: string[] }> {
  trace('drive', 'hide');
  page.hide(true);
  const mark = traced().at(-1) ?? '';
  await run(ms);
  const hidden = since(mark);
  trace('drive', 'show');
  page.hide(false);
  const shown = traced().at(-1) ?? '';
  await frame();
  return { hidden, back: since(shown) };
}

export async function run(ms: number, step = 16): Promise<void> {
  const until = clock.t + ms;
  while (clock.t + step <= until) await frame(step);
  if (until > clock.t) await frame(until - clock.t);
}

const moving = () =>
  animating().filter(
    (a) =>
      !(
        'transitionProperty' in a && a.effect.target.closest('.beckon') !== null
      )
  );

export async function quiet(most = 10000): Promise<number> {
  const from = clock.t;
  await frame();
  while (moving().length > 0 && clock.t - from < most) await frame();
  return clock.t - from;
}

export async function rested(most = 10000): Promise<number> {
  const from = clock.t;
  await quiet(most);
  while (
    (moving().length > 0 ||
      ((snapshot(false).timers as string[] | undefined) ?? []).length > 0) &&
    clock.t - from < most
  )
    await frame();
  return clock.t - from;
}

const layer = () => page.document.querySelector('.ui');

const shut = (el: Element) =>
  el.closest(
    `[hidden], [inert], .gone, ${TRANSIENT.map((c) => `.${c}`).join(', ')}`
  ) !== null;

const nameOf = (el: Element) =>
  `${el.getAttribute('data-ui') ?? el.localName}${el.id ? `#${el.id}` : ''}`;

export function taps(): string[] {
  return (layer()?.querySelectorAll('[data-tap]') ?? [])
    .filter((el) => !shut(el))
    .map((el) => el.getAttribute('data-tap') ?? '');
}

export function tapped(name: string): Element {
  const el = (layer()?.querySelectorAll(`[data-tap="${name}"]`) ?? []).find(
    (e) => !shut(e)
  );
  if (!el) throw new Error(`no ${name} among ${taps().join(' ')}`);
  return el;
}

const pathOf = (el: Element): string =>
  el.parentElement
    ? `${pathOf(el.parentElement)}/${nameOf(el)}${[...el.parentElement.children].indexOf(el)}`
    : nameOf(el);

export function spot(el: Element): { clientX: number; clientY: number } {
  const name = el.getAttribute('data-tap') ?? pathOf(el);
  let h = 7;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { clientX: 20 + (h % 29) * 40, clientY: 20 + ((h >>> 8) % 20) * 40 };
}

export async function press(
  el: Element,
  o: { hold?: number; to?: Element } = {}
) {
  const id = ++clock.pointer,
    at = spot(el);
  page.document.pointAt = () => el;
  pointer(el, 'pointerdown', { pointerId: id, ...at });
  if (o.hold) await run(o.hold);
  const up = o.to ?? el;
  page.document.pointAt = () => up;
  pointer(up, 'pointerup', { pointerId: id, ...at });
  page.document.pointAt = () => null;
  await frame();
}

export const tap = (name: string, o: { hold?: number } = {}) =>
  press(tapped(name), o);

export type Look = {
  screens: string[];
  taps: string[];
  bubbles: string[];
  timers: unknown;
  moving: string[];
  leftover: string[];
  drawn: string;
};

export function look(): Look {
  const ui = layer();
  const all = ui?.querySelectorAll('*') ?? [];
  return {
    screens: (ui?.children ?? [])
      .filter((el) => !el.hidden)
      .map(
        (el) =>
          `${nameOf(el)}${el.classList.contains('gone') ? ' gone' : ''}${el.inert ? ' inert' : ''}`
      ),
    taps: taps(),
    bubbles: page.document
      .querySelectorAll('[data-said]')
      .map(
        (el) =>
          `${el.getAttribute('data-said')}${el.classList.contains('folding') ? ' folding' : ''}`
      ),
    timers: snapshot(false).timers,
    moving: moving().map(
      (a) =>
        `${'animationName' in a ? String(a.animationName) : 'transitionProperty' in a ? String(a.transitionProperty) : 'animate'} ${nameOf(a.effect.target)}`
    ),
    leftover: all
      .filter((el) => TRANSIENT.some((c) => el.classList.contains(c)))
      .map((el) => `${el.className} ${nameOf(el)}`),
    drawn: ui ? fingerprint(tree(ui)) : '',
  };
}

export function seen(label: string, o: { now?: boolean } = {}): string {
  const l = look();
  if (!o.now && l.moving.length > 0)
    throw new Error(`${label}: still moving ${l.moving.join(', ')}`);
  return [
    label,
    l.screens.join(','),
    `taps ${l.taps.join(',')}`,
    `said ${l.bubbles.join(',')}`,
    `timers ${JSON.stringify(l.timers)}`,
    ...(o.now ? [`moving ${l.moving.length}`] : []),
    `left ${l.leftover.join(',')}`,
    l.drawn,
  ].join(' | ');
}

export function pinsFor(
  url: string
): (name: string, actual: readonly string[]) => void {
  const file = fileURLToPath(url).replace(/\.test\.ts$/, '.pins.json');
  const kept = (
    existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  ) as Record<string, readonly string[]>;
  return (name, actual) =>
    assert.deepEqual(
      actual,
      kept[name] ?? null,
      `PIN ${name} ${JSON.stringify(actual)}`
    );
}

export function clean(): string[] {
  const l = look();
  return [
    ...l.leftover.map((x) => `transition class ${x}`),
    ...l.bubbles
      .filter((x, i) => x.endsWith(' folding') || i > 0)
      .map((x) => `bubble ${x}`),
    ...((l.timers as string[] | undefined) ?? []).map((x) => `timer ${x}`),
    ...l.moving.map((x) => `moving ${x}`),
  ];
}
