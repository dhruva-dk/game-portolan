import { writeFile } from 'node:fs/promises';
import { chromium, type Page } from 'playwright';
import { createServer } from 'vite';
import {
  careerOf,
  keep,
  lobbySignature,
  monkey,
  visibleScreens,
} from './monkey.ts';
import { loadCareer, memoryStore } from '../src/app/save.ts';
import { UNCLE, linesOf, type Line } from '../src/career/uncle.ts';
import { lobbyView } from '../src/career/views/lobby.ts';
import { dealView } from '../src/career/views/deal.ts';
import { sponsorsView } from '../src/career/views/sponsors.ts';
import { moneyView, resultView } from '../src/career/views/result.ts';
import { offseasonPages } from '../src/career/views/offseason.ts';
import type { CareerState } from '../src/career/state.ts';
import { MOTION } from '../src/ui/base/house.ts';

// Taps through the lobby on a touch screen, the way a player would, and checks
// after every step that the screens open are the ones expected. A flow fails
// too if its trace shows a dead, missed or lost tap, a world that broke a
// rule, or an error. `npm run flows`, or `npm run flows -- <name>` for one.

const VIEW = { width: 1180, height: 820 } as const;
const MONKEY = Number(process.env.MONKEY ?? 90),
  SEEDS = (process.env.MONKEY_SEEDS ?? '1,2,3').split(',').map(Number);
const navOfStep = (s: Steps) => navOf(s.page);

async function careerIn(s: Steps): Promise<CareerState | null> {
  const saved = await careerOf(s.page),
    career =
      saved === null ? null : await loadCareer(memoryStore({ career: saved }));
  if (career === null) s.fail('no career');
  return career;
}

async function lobbyLines(s: Steps): Promise<Line[]> {
  const career = await careerIn(s);
  return career ? linesOf('lobby', lobbyView(career)) : [];
}

async function talkedThrough(s: Steps): Promise<string[]> {
  const said: string[] = [],
    up = '[data-tap="bubble"]:not(.folding)';
  for (let quiet = 0; quiet < 3; ) {
    const key = await s.page
      .$eval(up, (el) => {
        const r = el.getBoundingClientRect(),
          inside =
            r.left >= 0 &&
            r.top >= 0 &&
            r.right <= innerWidth &&
            r.bottom <= innerHeight;
        return el instanceof HTMLElement
          ? `${el.dataset.said}${inside ? '' : ' out'}`
          : '';
      })
      .catch(() => null);
    if (key?.endsWith(' out'))
      s.fail(`uncle's ${key} bubble leaves the screen`);
    if (key) {
      quiet = 0;
      said.push(key);
      await s.tap(up, 300);
    } else {
      quiet++;
      await s.wait(400);
    }
  }
  return said;
}

async function driverAt(s: Steps, i: number): Promise<number> {
  const saved = await careerOf(s.page),
    career =
      saved === null ? null : await loadCareer(memoryStore({ career: saved }));
  const person = career
    ? dealView(career, 'driver').candidates[i]?.card.person
    : undefined;
  if (person === undefined) s.fail(`no driver candidate ${i}`);
  return person ?? -1;
}
const address = (flow: Flow) =>
  `?debug&screen=${flow.start ?? 'lobby'}&seed=test&races=${flow.races ?? 1}` +
  (flow.start === 'sunk' ? '&ships=4&bubble=sunk' : '');

const server = await createServer({
  logLevel: 'error',
  server: { port: 5199, strictPort: false },
});
await server.listen();
const url = server.resolvedUrls?.local[0] ?? 'http://localhost:5199/';
const browser = await chromium.launch({
  args: [
    '--enable-unsafe-webgpu',
    '--use-angle=metal',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
  ],
});

type Nav = {
  stack: string[];
  top: Record<string, unknown> | null;
  flow: string | null;
};

// The lobby's navigation as the trace watches it.
const navOf = (page: Page): Promise<Nav> =>
  page.evaluate(() => {
    const hook: unknown = Reflect.get(window, 'portolan');
    const state =
      typeof hook === 'object' &&
      hook !== null &&
      'state' in hook &&
      typeof hook.state === 'function'
        ? hook.state()
        : null;
    const nav: unknown = Reflect.get(state ?? {}, 'nav');
    const stack: unknown = Reflect.get(nav ?? {}, 'stack');
    const frames = Array.isArray(stack) ? stack : [];
    const top: unknown = frames.at(-1) ?? null;
    const flow: unknown = Reflect.get(nav ?? {}, 'flow');
    return {
      flow:
        typeof flow === 'object' && flow !== null
          ? String(Reflect.get(flow, 'screen'))
          : null,
      stack: frames.map((f: unknown) => String(Reflect.get(f ?? {}, 'screen'))),
      top: typeof top === 'object' && top !== null ? { ...top } : null,
    };
  });

const traceOf = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const hook: unknown = Reflect.get(window, 'portolan');
    if (
      typeof hook === 'object' &&
      hook !== null &&
      'log' in hook &&
      typeof hook.log === 'function'
    ) {
      const text: unknown = hook.log(4000);
      return typeof text === 'string' ? text.split('\n') : [];
    }
    return [];
  });

const clearTrace = (page: Page) =>
  page.evaluate(() => {
    const hook: unknown = Reflect.get(window, 'portolan');
    if (
      typeof hook === 'object' &&
      hook !== null &&
      'clear' in hook &&
      typeof hook.clear === 'function'
    )
      hook.clear();
  });

// The center of the first element matching that a tap there would reach,
// waiting up to 4 s for one.
async function centerOf(page: Page, selector: string) {
  const handle = await page.waitForFunction(
    (s) => {
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect();
        if (el.closest('[hidden], .gone') || r.width === 0) return false;
        // Only what a finger at its middle would reach, not what is clipped.
        const hit = document.elementFromPoint(
          r.left + r.width / 2,
          r.top + r.height / 2
        );
        return hit !== null && (el === hit || el.contains(hit));
      };
      const el = Array.from(document.querySelectorAll(s)).find(shown);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    selector,
    { timeout: 4000 }
  );
  const at: unknown = await handle.jsonValue();
  if (
    typeof at !== 'object' ||
    at === null ||
    !('x' in at) ||
    !('y' in at) ||
    typeof at.x !== 'number' ||
    typeof at.y !== 'number'
  )
    throw new Error(`nothing shown for ${selector}`);
  return { x: at.x, y: at.y };
}

const churnOf = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const layer = document.querySelector('.ui'),
      hooks: unknown = Reflect.get(window, 'portolan'),
      redraw: unknown =
        typeof hooks === 'object' && hooks
          ? Reflect.get(hooks, 'redraw')
          : null;
    if (!layer || typeof redraw !== 'function') return ['no redraw hook'];
    const seen = new MutationObserver(() => {});
    seen.observe(layer, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeOldValue: true,
      characterData: true,
      characterDataOldValue: true,
    });
    redraw();
    const records = seen.takeRecords();
    seen.disconnect();
    const name = (n: Node) => {
      const el = n instanceof Element ? n : n.parentElement;
      const named = el?.closest('[data-tap], [id], [data-ui]');
      return named
        ? named.getAttribute('data-tap') ||
            named.id ||
            named.getAttribute('data-ui') ||
            ''
        : (el?.tagName ?? '?');
    };
    return records.flatMap((r) => {
      if (r.type === 'attributes') {
        const el = r.target instanceof Element ? r.target : null;
        const now = el?.getAttribute(r.attributeName ?? '') ?? null;
        return now === r.oldValue
          ? []
          : [`${name(r.target)} ${r.attributeName}: ${r.oldValue} -> ${now}`];
      }
      if (r.type === 'characterData')
        return r.oldValue === r.target.textContent
          ? []
          : [`${name(r.target)} text changed`];
      return [
        `${name(r.target)} children: -${r.removedNodes.length} +${r.addedNodes.length}`,
      ];
    });
  });

const X = '[data-ui="lobby"] [data-tap="close"]';

type Flow = {
  name: string;
  // Races already sailed in the career it starts from: four shows every button.
  races?: number;
  // The screen it starts on: the lobby, the result of the race just sailed, or
  // a race at sea with the player's ship just sunk.
  start?: 'lobby' | 'result' | 'sunk';
  run(step: Steps): Promise<void>;
};

type Steps = {
  tap(selector: string, settle?: number): Promise<void>;
  // Holds a finger on the element for `hold` ms before lifting it, as a
  // thumb does on a tablet; the screen may redraw under it meanwhile.
  press(selector: string, hold: number, settle?: number): Promise<void>;
  // Holds a finger on the element, runs `during` while it is still down, then
  // lifts it.
  pressing(selector: string, during: () => Promise<void>): Promise<void>;
  // Taps a point on the screen, whatever is there now.
  tapAt(at: { x: number; y: number }, settle?: number): Promise<void>;
  where(selector: string): Promise<{ x: number; y: number }>;
  wait(ms: number): Promise<void>;
  expect(stack: string[], top?: Record<string, unknown>): Promise<void>;
  // Which flow runs, if any: result, offseason or paper.
  flow(): Promise<string | null>;
  expectFlow(flow: string | null): Promise<void>;
  fail(why: string): void;
  // Expects `times` trace lines matching since the last call (or the start).
  drew(line: RegExp, times: number): Promise<void>;
  steady(when: string): Promise<void>;
  settled(when: string): Promise<void>;
  shown(ui: string, on: boolean): Promise<void>;
  page: Page;
};

const flows: Flow[] = [
  {
    name: 'each lobby button opens its screen and the X comes back',
    races: 4,
    async run(s) {
      for (const screen of ['ship', 'team', 'sponsors']) {
        await s.tap(`[data-ui="lobby"] [data-tap="${screen}"]`);
        await s.expect([screen]);
        await s.shown(screen, true);
        await s.tap(X);
        await s.expect([]);
        await s.shown(screen, false);
      }
    },
  },
  {
    name: 'on a fresh career every lobby button and the standing badge open their screens',
    races: 0,
    async run(s) {
      for (const screen of ['ship', 'team', 'sponsors', 'opponents']) {
        await s.tap(`[data-ui="lobby"] [data-tap="${screen}"]`);
        await s.expect([screen]);
        await s.tap(X);
        await s.expect([]);
      }
      await s.tap('[data-tap="standing"]');
      await s.expect(['opponents']);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: 'settings opens from the corner and the X comes back',
    async run(s) {
      await s.tap('[data-tap="settings"]');
      await s.expect(['settings']);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: 'the planet closes at its X and lands as it leaves; a tap meanwhile lands it at once',
    async run(s) {
      await s.tap('[data-tap="next"]', 2600);
      await s.expect(['planet']);
      const x = await s.where(X);
      await s.tap(X, 100);
      await s.expect([]);
      await s.shown('planet', true);
      await s.tapAt(x, 200);
      await s.shown('planet', false);
      await s.expect([]);
      await s.shown('lobby', true);
      await s.tap('[data-tap="next"]', 2600);
      await s.tap(X, 1600);
      await s.shown('planet', false);
    },
  },
  {
    name: 'the candidate pile opens its deal every time the team reopens',
    async run(s) {
      for (let i = 0; i < 3; i++) {
        await s.tap('[data-ui="lobby"] [data-tap="team"]');
        await s.tap('[data-tap="deal-driver"]');
        await s.expect(['team', 'deal']);
        await s.tap(X);
        await s.tap(X);
        await s.expect([]);
      }
    },
  },
  {
    name: 'the X peels one layer at a time: card, deal, team',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="candidate-1"]');
      await s.expect(['team', 'deal'], { enlarged: await driverAt(s, 1) });
      await s.tap(X);
      await s.expect(['team', 'deal'], { enlarged: null });
      await s.tap(X);
      await s.expect(['team']);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: 'an enlarged card shrinks on its own tap and the next one enlarges',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="candidate-0"]');
      await s.expect(['team', 'deal'], { enlarged: await driverAt(s, 0) });
      await s.tap('[data-ui="deal"] [data-tap="large"]');
      await s.expect(['team', 'deal'], { enlarged: null });
      await s.tap('[data-tap="candidate-2"]');
      await s.expect(['team', 'deal'], { enlarged: await driverAt(s, 2) });
    },
  },
  {
    name: 'three refused offers, a fourth turned away, and the X still leads home',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="negotiate-1"]');
      await s.expect(['team', 'deal', 'negotiation']);
      for (let i = 0; i < 4; i++) await s.tap('[data-tap="offer"]', 900);
      await s.expect(['team', 'deal', 'negotiation']);
      await s.tap(X);
      await s.expect(['team', 'deal']);
      await s.tap(X);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: 'an X while the answer is coming shows the answer; the next X closes',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="negotiate-0"]');
      await s.tap('[data-tap="offer"]', 60);
      await s.expect(['team', 'deal', 'negotiation']);
      await s.tap(X, 100);
      await s.expect(['team', 'deal', 'negotiation']);
      await s.tap(X, 900);
      await s.expect(['team', 'deal']);
    },
  },
  {
    name: 'a report and an approach keep the deal open, and the X works mid-count',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="report-0"]', 80);
      await s.expect(['team', 'deal']);
      await s.tap('[data-tap="approach-1"]', 80);
      await s.tap(X, 80);
      await s.expect(['team']);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: 'taps in the middle of a screen rising still land',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]', 40);
      await s.tap(X, 400);
      await s.expect([]);
      await s.tap('[data-ui="lobby"] [data-tap="team"]', 90);
      await s.tap('[data-tap="deal-driver"]', 400);
      await s.expect(['team', 'deal']);
    },
  },
  {
    name: 'a burst of X taps from deep down ends at the lobby, once',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="candidate-0"]');
      await s.tap('[data-tap="negotiate-large"]');
      await s.expect(['team', 'deal', 'negotiation']);
      const x = await s.where(X);
      // Five layers, six taps: the last lands on the corner the X just left.
      for (let i = 0; i < 6; i++) await s.tapAt(x, 70);
      await s.wait(600);
      await s.expect([]);
      await s.shown('lobby', true);
      // A tap there once the corner has settled is meant for settings.
      await s.tapAt(x);
      await s.expect(['settings']);
    },
  },
  {
    name: 'a team sheet inside the opponents closes back to them first',
    races: 4,
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="opponents"]');
      await s.expect(['opponents']);
      await s.tap('[data-ui="opponents"] [data-tap^="row-"]');
      await s.tap(X);
      await s.expect(['opponents']);
      await s.shown('opponents', true);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: 'the ship steps through its stops and one X still closes it',
    races: 4,
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="ship"]');
      await s.tap('[data-tap="next-stop"]');
      await s.tap('[data-tap="next-stop"]');
      await s.expect(['ship']);
      await s.tap(X);
      await s.expect([]);
      await s.shown('ship', false);
    },
  },
  {
    name: 'a signed counter holds, closes the talk and the deal, and the new driver can be enlarged',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="negotiate-2"]');
      await s.tap('[data-tap="offer"]', 900);
      await s.expect(['team', 'deal', 'negotiation']);
      await s.tap('[data-tap="accept"]', 200);
      await s.expect(['team']);
      await s.shown('negotiation', true);
      await s.wait(1400);
      await s.shown('negotiation', false);
      await s.shown('deal', false);
      await s.tap('[data-tap="card-driver"]');
      await s.expect(['team'], { enlarged: 'driver' });
      await s.tap(X);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: 'a tap during the hold after signing ends the hold with the signing done',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="negotiate-2"]');
      await s.tap('[data-tap="offer"]', 900);
      await s.tap('[data-tap="accept"]', 150);
      await s.tap(X, 400);
      await s.shown('negotiation', false);
      await s.expect(['team']);
      await s.tap('[data-tap="card-driver"]');
      await s.expect(['team'], { enlarged: 'driver' });
    },
  },
  {
    name: 'a new career opens over settings and its back button returns there',
    async run(s) {
      await s.tap('[data-tap="settings"]');
      await s.tap('[data-tap="new-career"]');
      await s.expect(['settings', 'newCareer']);
      await s.tap('[data-tap="back"]');
      await s.expect(['settings']);
      await s.shown('lobby', true);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: "uncle's bubble folds away on a tap and the lobby still works after",
    races: 2,
    async run(s) {
      const first = await s.page.waitForSelector('[data-tap="bubble"]');
      await s.tap('[data-tap="bubble"]', 100);
      await s.tap('[data-tap="bubble"]', 1400).catch(() => {});
      await s.page
        .waitForFunction((el) => !el.isConnected, first, { timeout: 3000 })
        .catch(() => s.fail('the bubble never left'));
      await s.drew(/\[uncle\] folds lobby\.opening/, 1);
      await s.tap('[data-ui="lobby"] [data-tap="sponsors"]');
      await s.expect(['sponsors']);
      await s.tap(X);
      await s.expect([]);
    },
  },
  {
    name: "every line of uncle's due in the lobby has its anchor there",
    races: 4,
    async run(s) {
      for (const line of await lobbyLines(s)) {
        const at = `[data-ui="lobby"] :is([data-tap="${line.at}"], [data-uncle="${line.at}"])`;
        if ((await s.page.$(at)) === null)
          s.fail(`${line.key} points at ${line.at}, which is not there`);
      }
    },
  },
  ...[0, 1, 2].map(
    (races): Flow => ({
      name: `before race ${races + 1} uncle opens with his first line and says every lobby line due, once each`,
      races,
      async run(s) {
        const due = (await lobbyLines(s)).map((line) => line.key);
        const said = await talkedThrough(s);
        if (said[0] !== due[0])
          s.fail(`uncle opened with ${said[0]}, not ${due[0]}`);
        if (said.join() !== due.join())
          s.fail(`uncle said ${said.join(' ')}, not ${due.join(' ')}`);
      },
    })
  ),
  {
    name: 'on the planet uncle says each of its lines once',
    races: 1,
    async run(s) {
      await talkedThrough(s);
      await s.tap('[data-ui="lobby"] [data-tap="next"]', 1500);
      const due = UNCLE.planet.map((line) => `planet.${line.id}`).sort();
      const said = (await talkedThrough(s)).sort();
      if (said.join() !== due.join())
        s.fail(`uncle said ${said.join(' ')}, not ${due.join(' ')}`);
    },
  },
  {
    name: 'on a fresh team uncle says its lines in order',
    races: 0,
    async run(s) {
      await talkedThrough(s);
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      const fresh = await talkedThrough(s);
      const want = [
        'seats',
        'uncleSeat',
        'candidates',
        'scouting',
        'reputation',
      ];
      if (fresh.join() !== want.map((id) => `team.${id}`).join())
        s.fail(`uncle said ${fresh.join(' ')} on a fresh team`);
    },
  },
  {
    name: "a hired driver brings uncle's lines on stars, the driver, renew and release",
    async run(s) {
      await talkedThrough(s);
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      const said = await talkedThrough(s);
      await s.tap('[data-tap="deal-driver"]', 1200);
      await talkedThrough(s);
      await s.tap('[data-tap="negotiate-2"]');
      await talkedThrough(s);
      await s.tap('[data-tap="offer"]', 900);
      const countered = await talkedThrough(s);
      if (!countered.includes('negotiation.counter'))
        s.fail('uncle said nothing of the counter');
      await s.tap('[data-tap="accept"]', 1600);
      await s.expect(['team']);
      await s.tap('[data-tap="card-driver"]');
      const hired = [...said, ...(await talkedThrough(s))];
      for (const id of ['stars', 'driverJob', 'loops', 'renew', 'release'])
        if (!hired.includes(`team.${id}`))
          s.fail(`uncle never said team.${id} once a driver was hired`);
    },
  },
  {
    name: 'uncle explains the candidates, and pressing a term puts away the line about terms',
    races: 0,
    async run(s) {
      await talkedThrough(s);
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await talkedThrough(s);
      await s.tap('[data-tap="deal-designer"]', 1200);
      const dealt = await talkedThrough(s);
      if (dealt.join() !== 'deal.lock,deal.approach')
        s.fail(`uncle said ${dealt.join(' ')} over the candidates`);
      await s.tap('[data-tap="negotiate-0"]', 1200);
      const terms = '[data-tap="bubble"][data-said="negotiation.terms"]';
      if (!(await s.page.$(terms)))
        s.fail('uncle said nothing about terms on opening a negotiation');
      await s.tap('[data-tap="wage-plus"]', 600);
      if (await s.page.$(`${terms}:not(.folding)`))
        s.fail('the terms line stayed up after a term was pressed');
      const said = await talkedThrough(s);
      for (const id of ['seasons', 'fee', 'clause'])
        if (!said.includes(`negotiation.${id}`))
          s.fail(`uncle never said negotiation.${id}`);
    },
  },
  {
    name: 'on the ship uncle explains the head, the rows, build and focus, then each part as it is visited',
    races: 2,
    async run(s) {
      await talkedThrough(s);
      await s.tap('[data-ui="lobby"] [data-tap="ship"]', 1200);
      const said = await talkedThrough(s);
      for (const id of [
        'design',
        'fitted',
        'build',
        'focus',
        'gain',
        'stops',
        'sails',
        'paint',
      ])
        if (!said.includes(`ship.${id}`))
          s.fail(`uncle never said ship.${id} on opening the ship`);
      for (const [i, line] of [
        'rigging',
        'rudder',
        'hull',
        'keel',
        'mounts',
        'gun',
      ].entries()) {
        await s.tap(`[data-tap="stop-${i + 1}"]`, 900);
        const there = await talkedThrough(s);
        if (!there.includes(`ship.${line}`))
          s.fail(`uncle never said ship.${line} at that part`);
        said.push(...there);
      }
      for (const id of ['kinds', 'pick', 'still', 'fit', 'cannon'])
        if (!said.includes(`ship.${id}`))
          s.fail(`uncle never said ship.${id} at the gun`);
    },
  },
  {
    name: 'at the sponsors uncle says each line due there, once each',
    async run(s) {
      await talkedThrough(s);
      const career = await careerIn(s);
      const due = career
        ? linesOf('sponsors', sponsorsView(career)).map((line) => line.key)
        : [];
      await s.tap('[data-ui="lobby"] [data-tap="sponsors"]', 1200);
      const said = await talkedThrough(s);
      if ([...said].sort().join() !== [...due].sort().join())
        s.fail(`uncle said ${said.join(' ')} where ${due.join(' ')} were due`);
    },
  },
  {
    name: 'at the opponents uncle explains the table, then a sheet, then a rival card',
    races: 2,
    async run(s) {
      await talkedThrough(s);
      await s.tap('[data-ui="lobby"] [data-tap="opponents"]', 1200);
      const said = await talkedThrough(s);
      for (const id of ['table', 'points', 'strength'])
        if (!said.includes(`opponents.${id}`))
          s.fail(`uncle never said opponents.${id} at the table`);
      await s.tap('[data-ui="opponents"] [data-tap^="row-"]', 1200);
      const sheet = await talkedThrough(s);
      if (!sheet.includes('opponents.sheetShips'))
        s.fail('uncle never said opponents.sheetShips on a sheet');
      await s.tap('[data-ui="opponents"] [data-tap="card-driver"]', 1200);
      const card = await talkedThrough(s);
      for (const id of ['report', 'poach'])
        if (!card.includes(`opponents.${id}`))
          s.fail(`uncle never said opponents.${id} on a rival's card`);
    },
  },
  {
    name: 'through a result uncle says each line due on the race, the money and the paper',
    start: 'result',
    async run(s) {
      const career = await careerIn(s),
        race = career && resultView(career),
        money = career && moneyView(career);
      const due =
        race && money
          ? linesOf('result', { race, money }).map((line) => line.key)
          : [];
      const said: string[] = [];
      for (let i = 0; i < 8 && (await s.flow()) === 'result'; i++) {
        await s.wait(1500);
        said.push(...(await talkedThrough(s)));
        await s.tap('[data-ui="result"]', 900);
      }
      if ([...said].sort().join() !== [...due].sort().join())
        s.fail(`uncle said ${said.join(' ')} where ${due.join(' ')} were due`);
      await s.expectFlow('paper');
      await s.wait(2500);
      const paper = await talkedThrough(s);
      if (!paper.includes('paper.names'))
        s.fail(`uncle said ${paper.join(' ')} on the paper, never the names`);
    },
  },
  {
    name: 'through the winter uncle says each line due on its page, then points at Team',
    races: 10,
    start: 'result',
    async run(s) {
      const career = await careerIn(s),
        pages = career && offseasonPages(career);
      const due = pages
        ? linesOf('offseason', pages).map((line) => line.key)
        : [];
      for (let i = 0; i < 8 && (await s.flow()) === 'result'; i++) {
        await s.wait(1500);
        await talkedThrough(s);
        await s.tap('[data-ui="result"]', 900);
      }
      await s.expectFlow('offseason');
      const said: string[] = [];
      for (let i = 0; i < 6 && (await s.flow()) === 'offseason'; i++) {
        await s.wait(2500);
        said.push(...(await talkedThrough(s)));
        await s.tap('[data-ui="offseason"] [data-tap="continue"]', 900);
      }
      if ([...said].sort().join() !== [...due].sort().join())
        s.fail(`uncle said ${said.join(' ')} where ${due.join(' ')} were due`);
    },
  },
  {
    name: "uncle's designer line points at Team, and opening Team puts it away for good",
    races: 0,
    async run(s) {
      for (let i = 0; i < 4; i++) {
        if (await s.page.$('[data-ui="lobby"] [data-tap="team"].beckon')) break;
        await s.tap('[data-tap="bubble"]', 700);
      }
      if (!(await s.page.$('[data-ui="lobby"] [data-tap="team"].beckon')))
        s.fail('uncle never pointed at Team');
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.expect(['team']);
      await s.tap(X);
      await s.expect([]);
      await talkedThrough(s);
      await s.drew(/\[uncle\] says lobby\.designer/, 1);
    },
  },
  {
    name: "uncle's face says each line again, and Reset Uncle brings every line back",
    races: 0,
    async run(s) {
      const due = (await lobbyLines(s)).map((line) => line.key);
      await talkedThrough(s);
      await s.drew(/\[uncle\] folds/, due.length);
      for (const key of due) {
        await s.tap('[data-tap="uncle"]', 500);
        await s.drew(new RegExp(`\\[uncle\\] says ${key}$`), 1);
        await s.tap('[data-tap="uncle"]', 600);
      }
      await s.tap('[data-tap="settings"]');
      await s.tap('[data-tap="forget"]', 300);
      await s.tap('[data-tap="forget"]');
      await s.tap(X);
      await s.expect([]);
      await s.wait(900);
      await s.drew(new RegExp(`\\[uncle\\] says ${due[0]}$`), 1);
    },
  },
  {
    name: 'the result flow steps through to the paper and ends at the lobby',
    start: 'result',
    async run(s) {
      await s.expectFlow('result');
      for (let i = 0; i < 8 && (await s.flow()) === 'result'; i++)
        await s.tap('[data-ui="result"]', 900);
      await s.expectFlow('paper');
      await s.tap('[data-ui="paper"] [data-tap="continue"]', 2500);
      await s.expect([]);
      await s.shown('lobby', true);
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.expect(['team']);
    },
  },
  {
    name: 'a slow press on each X closes its layer, card to lobby',
    async run(s) {
      await s.press('[data-ui="lobby"] [data-tap="team"]', 250);
      await s.press('[data-tap="deal-driver"]', 250, 1200);
      await s.press('[data-tap="candidate-1"]', 250);
      await s.expect(['team', 'deal'], { enlarged: await driverAt(s, 1) });
      for (const left of [['team', 'deal'], ['team'], []]) {
        await s.press(X, 300);
        await s.expect(left);
      }
    },
  },
  {
    name: 'a press held on the X while the answer comes only shows the answer',
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.tap('[data-tap="negotiate-0"]');
      await s.tap('[data-tap="offer"]', 100);
      await s.press(X, 600);
      await s.expect(['team', 'deal', 'negotiation']);
      await s.press(X, 300);
      await s.expect(['team', 'deal']);
    },
  },
  {
    name: 'a press held on a lobby button while the bubble folds still opens it',
    races: 2,
    async run(s) {
      await s.tap('[data-tap="bubble"]', 50);
      await s.press('[data-ui="lobby"] [data-tap="team"]', 1300);
      await s.expect(['team']);
    },
  },
  {
    name: 'a screen redraws only the parts that change',
    async run(s) {
      const corner = /lobby corner rebuilt/,
        buttons = /lobby buttons rebuilt/,
        cards = /team card \w+ rebuilt/,
        columns = /deal driver columns rebuilt/;
      await s.drew(corner, 0);
      await s.tap('[data-ui="lobby"] [data-tap="team"]');
      await s.drew(corner, 1);
      await s.tap('[data-tap="scout-mechanic"]');
      await s.drew(corner, 0);
      await s.drew(buttons, 0);
      await s.drew(cards, 0);
      await s.tap('[data-tap="deal-driver"]', 1200);
      await s.drew(columns, 1);
      await s.tap('[data-tap="candidate-0"]');
      await s.tap(X);
      await s.drew(columns, 0);
      await s.drew(corner, 0);
      await s.tap('[data-tap="report-1"]', 1500);
      await s.drew(columns, 1);
      await s.tap(X);
      await s.tap(X);
      await s.drew(corner, 1);
      await s.drew(buttons, 0);
    },
  },
  {
    name: 'the planet sits in its disc after each screen closes and while its slip is pressed',
    races: 4,
    async run(s) {
      const off = () =>
        s.page.evaluate(() => {
          const lobby = document.querySelector('[data-ui="lobby"]'),
            disc = lobby?.querySelector('#orb'),
            orb = lobby?.querySelector('canvas');
          if (!disc || !orb) return null;
          const a = disc.getBoundingClientRect(),
            b = orb.getBoundingClientRect();
          return Math.max(
            Math.abs(a.left - b.left),
            Math.abs(a.top - b.top),
            Math.abs(a.width - b.width)
          );
        });
      for (const screen of ['team', 'ship', 'sponsors', 'next']) {
        await s.tap(`[data-ui="lobby"] [data-tap="${screen}"]`, 1500);
        await s.tap(X, 1500);
        const by = await off();
        if (by === null || by > 1)
          s.fail(
            `the planet is ${by ?? 'missing'} px off its disc after ${screen}`
          );
      }
      await s.pressing('[data-ui="lobby"] [data-tap="next"]', async () => {
        const by = await off();
        if (by === null || by > 1)
          s.fail(
            `the planet is ${by ?? 'missing'} px off its disc while pressed`
          );
      });
    },
  },
  ...SEEDS.map(
    (seed): Flow => ({
      name: `a monkey's moves (seed ${seed}) settle to what a cold load draws`,
      races: 4,
      async run(s) {
        const moves: string[] = [];
        const lately = () => moves.slice(-8).join('; ');
        await monkey(s.page, {
          seed,
          moves: MONKEY,
          log: (move) => moves.push(move),
          async checked(when) {
            await s.steady(`${when} (${lately()})`);
            if (moves.length % 15 === 0)
              await s.settled(`${when} (${lately()})`);
          },
        });
        for (let i = 0; i < 12; i++) {
          const { stack, flow } = await navOfStep(s);
          if (stack.length === 0 && flow === null) break;
          await s.tap('[data-tap="close"], [data-tap="back"]', 900);
        }
        await s.settled('back in the lobby');
        await s.expect([]);
        const career = await careerOf(s.page);
        if (career === null) {
          s.fail('no career hook');
          return;
        }
        const warm = await lobbySignature(s.page);
        await keep(s.page, career);
        await s.page.goto(url);
        await s.where('[data-ui="lobby"] [data-tap="team"]');
        await s.wait(2500);
        const cold = await lobbySignature(s.page);
        if (warm !== cold) {
          const a = warm.split('\n'),
            b = cold.split('\n');
          s.fail(
            `the lobby after the monkey differs from a cold load: ${a
              .filter((l) => !b.includes(l))
              .map((l) => `-${l.trim()}`)
              .concat(
                b.filter((l) => !a.includes(l)).map((l) => `+${l.trim()}`)
              )
              .join(' ')
              .slice(0, 600)} (${lately()})`
          );
        }
      },
    })
  ),
  {
    name: 'watching after the ship sinks offers arrows that switch between the ships still afloat',
    start: 'sunk',
    async run(s) {
      await s.drew(/fired \S*@(next|previous)-ship/, 0);
      await s.tap('[data-tap="watch"]');
      await s.drew(/fired \S*@watch/, 1);
      await s.tap('[data-tap="next-ship"]');
      await s.drew(/\[edge\] sea\.watched/, 1);
      await s.tap('[data-tap="next-ship"]');
      await s.drew(/\[edge\] sea\.watched/, 1);
      await s.tap('[data-tap="previous-ship"]');
      await s.drew(/\[edge\] sea\.watched/, 1);
      await s.drew(/fired \S*@(next|previous)-ship/, 0);
      await s.tap('[data-tap="settle"]');
    },
  },
  {
    name: 'pause still works once the ship is sunk, and offers no forfeit',
    start: 'sunk',
    async run(s) {
      for (const watching of [false, true]) {
        if (watching) await s.tap('[data-tap="watch"]');
        await s.tap('[data-tap="pause"]');
        await s.where('[data-tap="resume"]');
        const forfeit = await s.page.evaluate(() => {
          const el = document.querySelector('[data-tap="forfeit"]');
          return el !== null && el.closest('[hidden]') === null;
        });
        if (forfeit)
          s.fail(`forfeit offered while ${watching ? 'watching' : 'sunk'}`);
        await s.tap('[data-tap="resume"]');
        await s.where('[data-tap="pause"]');
      }
      await s.tap('[data-tap="settle"]');
    },
  },
  {
    name: "uncle's face on the pause card resumes and says his line again",
    start: 'sunk',
    async run(s) {
      await s.tap('[data-tap="bubble"]', 1000);
      await s.drew(/\[uncle\] folds sea\.sunk/, 1);
      await s.tap('[data-tap="pause"]');
      await s.tap('[data-tap="uncle"]');
      await s.where('[data-tap="pause"]');
      await s.drew(/\[uncle\] says sea\.sunk/, 1);
      await s.tap('[data-tap="settle"]');
    },
  },
  {
    name: 'paint closes to the ship and the ship to the lobby',
    races: 4,
    async run(s) {
      await s.tap('[data-ui="lobby"] [data-tap="ship"]');
      await s.tap('[data-tap="paint"]');
      await s.expect(['ship', 'paint']);
      await s.tap(X);
      await s.expect(['ship']);
      await s.tap(X);
      await s.expect([]);
    },
  },
];

const BAD =
  /DEAD|MISSED|DETACHED|BROKEN|\[error\]|refused [^:]+: other pointer/;

async function attempt(flow: Flow): Promise<string[]> {
  const page = await browser.newPage({
    viewport: VIEW,
    deviceScaleFactor: 1,
    hasTouch: true,
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}${address(flow)}`);
  await centerOf(
    page,
    flow.start === 'result'
      ? '[data-ui="result"]'
      : flow.start === 'sunk'
        ? '[data-tap="watch"]'
        : '[data-ui="lobby"] [data-tap="team"]'
  );
  if (flow.start === 'sunk')
    await page.waitForFunction(
      () => {
        const hook: unknown = Reflect.get(window, 'portolan');
        return (
          typeof hook === 'object' &&
          hook !== null &&
          'log' in hook &&
          typeof hook.log === 'function' &&
          String(hook.log(4000)).includes('[edge] sea.phase')
        );
      },
      null,
      { timeout: 30000 }
    );
  await page.waitForTimeout(1500);
  await clearTrace(page);
  const failures: string[] = [],
    earlier: string[] = [];
  const steady = async (when: string) => {
    if (flow.start === 'sunk') return;
    for (const churn of (await churnOf(page)).slice(0, 4))
      failures.push(`drawing again changed ${churn}, ${when}`);
  };
  await steady('on load');
  const held = async (selector: string, during: () => Promise<unknown>) => {
    const at = await centerOf(page, selector).catch(() => {
      throw new Error(`nothing to press at ${selector}`);
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: at.x, y: at.y, id: 1 }],
    });
    await during();
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await cdp.detach();
  };
  const steps: Steps = {
    page,
    async tap(selector, settle = 700) {
      const at = await centerOf(page, selector).catch(() => {
        throw new Error(`nothing to tap at ${selector}`);
      });
      await page.touchscreen.tap(at.x, at.y);
      await page.waitForTimeout(settle);
      await steady(`after tapping ${selector}`);
    },
    async tapAt(at, settle = 700) {
      await page.touchscreen.tap(at.x, at.y);
      await page.waitForTimeout(settle);
      await steady(`after tapping ${at.x},${at.y}`);
    },
    where: (selector) => centerOf(page, selector),
    async press(selector, hold, settle = 700) {
      await held(selector, () => page.waitForTimeout(hold));
      await page.waitForTimeout(settle);
      await steady(`after pressing ${selector}`);
    },
    async pressing(selector, during) {
      await held(selector, async () => {
        await page.waitForTimeout(MOTION.press.ms * 2);
        await during();
      });
      await page.waitForTimeout(700);
    },
    wait: (ms) => page.waitForTimeout(ms),
    async expect(stack, top) {
      const nav = await navOf(page);
      const same =
        nav.flow === null &&
        nav.stack.join('>') === stack.join('>') &&
        Object.entries(top ?? {}).every(
          ([k, v]) => JSON.stringify(nav.top?.[k]) === JSON.stringify(v)
        );
      if (!same)
        failures.push(
          `expected [${stack.join(' > ')}]${top ? ` ${JSON.stringify(top)}` : ''}, got [${nav.stack.join(' > ')}] ${JSON.stringify(nav.top)}`
        );
    },
    flow: async () => (await navOf(page)).flow,
    async expectFlow(flow) {
      const now = (await navOf(page)).flow;
      if (now !== flow) failures.push(`expected flow ${flow}, got ${now}`);
    },
    fail: (why) => failures.push(why),
    async drew(line, times) {
      const fresh = await traceOf(page);
      await clearTrace(page);
      earlier.push(...fresh);
      const n = fresh.filter((l) => line.test(l)).length;
      if (n !== times)
        failures.push(`drew ${line.source} ${n} times, expected ${times}`);
    },
    steady,
    async settled(when) {
      await page.waitForTimeout(2500);
      await steady(when);
      const nav = await navOf(page),
        seen = await visibleScreens(page);
      const ui = (screen: string) =>
        screen === 'newCareer' ? 'new-career' : screen;
      const open = new Set(nav.stack.map(ui)),
        top = nav.stack.at(-1);
      for (const [name, how] of Object.entries(seen)) {
        if (['lobby', 'result', 'offseason', 'paper'].includes(name)) continue;
        if (top !== undefined && name === ui(top) && how !== 'shown')
          failures.push(`${name} is on top but ${how}, ${when}`);
        if (!open.has(name) && how === 'shown')
          failures.push(`${name} is shown but not open, ${when}`);
      }
      if (nav.flow === null && nav.stack.length === 0 && seen.lobby !== 'shown')
        failures.push(`the lobby is ${seen.lobby} with nothing open, ${when}`);
      if (nav.stack.length > 0)
        await centerOf(page, '[data-tap="close"], [data-tap="back"]').catch(
          () => failures.push(`nothing closes ${top}, ${when}`)
        );
    },
    async shown(ui, on) {
      const is = await page.evaluate((name) => {
        const el = document.querySelector<HTMLElement>(`[data-ui="${name}"]`);
        return (
          !!el &&
          !el.hidden &&
          !el.classList.contains('gone') &&
          el.style.opacity !== '0'
        );
      }, ui);
      if (is !== on) failures.push(`${ui} ${on ? 'not shown' : 'still shown'}`);
    },
  };
  try {
    await flow.run(steps);
  } catch (e) {
    failures.push(String(e).split('\n')[0]);
  }
  const lines = [...earlier, ...(await traceOf(page))];
  for (const line of lines.filter((l) => BAD.test(l)))
    failures.push(`trace: ${line.slice(0, 220)}`);
  failures.push(...errors.map((e) => `page error: ${e}`));
  if (failures.length > 0) {
    console.log(lines.slice(-60).join('\n'));
    const dir = process.env.FLOWS_TRACE;
    if (dir)
      await writeFile(
        `${dir}/${flow.name.replace(/[^a-z0-9]+/gi, '-')}.txt`,
        lines.join('\n')
      );
  }
  await page.close();
  return failures;
}

const only = process.argv[2];
let failed = 0;
for (const flow of flows) {
  if (only && !flow.name.includes(only)) continue;
  const failures = await attempt(flow);
  console.log(`${failures.length ? 'FAIL' : 'pass'}  ${flow.name}`);
  for (const f of failures) console.log(`      ${f}`);
  if (failures.length) failed++;
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
