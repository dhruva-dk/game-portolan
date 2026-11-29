import { now } from './clock.ts';
import { nameOf, trace } from './trace.ts';

export const GATE = { slop: 8, spot: 28, guard: 450 } as const;

export type Spot = { name: string | null; x: number; y: number };
export type Fired = Spot & { at: number; el: unknown };

const same = (a: Spot & { el: unknown }, b: Spot & { el: unknown }) =>
  a.name !== null && b.name !== null ? a.name === b.name : a.el === b.el;

export function guarded(
  last: Fired | null,
  down: Spot & { el: unknown },
  now: number
): boolean {
  if (last === null || now - last.at >= GATE.guard) return false;
  if (Math.hypot(down.x - last.x, down.y - last.y) > GATE.spot) return false;
  return !same(last, down);
}

export function landed(
  down: Spot & { el: unknown; live: boolean },
  up: Spot & { el: unknown | null }
): 'down' | 'redrawn' | 'dragged' | 'moved off' {
  if (Math.hypot(up.x - down.x, up.y - down.y) > GATE.slop) return 'dragged';
  if (down.live) return 'down';
  return up.el !== null && same(down, up) ? 'redrawn' : 'moved off';
}

type Act = (e: PointerEvent) => void;
type Down = Spot & { el: Element };

const acts = new WeakMap<Element, Act>();
const hearing = new Set<(name: string | null) => void>();
const owned = new WeakSet<Element>();
const downs = new Map<number, Down>();
const swallowed = new Set<number>();
const holds = new Set<() => void>();
let last: Fired | null = null,
  listening = false;

const nameIn = (el: Element) => el.getAttribute('data-tap');

function tappableFrom(node: unknown): Element | null {
  for (
    let at = node instanceof Element ? node : null;
    at;
    at = at.parentElement
  ) {
    if (at instanceof HTMLElement && (at.inert || at.hidden)) return null;
    if (acts.has(at)) return at;
    if (owned.has(at)) return null;
  }
  return null;
}

function under(x: number, y: number): Element | null {
  return tappableFrom(document.elementFromPoint(x, y));
}

function skipAll(e: PointerEvent) {
  const skips = [...holds];
  holds.clear();
  swallowed.add(e.pointerId);
  e.stopPropagation();
  e.preventDefault();
  trace('tap', `skipped ${nameOf(e.target)}: it finishes what was moving`, {
    held: skips.length,
  });
  for (const skip of skips) skip();
}

function listen() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  addEventListener('pointerdown', pressed, true);
  addEventListener('pointerup', lifted, true);
  addEventListener('pointercancel', cancelled, true);
}

function swallow(e: PointerEvent): boolean {
  if (!swallowed.delete(e.pointerId)) return false;
  e.stopPropagation();
  e.preventDefault();
  return true;
}

function pressed(e: PointerEvent) {
  if (holds.size > 0) {
    skipAll(e);
    return;
  }
  const el = tappableFrom(e.target);
  if (!el) return;
  const press: Down = { name: nameIn(el), x: e.clientX, y: e.clientY, el };
  if (guarded(last, press, now())) {
    trace(
      'tap',
      `guarded ${nameOf(el)}: a tap meant for ${last?.name ?? 'what was there'}`
    );
    return;
  }
  downs.set(e.pointerId, press);
  el.classList.add('down');
}

function lifted(e: PointerEvent) {
  if (swallow(e)) return;
  const press = downs.get(e.pointerId);
  if (!press) return;
  downs.delete(e.pointerId);
  press.el.classList.remove('down');
  const below = under(e.clientX, e.clientY),
    live = press.el.isConnected && tappableFrom(press.el) === press.el;
  const verdict = landed(
    { ...press, live },
    { name: below && nameIn(below), x: e.clientX, y: e.clientY, el: below }
  );
  const el = verdict === 'down' ? press.el : below,
    act = el && acts.get(el);
  if ((verdict !== 'down' && verdict !== 'redrawn') || !el || !act) {
    trace('tap', `refused ${nameOf(press.el)}: ${verdict}`, {
      by: Math.round(Math.hypot(e.clientX - press.x, e.clientY - press.y)),
    });
    return;
  }
  last = { ...press, at: now() };
  told(nameIn(el));
  trace(
    'tap',
    `fired ${nameOf(el)}${el !== press.el ? ' (redrawn under the finger)' : ''}`
  );
  act(e);
}

function cancelled(e: PointerEvent) {
  if (swallow(e)) return;
  const down = downs.get(e.pointerId);
  downs.delete(e.pointerId);
  if (!down) return;
  down.el.classList.remove('down');
  trace('tap', `cancelled ${nameOf(down.el)}`);
}

const kept = (e: Event) => e.stopPropagation();

export function tappable(el: Element, act: Act): void {
  listen();
  if (!acts.has(el)) {
    el.addEventListener('pointerdown', kept);
    el.addEventListener('pointerup', kept);
  }
  acts.set(el, act);
}

export function own(el: Element): void {
  owned.add(el);
}

export function block(skip: () => void): () => void {
  listen();
  const entry = () => skip();
  holds.add(entry);
  return () => {
    holds.delete(entry);
  };
}

export const blocked = () => holds.size > 0;

export function told(name: string | null) {
  for (const heard of hearing) heard(name);
}

export function onFired(heard: (name: string | null) => void): () => void {
  hearing.add(heard);
  return () => {
    hearing.delete(heard);
  };
}
