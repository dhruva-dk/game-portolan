import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frame, pinsFor, run, tap } from '../base/drive.ts';
import { traced } from '../../../src/ui/base/trace.ts';
import { uiLayer } from '../../../src/ui/base/page.ts';
import { MOTION } from '../../../src/ui/base/tokens.ts';
import {
  createGuide,
  guiding,
  looking,
  replaying,
  unguided,
  type GuidingEvent,
  type Sights,
} from '../../../src/ui/guide/guide.ts';
import { named, type Box } from '../../../src/ui/guide/bubble-host.ts';
import type { Line } from '../../../src/ui/guide/guide-state.ts';

const pin = pinsFor(import.meta.url);

type Rect = { x: number; y: number; width: number; height: number };
type Placed = HTMLElement & { rect: Rect | null };

const line = (key: string, at: string, closes: string | null = null): Line => ({
  key,
  at,
  says: `${key} is said beside ${at}`,
  closes,
});

function made(linger = false) {
  const root = uiLayer();
  const box = page.document.createElement('div') as unknown as HTMLElement;
  const host = page.document.createElement('div') as unknown as HTMLElement;
  root.append(box, host);
  const anchor = (name: string, x: number, y: number) => {
    const el = page.document.createElement('div') as unknown as Placed;
    el.className = 'tap';
    el.dataset.tap = name;
    el.rect = { x, y, width: 80, height: 40 };
    box.append(el);
    return el;
  };
  const marks: string[] = [];
  const guide = createGuide({ host, mark: (k) => marks.push(k), linger });
  const from = traced().length;
  const seen = (label: string) => {
    const bubbles = Array.from(host.children, (el) => {
      const b = el as HTMLElement;
      const settled = b.querySelector('.said')?.classList.contains('settled');
      return `${b.dataset.said}${b.classList.contains('folding') ? '~' : ''} ${b.style.left},${b.style.top}${settled ? ' settled' : ''}`;
    }).join(' ; ');
    const lit = Array.from(box.children, (el) => {
      const a = el as HTMLElement;
      return `${a.dataset.tap}${a.classList.contains('beckon') ? '*' : ''} ${a.style.filter}`;
    }).join(' ; ');
    const said = traced()
      .slice(from)
      .filter((l) => l.includes('[guide]'))
      .map((l) => l.slice(l.indexOf(']') + 2));
    return `${label} | ${bubbles} | ${lit} | showing ${guide.showing} | marks ${marks.join(',')} | ${said.join(' / ')}`;
  };
  return { root, box, host, anchor, guide, seen };
}

async function frames(
  log: string[],
  seen: (l: string) => string,
  n: number,
  label: string,
  every = 1
) {
  for (let i = 0; i < n; i++) {
    await frame();
    if (i % every === 0) log.push(seen(`${label} ${i}`));
  }
}

test('the guide says a line beside a still anchor, follows it, glows it, folds on a tap and moves to the next', async () => {
  const { root, box, anchor, guide, seen } = made();
  const sail = anchor('sail', 100, 500);
  const lines = [line('one', 'sail'), line('two', 'team')];
  guide.hear('lobby', lines, [], named(root));
  const log = [seen('heard')];
  await frames(log, seen, 34, 'waiting');
  sail.rect = { x: 130, y: 470, width: 80, height: 40 };
  await frames(log, seen, 4, 'moved');
  await frames(log, seen, 60, 'glowing', 3);
  await tap('bubble');
  log.push(seen('tapped'));
  await frames(log, seen, 40, 'folding', 2);
  const team = anchor('team', 300, 100);
  await frames(log, seen, 40, 'team', 4);
  team.remove();
  const again = anchor('team', 320, 120);
  await frames(log, seen, 40, 'replaced', 4);
  guide.hear('lobby', lines, ['one'], named(root));
  log.push(seen('heard again'));
  again.remove();
  await frames(log, seen, 40, 'gone', 4);
  guide.hear('ship', [], ['one'], named(root));
  log.push(seen('away'));
  await run(1000);
  guide.hear('lobby', lines, ['one', 'two'], named(root));
  anchor('team', 300, 100);
  await run(1000);
  log.push(seen('known'));
  guide.replay();
  log.push(seen('replay'));
  await frames(log, seen, 12, 'replaying', 3);
  guide.replay();
  log.push(seen('replay again'));
  guide.replay();
  log.push(seen('replay third'));
  await frames(log, seen, 30, 'after', 5);
  guide.hear('home', [], [], named(root));
  await run(1000);
  log.push(seen('done'));
  box.remove();
  pin('said', log);
});

test('a lingering guide closes its line by itself after the linger, while its anchor moves, unless an act closes it first', async () => {
  const { root, box, anchor, guide, seen } = made(true);
  const fire = anchor('fire', 200, 300);
  const lines = [line('aim', 'fire', 'fire'), line('steer', 'fire')];
  guide.hear('sea', lines, [], named(root));
  const log = [seen('heard')];
  await frames(log, seen, 30, 'waiting', 3);
  guide.acted('steer');
  log.push(seen('steered'));
  guide.acted('fire-left');
  log.push(seen('fired'));
  await frames(log, seen, 40, 'next', 4);
  for (let i = 0; i < 340; i++) {
    fire.rect = { x: 200 + (i % 7), y: 300 - (i % 5), width: 80, height: 40 };
    await frame();
    if (i % 20 === 0 || i > 300) log.push(seen(`drifting ${i}`));
  }
  await run(1000);
  log.push(seen('rested'));
  box.remove();
  pin('linger', log);
});

const CHAIN = MOTION.guide.chain;

const box = (left: number): Box => ({
  left,
  top: 100,
  width: 80,
  height: 40,
  w: 960,
  h: 640,
  k: 1,
});

const sighted = (el: Element, at: number, still = true): Sights =>
  new Map([['sail', { by: { el, side: 'up' as const }, box: box(at), still }]]);

const looked = (
  at: number,
  sights: Sights | null,
  seen: Box | null = null
): GuidingEvent => ({ type: 'Looked', at, sights, box: seen });

test('the guide view opens a line on a due look with the box it sighted, follows the anchor between looks, and folds it on a tap', () => {
  const el = page.document.createElement('div') as unknown as Element;
  const heard = guiding(unguided(), {
    type: 'Heard',
    screen: 'lobby',
    lines: [line('one', 'sail')],
    seen: [],
    at: 0,
    anchor: () => null,
  });
  assert.equal(heard.frames, true);
  assert.equal(guiding(heard, looked(CHAIN - 16, null)), heard);
  const open = guiding(heard, looked(CHAIN, sighted(el, 10)));
  assert.deepEqual(
    [open.said?.key, open.said?.box?.left, open.said?.lit, open.going],
    ['one', 10, CHAIN, null]
  );
  const kept = guiding(open, looked(CHAIN + 16, null, box(10.2)));
  assert.equal(kept.said?.box, open.said?.box);
  assert.equal(kept.said?.t, CHAIN + 16);
  const moved = guiding(kept, looked(CHAIN + 32, null, box(30)));
  assert.equal(moved.said?.box?.left, 30);
  const hidden = guiding(
    moved,
    looked(CHAIN + 48, null, { ...box(0), width: 0, height: 0 })
  );
  assert.equal(hidden.said?.box?.left, 30);
  const tapped = guiding(hidden, { type: 'Tapped', at: CHAIN + 60 });
  assert.deepEqual(
    [tapped.said, tapped.going?.key, tapped.marked?.key],
    [null, 'one', 'one']
  );
  assert.equal(guiding(tapped, { type: 'Tapped', at: CHAIN + 70 }), tapped);
});

test('a look that finds the line at another element folds the bubble where it last stood and opens a new one there', () => {
  const first = page.document.createElement('div') as unknown as Element,
    second = page.document.createElement('div') as unknown as Element;
  const heard = guiding(unguided(), {
    type: 'Heard',
    screen: 'lobby',
    lines: [line('one', 'sail')],
    seen: [],
    at: 0,
    anchor: () => null,
  });
  const open = guiding(heard, looked(CHAIN, sighted(first, 10)));
  const next = open.guide.next ?? 0;
  const same = guiding(open, looked(next, sighted(first, 10), box(50)));
  assert.equal(same.going, null);
  assert.equal(same.said?.box?.left, 50);
  const swapped = guiding(
    same,
    looked(same.guide.next ?? 0, sighted(second, 90), box(60))
  );
  assert.equal(swapped.going?.by.el, first);
  assert.equal(swapped.going?.box?.left, 60);
  assert.equal(swapped.said?.by.el, second);
  assert.equal(swapped.said?.box?.left, 90);
  const lost = guiding(
    swapped,
    looked(swapped.guide.next ?? 0, new Map([['sail', null]]))
  );
  assert.deepEqual(
    [lost.said, lost.going?.by.el, lost.guide.up],
    [null, second, null]
  );
});

test('what the guide looks at is the line up, or every unseen line, and only when a look is due', () => {
  const heard = guiding(unguided(), {
    type: 'Heard',
    screen: 'lobby',
    lines: [line('one', 'sail'), line('two', 'team'), line('three', 'ship')],
    seen: ['two'],
    at: 0,
    anchor: () => null,
  });
  assert.deepEqual(looking(heard.guide, CHAIN - 1), []);
  assert.deepEqual(looking(heard.guide, CHAIN), ['sail', 'ship']);
  assert.deepEqual(replaying(heard.guide), ['sail', 'team', 'ship']);
});
