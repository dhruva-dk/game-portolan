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

type Down<E> = Spot & { el: E };

export type Gate<E> = {
  downs: ReadonlyMap<number, Down<E>>;
  swallowed: ReadonlySet<number>;
  last: Fired | null;
};

export const openGate = <E>(): Gate<E> => ({
  downs: new Map(),
  swallowed: new Set(),
  last: null,
});

type GateEvent<E> =
  | {
      type: 'press';
      pointer: number;
      held: boolean;
      press: Down<E> | null;
      at: number;
    }
  | {
      type: 'lift';
      pointer: number;
      at: number;
      live: boolean;
      up: Spot & { el: E | null };
    }
  | { type: 'cancel'; pointer: number };

type Outcome<E> =
  | { kind: 'none' | 'swallowed' | 'skipped' | 'ignored' }
  | { kind: 'guarded' | 'down' | 'cancelled'; press: Down<E> }
  | { kind: 'refused'; verdict: ReturnType<typeof landed>; press: Down<E> }
  | { kind: 'fired'; el: E; press: Down<E> };

const without = <K, V>(m: ReadonlyMap<K, V>, k: K) => {
  const next = new Map(m);
  next.delete(k);
  return next;
};

export function gated<E>(
  gate: Gate<E>,
  e: GateEvent<E>
): { state: Gate<E>; outcome: Outcome<E> } {
  if (e.type !== 'press' && gate.swallowed.has(e.pointer)) {
    const swallowed = new Set(gate.swallowed);
    swallowed.delete(e.pointer);
    return { state: { ...gate, swallowed }, outcome: { kind: 'swallowed' } };
  }
  if (e.type === 'press') {
    if (e.held)
      return {
        state: { ...gate, swallowed: new Set(gate.swallowed).add(e.pointer) },
        outcome: { kind: 'skipped' },
      };
    if (!e.press) return { state: gate, outcome: { kind: 'ignored' } };
    if (guarded(gate.last, e.press, e.at))
      return { state: gate, outcome: { kind: 'guarded', press: e.press } };
    return {
      state: { ...gate, downs: new Map(gate.downs).set(e.pointer, e.press) },
      outcome: { kind: 'down', press: e.press },
    };
  }
  const press = gate.downs.get(e.pointer);
  if (!press) return { state: gate, outcome: { kind: 'none' } };
  const state = { ...gate, downs: without(gate.downs, e.pointer) };
  if (e.type === 'cancel')
    return { state, outcome: { kind: 'cancelled', press } };
  const verdict = landed({ ...press, live: e.live }, e.up);
  const el = verdict === 'down' ? press.el : e.up.el;
  if ((verdict !== 'down' && verdict !== 'redrawn') || el === null)
    return { state, outcome: { kind: 'refused', verdict, press } };
  return {
    state: { ...state, last: { ...press, at: e.at } },
    outcome: { kind: 'fired', el, press },
  };
}

type Act = (e: PointerEvent) => void;

const acts = new WeakMap<Element, Act>();
const hearing = new Set<(name: string | null) => void>();
const owned = new WeakSet<Element>();
const holds = new Set<() => void>();
let gate = openGate<Element>(),
  listening = false;

const step = (e: GateEvent<Element>) => {
  const next = gated(gate, e);
  gate = next.state;
  return next.outcome;
};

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

function swallowed(e: PointerEvent) {
  e.stopPropagation();
  e.preventDefault();
}

function pressed(e: PointerEvent) {
  const el = holds.size > 0 ? null : tappableFrom(e.target);
  const outcome = step({
    type: 'press',
    pointer: e.pointerId,
    held: holds.size > 0,
    press: el && { name: nameIn(el), x: e.clientX, y: e.clientY, el },
    at: now(),
  });
  if (outcome.kind === 'skipped') skipAll(e);
  else if (outcome.kind === 'guarded')
    trace(
      'tap',
      `guarded ${nameOf(el)}: a tap meant for ${gate.last?.name ?? 'what was there'}`
    );
  else if (outcome.kind === 'down') el?.classList.add('down');
}

function lifted(e: PointerEvent) {
  const pressing = gate.downs.get(e.pointerId),
    was = pressing?.el;
  const below = pressing ? under(e.clientX, e.clientY) : null;
  const outcome = step({
    type: 'lift',
    pointer: e.pointerId,
    at: now(),
    live: !!was && was.isConnected && tappableFrom(was) === was,
    up: { name: below && nameIn(below), x: e.clientX, y: e.clientY, el: below },
  });
  if (outcome.kind === 'swallowed') return swallowed(e);
  if (outcome.kind !== 'refused' && outcome.kind !== 'fired') return;
  const pressed = outcome.press.el;
  pressed.classList.remove('down');
  if (outcome.kind === 'refused') {
    trace('tap', `refused ${nameOf(pressed)}: ${outcome.verdict}`, {
      by: Math.round(
        Math.hypot(e.clientX - outcome.press.x, e.clientY - outcome.press.y)
      ),
    });
    return;
  }
  const el = outcome.el,
    act = acts.get(el);
  if (!act) return;
  told(nameIn(el));
  trace(
    'tap',
    `fired ${nameOf(el)}${el !== pressed ? ' (redrawn under the finger)' : ''}`
  );
  act(e);
}

function cancelled(e: PointerEvent) {
  const outcome = step({ type: 'cancel', pointer: e.pointerId });
  if (outcome.kind === 'swallowed') return swallowed(e);
  if (outcome.kind !== 'cancelled') return;
  const down = outcome.press.el;
  down.classList.remove('down');
  trace('tap', `cancelled ${nameOf(down)}`);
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
