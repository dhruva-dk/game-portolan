import { audit, touches } from './trace-audit.ts';
import { createBook } from './trace-book.ts';
import {
  TRACE,
  begin,
  clear,
  edge,
  hooked,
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
  if (!begin(mirrored)) return;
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
    portolan: Object.assign(hooked(), {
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
    }),
  });
}
