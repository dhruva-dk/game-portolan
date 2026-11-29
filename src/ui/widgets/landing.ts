import { createTicker, type Count } from '../base/count-up.ts';
import { placed } from '../base/page.ts';
import { whenStill } from '../base/still.ts';

const finished = (el: HTMLElement) =>
  el.getAnimations({ subtree: true }).forEach((a) => a.finish());

export function createLanding(body: HTMLElement, leaves: 'tossed' | 'leafed') {
  let node: HTMLElement | null = null,
    done = true;
  const ticker = createTicker(() => node);

  return {
    get node() {
      return node;
    },
    get done() {
      return done;
    },
    land(w: number, h: number, page: Node, counts: Count[]) {
      this.lift();
      body.style.width = `${w}px`;
      body.style.height = `${h}px`;
      const next = placed(body, 0, 0, w, h);
      next.append(page);
      next.classList.add('landed');
      node = next;
      done = false;
      let moving = 2;
      const ended = () => {
        if (--moving === 0 && node === next) done = true;
      };
      ticker.run(counts, ended);
      whenStill(next, ended, { subtree: true });
      return next;
    },
    finish() {
      if (node) finished(node);
      ticker.finish();
      done = true;
    },
    clear() {
      this.finish();
      node?.remove();
      node = null;
    },
    lift() {
      const old = node;
      node = null;
      if (!old) return;
      finished(old);
      old.classList.remove('landed');
      void old.offsetWidth;
      old.classList.add(leaves);
      whenStill(old, () => old.remove(), { subtree: true });
    },
  };
}
