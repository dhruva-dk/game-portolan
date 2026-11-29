import { audit } from './trace-audit.ts';
import { TRACE, clear, save, trace, traced } from './trace.ts';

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

export function createBook() {
  let book: HTMLDivElement | null = null;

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
      area.value = traced().slice(-TRACE.shown).join('\n');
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
      void copy(traced().join('\n'), area).then((ok) => {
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
    count.textContent = `${traced().length} lines (last ${TRACE.shown} shown)`;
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

  return { open };
}
