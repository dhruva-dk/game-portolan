import type { Page } from 'playwright';
import { random } from '../src/world/random.ts';

const SPARED = /^(sail|new-career|start|roll|seed)$/;

const SIZES = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 1366, height: 1024 },
  { width: 1024, height: 700 },
] as const;

type Spot = { name: string; x: number; y: number };

const tappables = (page: Page): Promise<Spot[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-tap]')).flatMap((el) => {
      if (el.closest('[hidden], .gone, [inert]')) return [];
      const r = el.getBoundingClientRect();
      if (r.width === 0) return [];
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2,
        hit = document.elementFromPoint(x, y);
      if (!hit || !(el === hit || el.contains(hit))) return [];
      return [{ name: el.getAttribute('data-tap') ?? '', x, y }];
    })
  );

const spared = (page: Page, at: { x: number; y: number }) =>
  page.evaluate(
    ({ at, names }) =>
      new RegExp(names).test(
        document
          .elementFromPoint(at.x, at.y)
          ?.closest('[data-tap]')
          ?.getAttribute('data-tap') ?? ''
      ),
    { at, names: SPARED.source }
  );

async function touch(
  page: Page,
  points: { x: number; y: number }[],
  hold: number
) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: points.map((p, id) => ({ ...p, id })),
  });
  if (hold > 0) await page.waitForTimeout(hold);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await cdp.detach();
}

export type Monkey = {
  seed: number;
  moves: number;
  checked(when: string): Promise<void>;
  log(move: string): void;
};

export async function monkey(page: Page, m: Monkey) {
  const next = random(m.seed),
    pick = <T>(of: readonly T[]): T | undefined =>
      of[Math.floor(next() * of.length)];
  for (let i = 0; i < m.moves; i++) {
    const spots = (await tappables(page)).filter((s) => !SPARED.test(s.name));
    const spot = pick(spots),
      view = page.viewportSize() ?? SIZES[0],
      point = { x: next() * view.width, y: next() * view.height },
      anywhere = (await spared(page, point)) ? null : point;
    const roll = next();
    let move: string;
    if (roll < 0.55 && spot) {
      move = `tap ${spot.name}`;
      await touch(page, [spot], 0);
      await page.waitForTimeout(Math.floor(next() * 500));
    } else if (roll < 0.65 && anywhere) {
      move = `tap at ${Math.round(anywhere.x)},${Math.round(anywhere.y)}`;
      await touch(page, [anywhere], 0);
      await page.waitForTimeout(Math.floor(next() * 300));
    } else if (roll < 0.77 && spot) {
      const times = 2 + Math.floor(next() * 5),
        gap = 20 + Math.floor(next() * 120);
      move = `burst of ${times} on ${spot.name}, ${gap} ms apart`;
      for (let k = 0; k < times; k++) {
        const here = (await tappables(page)).find(
          (s) => Math.hypot(s.x - spot.x, s.y - spot.y) < 4
        );
        if (here && SPARED.test(here.name)) break;
        await touch(page, [spot], 0);
        await page.waitForTimeout(gap);
      }
    } else if (roll < 0.87 && spot) {
      const hold = 200 + Math.floor(next() * 1300);
      move = `press ${spot.name} for ${hold} ms`;
      await touch(page, [spot], hold);
    } else if (roll < 0.95 && spot) {
      const other = pick(spots) ?? spot;
      move = `two fingers on ${spot.name} and ${other.name}`;
      await touch(page, [spot, other], Math.floor(next() * 200));
    } else {
      const size = pick(SIZES) ?? SIZES[0];
      move = `resize to ${size.width}x${size.height}`;
      await page.setViewportSize(size);
      await page.waitForTimeout(300);
    }
    m.log(move);
    await m.checked(`after move ${i + 1}: ${move}`);
  }
  await page.setViewportSize(SIZES[0]);
}

export const lobbySignature = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const lobby = document.querySelector('[data-ui="lobby"]');
    if (!lobby) return 'no lobby';
    const round = (n: number) => Math.round(n / 2) * 2;
    const screens = Array.from(document.querySelectorAll('[data-ui]'))
      .filter(
        (el) =>
          el instanceof HTMLElement &&
          !el.hidden &&
          !el.classList.contains('gone')
      )
      .map((el) => el.getAttribute('data-ui'))
      .sort();
    const taps = Array.from(lobby.querySelectorAll('[data-tap]'))
      .filter((el) => !el.closest('[hidden], .gone, [inert]'))
      .map((el) => {
        const r = el.getBoundingClientRect(),
          hit = document.elementFromPoint(
            r.left + r.width / 2,
            r.top + r.height / 2
          );
        return `${el.getAttribute('data-tap')} ${round(r.left)},${round(r.top)} ${round(r.width)}x${round(r.height)}${hit && el.contains(hit) ? '' : ' covered'}`;
      })
      .sort();
    const disc = lobby.querySelector('#orb')?.getBoundingClientRect(),
      orb = lobby.querySelector('canvas')?.getBoundingClientRect();
    return JSON.stringify(
      {
        screens,
        taps,
        words: (lobby.textContent ?? '').replace(/\s+/g, ' ').trim(),
        orb:
          disc && orb
            ? [
                round(orb.left - disc.left),
                round(orb.top - disc.top),
                round(orb.width - disc.width),
              ]
            : null,
      },
      null,
      1
    );
  });

export const visibleScreens = (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() =>
    Object.fromEntries(
      Array.from(document.querySelectorAll<HTMLElement>('[data-ui]')).map(
        (el) => [
          el.getAttribute('data-ui') ?? '',
          el.hidden || el.classList.contains('gone')
            ? 'hidden'
            : el.inert
              ? 'inert'
              : 'shown',
        ]
      )
    )
  );

export const careerOf = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const hooks: unknown = Reflect.get(window, 'portolan'),
      career: unknown =
        typeof hooks === 'object' && hooks
          ? Reflect.get(hooks, 'career')
          : null;
    if (typeof career !== 'function') return null;
    const saved: unknown = career();
    return typeof saved === 'string' ? saved : null;
  });

export const keep = (page: Page, career: string) =>
  page.evaluate(
    (saved) =>
      new Promise<void>((done, failed) => {
        const open = indexedDB.open('portolan', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('saves');
        open.onerror = () => failed(open.error);
        open.onsuccess = () => {
          const t = open.result.transaction('saves', 'readwrite');
          t.objectStore('saves').put(saved, 'career');
          t.objectStore('saves').put(saved, 'career.bak');
          t.oncomplete = () => {
            open.result.close();
            done();
          };
          t.onerror = () => failed(t.error);
        };
      }),
    career
  );
