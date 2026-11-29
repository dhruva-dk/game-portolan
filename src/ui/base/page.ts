import { DEFS, cssInks, svgNode } from '../draw/ink.ts';
import { FADE } from './tokens.ts';
import { whenStill } from './still.ts';
import { STYLE } from './style.ts';
import { nameOf, trace } from './trace.ts';

const DRAWN = { h: 440 } as const;
const LEAST = 680;

const size = (width: number, height: number) =>
  Math.min(height / DRAWN.h, width / LEAST);

type Viewport = {
  readonly w: number;
  readonly h: number;
  readonly k: number;
  readonly dpr: number;
};

let current: Viewport = { w: 0, h: 0, k: 1, dpr: 1 };

export const viewport = (): Viewport => current;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function show(el: HTMLElement, on: boolean) {
  if (el.hidden === on) el.hidden = !on;
}

export function fade(
  el: HTMLElement,
  on: boolean,
  ms = FADE,
  settled?: () => void
) {
  const name = nameOf(el, true);
  el.inert = !on;
  if (on === (!el.hidden && !el.classList.contains('gone'))) {
    trace(
      'show',
      `fade ${on ? 'on' : 'off'} ${name} skipped: already ${on ? 'shown' : 'gone'}`
    );
    settled?.();
    return;
  }
  trace('show', `fade ${on ? 'on' : 'off'} ${name}`, { hidden: el.hidden, ms });
  el.style.transition = `opacity ${ms}ms ease`;
  if (on) {
    el.classList.remove('gone');
    if (el.hidden) {
      el.style.opacity = '0';
      el.hidden = false;
      reflow(el);
    }
    el.style.opacity = '1';
  } else {
    el.classList.add('gone');
    el.style.opacity = '0';
  }
  whenStill(el, () => {
    if (!on) {
      el.hidden = true;
      trace('show', `faded off ${name}`);
    }
    settled?.();
  });
}

export function reflow(el: Element | null | undefined) {
  void el?.getBoundingClientRect();
}

export const boxOf = (el: Element): DOMRect => el.getBoundingClientRect();

export const windowSize = () => ({ w: innerWidth, h: innerHeight });

const resizes = new Set<() => void>();

export function onResize(fn: () => void): () => void {
  resizes.add(fn);
  return () => resizes.delete(fn);
}

let layer: HTMLElement | null = null;
export function uiLayer(): HTMLElement {
  if (layer) return layer;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);
  for (const [name, value] of cssInks)
    document.documentElement.style.setProperty(name, value);
  const defs = svgNode(0, 0, DEFS);
  defs.style.position = 'absolute';
  const el = document.createElement('div');
  el.className = 'ui';
  el.append(defs);
  document.body.appendChild(el);
  layer = el;
  const resized = () => {
    const typing = document.activeElement instanceof HTMLInputElement;
    if (typing && innerWidth === current.w && innerHeight < current.h) return;
    current = {
      w: innerWidth,
      h: innerHeight,
      k: size(innerWidth, innerHeight),
      dpr: devicePixelRatio,
    };
    el.style.setProperty('--k', current.k.toFixed(4));
    for (const fn of resizes) fn();
  };
  resized();
  addEventListener('resize', resized);
  return el;
}

let probe: HTMLElement | null = null;
export function insets(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:absolute;visibility:hidden;padding:var(--safe-top, env(safe-area-inset-top)) ' +
      'var(--safe-right, env(safe-area-inset-right)) var(--safe-bottom, env(safe-area-inset-bottom)) var(--safe-left, env(safe-area-inset-left))';
    uiLayer().appendChild(probe);
  }
  const s = getComputedStyle(probe),
    px = (v: string) => parseFloat(v) || 0;
  return {
    top: px(s.paddingTop),
    right: px(s.paddingRight),
    bottom: px(s.paddingBottom),
    left: px(s.paddingLeft),
  };
}

export function screen(press = false): HTMLDivElement {
  const el = document.createElement('div');
  el.className = press ? 'screen press' : 'screen';
  el.hidden = true;
  uiLayer().appendChild(el);
  return el;
}

export function piece(
  parent: HTMLElement,
  place: string,
  press = false,
  sized = false
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = `piece ${place}${press ? ' press' : ''}${sized ? ' sized' : ''}`;
  const has = (c: string) => place.split(' ').includes(c);
  if (sized)
    el.style.transformOrigin = `${has('left') ? '0' : has('right') ? '100%' : '50%'} ${has('top') ? '0' : has('bottom') ? '100%' : '50%'}`;
  parent.appendChild(el);
  return el;
}

export function placed(
  parent: HTMLElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  parent.append(el);
  return el;
}
