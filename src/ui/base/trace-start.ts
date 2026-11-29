import { audit, touches } from './trace-audit.ts';
import { createBook } from './trace-book.ts';
import { windowSize } from './page.ts';
import {
  TRACE,
  begin,
  clear,
  edge,
  mirrorTo,
  save,
  snapshot,
  trace,
  traced,
} from './trace.ts';

export function startTrace(): void {
  if (typeof window === 'undefined') return;
  const asked = new URLSearchParams(location.search);
  let mirrored = false;
  try {
    mirrored =
      asked.has('trace') ||
      asked.has('debug') ||
      localStorage.getItem(TRACE.mirror) === '1';
  } catch {}
  if (!begin(mirrored, windowSize())) return;
  const { open } = createBook();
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
  addEventListener('resize', () => {
    const { w, h } = windowSize();
    edge('life.size', `${w}x${h}`);
  });
  addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 3) open();
    },
    { capture: true, passive: true }
  );
  touches();
  Object.assign(window, {
    portolan: {
      log: (n = 200) => traced().slice(-n).join('\n'),
      audit: () => audit('console'),
      state: () => snapshot(false),
      open,
      clear,
      mirror(on: boolean) {
        mirrorTo(on);
        try {
          localStorage.setItem(TRACE.mirror, on ? '1' : '0');
        } catch {}
      },
    },
  });
}
