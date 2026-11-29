import { after, drop, frame } from './clock.ts';

export const TRACE = {
  most: 4000,
  key: 'portolan.trace',
  mirror: 'portolan.trace.mirror',
  saveMs: 2000,
  deadMs: 350,
  tap: 8,
  edge: 4,
  shown: 600,
} as const;

const lines: string[] = [];
const watchers = new Map<string, { read: () => unknown; often: boolean }>();
const edges = new Map<string, string>();
const t0 = performance.now();

export const traceTime = () => performance.now() - t0;
let mirror = false,
  started = false,
  saving = 0,
  fired = 0;

const rounded = (_key: string, value: unknown) =>
  typeof value === 'number' && !Number.isInteger(value)
    ? Math.round(value * 10) / 10
    : value;

export function compact(data: unknown): string {
  try {
    return JSON.stringify(data, rounded) ?? String(data);
  } catch {
    return String(data);
  }
}

export function trace(channel: string, event: string, data?: unknown): void {
  const line =
    `+${Math.round(traceTime())} f${frame()} [${channel}] ${event}` +
    (data === undefined ? '' : ` ${compact(data)}`);
  lines.push(line);
  if (lines.length > TRACE.most) lines.splice(0, lines.length - TRACE.most);
  if (mirror) console.info(line);
  if (channel === 'tap' && /^(fired|guarded|skipped|refused)/.test(event))
    fired++;
  if (started && saving === 0) saving = after(TRACE.saveMs, save);
}

export const traced = (): readonly string[] => lines;

export function edge(key: string, value: unknown, data?: unknown): void {
  const now = compact(value),
    was = edges.get(key);
  if (was === now) return;
  edges.set(key, now);
  trace('edge', `${key} ${was ?? '-'} → ${now}`, data);
}

const hooks: Record<string, unknown> = {};

export function expose(name: string, hook: (...args: never[]) => unknown) {
  hooks[name] = hook;
}

export function watch(name: string, read: () => unknown, often = false) {
  watchers.set(name, { read, often });
}

export function snapshot(often: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, w] of watchers)
    if (!often || w.often)
      try {
        out[name] = w.read();
      } catch (e) {
        out[name] = `threw ${String(e)}`;
      }
  return out;
}

export const isElement = (target: unknown): target is Element =>
  typeof Element !== 'undefined' && target instanceof Element;

export function nameOf(target: unknown, own = false): string {
  if (!isElement(target))
    return target === null || target === undefined ? 'none' : 'window';
  const ui = target.closest('[data-ui]')?.getAttribute('data-ui'),
    tap = target.closest('[data-tap]')?.getAttribute('data-tap');
  const id = target.id ? `#${target.id}` : '',
    kinds = (target.getAttribute('class') ?? '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 3)
      .map((c) => `.${c}`)
      .join(''),
    self = `${target.tagName.toLowerCase()}${id}${kinds}`;
  if (!ui && !tap) return self;
  const named =
    target.hasAttribute('data-ui') || target.hasAttribute('data-tap');
  return `${ui ?? ''}${tap ? `@${tap}` : ''}${own && !named ? `/${self}` : ''}`;
}

function load(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(TRACE.key) ?? '[]');
    return Array.isArray(kept)
      ? kept.filter((l): l is string => typeof l === 'string')
      : [];
  } catch {
    return [];
  }
}

export function save() {
  drop(saving);
  saving = 0;
  try {
    localStorage.setItem(TRACE.key, JSON.stringify(lines));
  } catch {}
}

export function clear() {
  lines.length = 0;
  save();
}

export const firedSoFar = () => fired;

export function mirrorTo(on: boolean) {
  mirror = on;
}

export function begin(mirrored: boolean): boolean {
  if (started || typeof window === 'undefined') return false;
  started = true;
  mirror = mirrored;
  lines.unshift(...load());
  trace('life', 'boot', {
    at: new Date().toISOString(),
    query: location.search,
    w: innerWidth,
    h: innerHeight,
    dpr: devicePixelRatio,
    agent: navigator.userAgent,
  });
  return true;
}

export const hooked = () => hooks;
