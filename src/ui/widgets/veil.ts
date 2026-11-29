import { FADE } from '../base/tokens.ts';
import { fade, reflow, uiLayer } from '../base/page.ts';
import { hold, type Clocked } from '../base/hold.ts';

export interface Covered {
  readonly act: () => void;
  readonly picture: HTMLCanvasElement;
}

export interface Veiling {
  readonly waiting: (() => void) | null;
  readonly held: Covered | null;
}

export type VeilEvent =
  | { readonly type: 'Cover'; readonly act: () => void }
  | { readonly type: 'Hold'; readonly picture: HTMLCanvasElement };

export const unveiled: Veiling = { waiting: null, held: null };

export function veiled(s: Veiling, e: VeilEvent | Clocked): Veiling {
  switch (e.type) {
    case 'Cover':
      return { ...s, waiting: e.act };
    case 'Hold':
      return s.waiting
        ? { waiting: null, held: { act: s.waiting, picture: e.picture } }
        : s;
    default:
      return s;
  }
}

export interface Veil {
  cover(act: () => void): void;
  readonly waiting: boolean;
  hold(picture: HTMLCanvasElement): void;
}

export function createVeil(): Veil {
  const el = document.createElement('canvas');
  el.className = 'screen';
  el.style.cssText = 'width:100%;height:100%';
  el.hidden = true;
  uiLayer().prepend(el);
  const kept = hold<Veiling, VeilEvent>(unveiled, veiled, (was, s) => {
    const shown = s.held;
    if (!shown || shown === was.held) return;
    [el.width, el.height] = [shown.picture.width, shown.picture.height];
    el.getContext('2d')!.drawImage(shown.picture, 0, 0);
    el.style.transition = 'none';
    el.style.opacity = '1';
    el.hidden = false;
    el.classList.remove('gone');
    shown.act();
    reflow(el);
    fade(el, false, FADE + 80);
  });
  return {
    cover: (act) => kept.send({ type: 'Cover', act }),
    get waiting() {
      return kept.state.waiting !== null;
    },
    hold: (picture) => kept.send({ type: 'Hold', picture }),
  };
}
