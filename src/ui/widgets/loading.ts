import { whenStill } from '../base/still.ts';
import { MOTION } from '../base/tokens.ts';
import { INK, PAPER, WASH, galleon } from '../draw/ink.ts';
import { rhumbs, rose } from '../draw/marks.ts';
import { reflow } from '../base/page.ts';
import { hold, type Clocked } from '../base/hold.ts';

const LOADING = {
  page: { w: 960, h: 640 },
  rose: 126,
  lift: 52,
  galleon: { drop: 170, size: 74 },
  rhumbs: { reach: 1100, opacity: 0.3 },
} as const;

export interface Loading {
  show(on: boolean, instant?: boolean): Promise<void>;
  refused(on: boolean): void;
}

export function createLoading(): Loading {
  const el = document.createElement('div');
  el.style.cssText =
    `position:fixed;inset:0;z-index:20;background:${PAPER};overflow:hidden;` +
    `pointer-events:none;transition:opacity ${MOTION.loading.fade}ms ease`;
  const { page, lift } = LOADING,
    y = -lift;
  el.innerHTML =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-page.w / 2} ${-page.h / 2} ${page.w} ${page.h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" overflow="visible">` +
    rhumbs(0, y, LOADING.rhumbs.reach, LOADING.rhumbs.opacity) +
    `<g class="mark">${rose(0, y, LOADING.rose, 0)}` +
    `${galleon(0, y + LOADING.galleon.drop, LOADING.galleon.size, { hull: WASH.gold })}</g></svg>`;
  const needle = el.querySelector<SVGGElement>('.needle'),
    inked = Array.from(
      el.querySelectorAll<SVGElement>('.mark [stroke]')
    ).filter((p) => p.getAttribute('stroke') === INK.iron);
  const swinging = () =>
    (needle?.getAnimations() ?? []).filter(
      (a) => a.effect?.getComputedTiming().iterations === Infinity
    );
  const swung = (on: boolean, instant: boolean) => {
    if (!needle) return;
    if (on) {
      swinging().forEach((a) => a.cancel());
      needle.style.transition = 'none';
      needle.style.transform = 'rotate(0deg)';
      needle.animate(
        [
          { transform: `rotate(${MOTION.loading.from}deg)` },
          { transform: `rotate(${MOTION.loading.to}deg)` },
        ],
        {
          duration: MOTION.loading.swing,
          iterations: Infinity,
          direction: 'alternate',
          easing: 'ease-in-out',
        }
      );
      return;
    }
    const swings = swinging();
    if (swings.length === 0) return;
    if (!instant) swings.forEach((a) => a.commitStyles());
    swings.forEach((a) => a.cancel());
    reflow(needle);
    needle.style.transition = instant
      ? 'none'
      : `transform ${MOTION.loading.settle}ms ${MOTION.loading.ease}`;
    needle.style.transform = 'rotate(0deg)';
  };
  swung(true, true);
  document.body.append(el);
  const cover = hold<Cover, CoverEvent>(covering, covered, (a, b) => {
    if (a.hidden && !b.hidden) el.hidden = false;
    if (b.shown !== a.shown) swung(b.shown, b.instant);
    if (b.shown !== a.shown || b.instant !== a.instant) {
      el.style.transition = b.instant
        ? 'none'
        : `opacity ${MOTION.loading.fade}ms ${b.shown ? 'ease' : 'ease-in'}`;
      reflow(el);
      el.style.opacity = b.shown ? '1' : '0';
    }
    if (b.hidden && !a.hidden) el.hidden = true;
    if (b.refused !== a.refused)
      for (const p of inked)
        p.setAttribute('stroke', b.refused ? INK.rubric : INK.iron);
  });
  return {
    show: (on: boolean, instant = false): Promise<void> =>
      new Promise((done) => {
        cover.send({ type: 'Show', on, instant });
        whenStill(
          el,
          () => {
            cover.send({ type: 'Still' });
            done();
          },
          { dropped: done }
        );
      }),
    refused: (on: boolean) => cover.send({ type: 'Refused', on }),
  };
}

export type Cover = {
  readonly shown: boolean;
  readonly instant: boolean;
  readonly hidden: boolean;
  readonly refused: boolean;
};

export type CoverEvent =
  | { type: 'Show'; on: boolean; instant: boolean }
  | { type: 'Still' }
  | { type: 'Refused'; on: boolean };

export const covering: Cover = {
  shown: true,
  instant: false,
  hidden: false,
  refused: false,
};

export function covered(s: Cover, e: CoverEvent | Clocked): Cover {
  switch (e.type) {
    case 'Show': {
      const hidden = e.on ? false : s.hidden;
      return s.shown === e.on && s.instant === e.instant && s.hidden === hidden
        ? s
        : { ...s, shown: e.on, instant: e.instant, hidden };
    }
    case 'Still':
      return s.shown || s.hidden ? s : { ...s, hidden: true };
    case 'Refused':
      return s.refused === e.on ? s : { ...s, refused: e.on };
    default:
      return s;
  }
}
