import { createTicker, type Count } from '../base/count-up.ts';
import { placed } from '../base/page.ts';
import { whenStill } from '../base/still.ts';
import { cancel, later } from '../base/timers.ts';

const finished = (el: HTMLElement) =>
  el.getAnimations({ subtree: true }).forEach((a) => a.finish());

export function createLanding(body: HTMLElement, leaves: 'tossed' | 'leafed') {
  let node: HTMLElement | null = null,
    done = true,
    resting: number | undefined;
  const ticker = createTicker(() => node);
  const rested = (by: string) => {
    cancel(resting, by);
    resting = undefined;
  };

  return {
    get node() {
      return node;
    },
    get done() {
      return done;
    },
    land(w: number, h: number, page: Node, counts: Count[], rest: number) {
      this.lift();
      body.style.width = `${w}px`;
      body.style.height = `${h}px`;
      const next = placed(body, 0, 0, w, h);
      next.append(page);
      next.classList.add('landed');
      node = next;
      done = false;
      let moving = 3;
      const ended = () => {
        if (--moving === 0 && node === next) done = true;
      };
      ticker.run(counts, ended);
      whenStill(next, ended, { subtree: true });
      resting = later('landed rest', rest, () => {
        resting = undefined;
        ended();
      });
      return next;
    },
    finish() {
      if (node) finished(node);
      ticker.finish();
      rested('finish');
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
      rested('lift');
      if (!old) return;
      finished(old);
      old.classList.remove('landed');
      void old.offsetWidth;
      old.classList.add(leaves);
      whenStill(old, () => old.remove(), { subtree: true });
    },
  };
}
