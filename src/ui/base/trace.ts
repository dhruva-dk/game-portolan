// A ring of what the UI did and why, kept across reloads, for finding touch
// and screen bugs on a device. Nothing touches the DOM until startTrace(),
// so the module is safe to import from node tests.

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
const pending = new Map<number, string>();
const edges = new Map<string, string>();
const t0 = performance.now();
let frame = 0,
  mirror = false,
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
    `+${Math.round(performance.now() - t0)} f${frame} [${channel}] ${event}` +
    (data === undefined ? '' : ` ${compact(data)}`);
  lines.push(line);
  if (lines.length > TRACE.most) lines.splice(0, lines.length - TRACE.most);
  if (mirror) console.info(line);
  if (channel === 'tap' && /^(fired|guarded|skipped|refused)/.test(event))
    fired++;
  if (started && saving === 0) saving = window.setTimeout(save, TRACE.saveMs);
}

export const traced = (): readonly string[] => lines;

// Logs only when the value differs from the last one logged under the key,
// so per-frame state can be watched without a line every frame.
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

export function tick(): void {
  frame++;
}

// A named reader of some state: `often` ones ride on every touch line,
// the rest only on audits.
export function watch(name: string, read: () => unknown, often = false) {
  watchers.set(name, { read, often });
}

function snapshot(often: boolean): Record<string, unknown> {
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

export function later(name: string, ms: number, act: () => void): number {
  const id = window.setTimeout(() => {
    pending.delete(id);
    trace('timer', `fire ${name}`);
    act();
  }, ms);
  pending.set(id, name);
  trace('timer', `set ${name}`, { ms: Math.round(ms) });
  return id;
}

export function cancel(id: number | undefined, by?: string): void {
  if (id === undefined) return;
  window.clearTimeout(id);
  const name = pending.get(id);
  if (name === undefined) return;
  pending.delete(id);
  trace('timer', `clear ${name}`, by === undefined ? undefined : { by });
}

const isElement = (target: unknown): target is Element =>
  typeof Element !== 'undefined' && target instanceof Element;

// "team@deal-driver": the screen, then the tap target; else tag#id.class.
// With `own`, an element that is neither also names itself: "deal/div.piece.bottom".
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

const hiddenUp = (el: Element) => el.closest('[hidden], [inert]') !== null;

const inside = (r: DOMRect, x: number, y: number, by = 0) =>
  r.width > 2 * by &&
  x >= r.left + by &&
  x <= r.right - by &&
  y >= r.top + by &&
  y <= r.bottom - by;

const clippedAt = (el: Element, x: number, y: number) =>
  [...ancestors(el)].some(
    (a) =>
      a !== el &&
      getComputedStyle(a).overflow !== 'visible' &&
      !inside(a.getBoundingClientRect(), x, y)
  );

function why(el: Element) {
  const style = getComputedStyle(el),
    blocked = [...ancestors(el)].find(
      (a) => a instanceof HTMLElement && a.style.pointerEvents === 'none'
    );
  return {
    tap: nameOf(el),
    pe: style.pointerEvents,
    gone: el.closest('.gone') !== null,
    blockedBy: blocked ? nameOf(blocked) : null,
    opacity: style.opacity,
  };
}

function* ancestors(el: Element) {
  for (let at: Element | null = el; at; at = at.parentElement) yield at;
}

const targetsAt = (x: number, y: number) =>
  Array.from(document.querySelectorAll('.ui [data-tap]')).filter((el) => {
    if (hiddenUp(el)) return false;
    return (
      inside(el.getBoundingClientRect(), x, y, TRACE.edge) &&
      !clippedAt(el, x, y)
    );
  });

// What is shown, what catches the whole screen, what is switched off, and
// which visible tap targets something else covers.
function audit(reason: string): void {
  if (typeof document === 'undefined') return;
  const layer = document.querySelector('.ui');
  const screens = layer
    ? Array.from(layer.children).flatMap((el) =>
        el instanceof HTMLElement && !el.hidden
          ? [
              {
                ui: nameOf(el),
                gone: el.classList.contains('gone'),
                press: el.classList.contains('press'),
                opacity: el.style.opacity || '',
              },
            ]
          : []
      )
    : [];
  const catchers = Array.from(
    document.querySelectorAll('.ui .screen.press:not(.gone)')
  ).flatMap((el) => (hiddenUp(el) ? [] : [nameOf(el)]));
  const off = Array.from(
    document.querySelectorAll('.ui [style*="pointer-events"]')
  )
    .filter(
      (el) =>
        el instanceof HTMLElement &&
        el.style.pointerEvents === 'none' &&
        !hiddenUp(el) &&
        el.querySelector('[data-tap]') !== null
    )
    .map((el) => nameOf(el, true));
  const covered = Array.from(
    document.querySelectorAll('.ui [data-tap]')
  ).flatMap((el) => {
    if (hiddenUp(el) || el.closest('.gone')) return [];
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return [];
    const hit = document.elementFromPoint(
      r.left + r.width / 2,
      r.top + r.height / 2
    );
    return hit && (hit === el || el.contains(hit))
      ? []
      : [{ tap: nameOf(el), by: nameOf(hit) }];
  });
  trace('audit', reason, {
    screens,
    catchers,
    off,
    covered,
    timers: [...pending.values()],
    state: snapshot(false),
  });
}

type Press = {
  x: number;
  y: number;
  at: number;
  el: Element | null;
  name: string;
  fired: number;
  under: Element[];
};

function touches() {
  const presses = new Map<number, Press>();
  const spot = (e: PointerEvent) => ({
    id: e.pointerId,
    kind: e.pointerType,
    x: Math.round(e.clientX),
    y: Math.round(e.clientY),
  });
  addEventListener(
    'pointerdown',
    (e) => {
      const el = isElement(e.target) ? e.target : null,
        name = nameOf(el);
      presses.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        at: performance.now(),
        el,
        name,
        fired,
        under: el?.closest('[data-tap]') ? [] : targetsAt(e.clientX, e.clientY),
      });
      const under = document.elementFromPoint(e.clientX, e.clientY);
      trace('touch', `down ${name}`, {
        ...spot(e),
        ...(under !== el && { under: nameOf(under) }),
        ...snapshot(true),
      });
    },
    true
  );
  addEventListener(
    'pointerup',
    (e) => {
      const p = presses.get(e.pointerId);
      presses.delete(e.pointerId);
      const moved = p ? Math.hypot(e.clientX - p.x, e.clientY - p.y) : -1;
      trace('touch', `up ${nameOf(e.target)}`, {
        ...spot(e),
        ms: p ? Math.round(performance.now() - p.at) : null,
        moved: Math.round(moved),
      });
      if (!p) return;
      const detached = p.el !== null && !p.el.isConnected;
      if (detached) trace('touch', `${p.name} was redrawn during the press`);
      if (moved > TRACE.tap) return;
      const tapped = p.el?.closest('[data-tap]') ?? null;
      if (!tapped) {
        const missed = targetsAt(e.clientX, e.clientY).filter((t) =>
          p.under.includes(t)
        );
        if (missed.length > 0) {
          trace(
            'touch',
            `MISSED ${missed.map((el) => nameOf(el, true)).join(' ')} under the finger; it hit ${p.name}`,
            missed.map(why)
          );
          audit('missed tap');
        }
        return;
      }
      window.setTimeout(() => {
        if (fired !== p.fired) return;
        trace(
          'touch',
          `DEAD ${p.name}: pressed and lifted, nothing fired${detached ? '; DETACHED: it was removed during the press' : ''}`
        );
        audit('dead tap');
      }, TRACE.deadMs);
    },
    true
  );
  for (const kind of ['pointercancel', 'lostpointercapture'] as const)
    addEventListener(
      kind,
      (e) => {
        if (kind === 'pointercancel') presses.delete(e.pointerId);
        trace('touch', `${kind} ${nameOf(e.target)}`, spot(e));
      },
      true
    );
  for (const kind of ['touchstart', 'touchend', 'touchcancel'] as const)
    addEventListener(
      kind,
      (e) =>
        trace('touch', `${kind} ${nameOf(e.target)}`, {
          fingers: e.touches.length,
          changed: e.changedTouches.length,
        }),
      { capture: true, passive: true }
    );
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

function save() {
  window.clearTimeout(saving);
  saving = 0;
  try {
    localStorage.setItem(TRACE.key, JSON.stringify(lines));
  } catch {}
}

function clear() {
  lines.length = 0;
  save();
}

async function copy(text: string, area?: HTMLTextAreaElement) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!area) return false;
    area.focus();
    area.select();
    return document.execCommand('copy');
  }
}

let book: HTMLDivElement | null = null;

// The log on the device: a three-finger tap opens it over everything.
function open() {
  if (book) return;
  trace('life', 'log opened');
  save();
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;' +
    'background:rgba(16,18,22,.94);color:#e8e4da;font:11px/1.35 ui-monospace,Menlo,monospace;' +
    'padding:max(env(safe-area-inset-top),10px) 10px max(env(safe-area-inset-bottom),10px);' +
    'touch-action:auto;user-select:text;-webkit-user-select:text';
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap';
  const area = document.createElement('textarea');
  area.readOnly = true;
  area.style.cssText =
    'flex:1;width:100%;background:#0b0c0e;color:inherit;font:inherit;border:0;padding:6px;white-space:pre';
  const fill = () => {
    area.value = lines.slice(-TRACE.shown).join('\n');
    area.scrollTop = area.scrollHeight;
  };
  const button = (label: string, act: (b: HTMLButtonElement) => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText =
      'font:600 13px system-ui;padding:8px 12px;border-radius:6px;border:0;background:#e8e4da;color:#111';
    b.addEventListener('click', () => act(b));
    bar.append(b);
  };
  button('Copy all', (b) => {
    void copy(lines.join('\n'), area).then((ok) => {
      b.textContent = ok ? 'Copied' : 'Select + copy';
    });
  });
  button('Audit now', () => {
    close();
    audit('asked');
    open();
  });
  button('Clear', () => {
    clear();
    fill();
  });
  button('Close', () => close());
  const count = document.createElement('span');
  count.style.cssText = 'align-self:center;opacity:.7';
  count.textContent = `${lines.length} lines (last ${TRACE.shown} shown)`;
  bar.append(count);
  el.append(bar, area);
  for (const kind of ['pointerdown', 'pointerup', 'touchstart'] as const)
    el.addEventListener(kind, (e) => e.stopPropagation());
  document.body.append(el);
  book = el;
  fill();
}

function close() {
  book?.remove();
  book = null;
}

export function startTrace(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const asked = new URLSearchParams(location.search);
  try {
    mirror =
      asked.has('trace') ||
      asked.has('debug') ||
      localStorage.getItem(TRACE.mirror) === '1';
  } catch {}
  lines.unshift(...load());
  trace('life', 'boot', {
    at: new Date().toISOString(),
    query: location.search,
    w: innerWidth,
    h: innerHeight,
    dpr: devicePixelRatio,
    agent: navigator.userAgent,
  });
  addEventListener('pagehide', () => {
    trace('life', 'pagehide');
    save();
  });
  document.addEventListener('visibilitychange', () => {
    trace('life', document.hidden ? 'hidden' : 'visible');
    if (document.hidden) save();
  });
  addEventListener('error', (e) =>
    trace('life', 'ERROR', {
      message: e.message,
      at: `${e.filename}:${e.lineno}:${e.colno}`,
    })
  );
  addEventListener('unhandledrejection', (e) =>
    trace('life', 'REJECTION', { reason: String(e.reason) })
  );
  addEventListener('resize', () =>
    edge('life.size', `${innerWidth}x${innerHeight}`)
  );
  addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 3) open();
    },
    { capture: true, passive: true }
  );
  touches();
  Object.assign(window, {
    portolan: Object.assign(hooks, {
      log: (n = 200) => lines.slice(-n).join('\n'),
      audit: () => audit('console'),
      state: () => snapshot(false),
      open,
      clear,
      mirror(on: boolean) {
        mirror = on;
        try {
          localStorage.setItem(TRACE.mirror, on ? '1' : '0');
        } catch {}
      },
    }),
  });
}
