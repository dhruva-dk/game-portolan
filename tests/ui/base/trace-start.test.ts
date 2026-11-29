import { installDom } from './dom.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const page = installDom({ search: '?trace' });
const { FakeEvent, pointer } = await import('./dom.ts');
const { tick, timeFrom } = await import('../../../src/ui/base/clock.ts');
const { startTrace } = await import('../../../src/ui/base/trace-start.ts');
const { TRACE, traced } = await import('../../../src/ui/base/trace.ts');
const { uiLayer } = await import('../../../src/ui/base/page.ts');

type Portolan = {
  log(n?: number): string;
  audit(): void;
  state(): unknown;
  open(): void;
  clear(): void;
  mirror(on: boolean): void;
};

let at = 1000;
timeFrom(() => at);
const run = (ms: number) => {
  for (const end = at + ms; at < end; ) tick((at += 16));
};

startTrace();
const portolan = (globalThis as unknown as { portolan: Portolan }).portolan;
portolan.mirror(false);
const lines = (kind: string) => traced().filter((l) => l.includes(kind));

test('asked for by the address, the trace boots and offers its console handle', () => {
  assert.ok(portolan);
  assert.ok(lines('boot').length > 0);
  assert.equal(typeof portolan.state(), 'object');
});

test('the console audit writes one audit line naming the reason', () => {
  const before = lines('console').length;
  portolan.audit();
  assert.equal(lines('console').length, before + 1);
});

test('the book opens once over the page, clears, audits and closes by its buttons', () => {
  const books = () =>
    page.document.body.children.filter((el) =>
      (el.getAttribute('style') ?? '').includes('2147483647')
    );
  portolan.open();
  portolan.open();
  assert.equal(books().length, 1);
  const buttons = () => books()[0].querySelectorAll('button');
  const press = (label: string) =>
    buttons()
      .find((b) => b.textContent === label)
      ?.dispatchEvent(new FakeEvent('click'));
  assert.deepEqual(
    buttons().map((b) => b.textContent),
    ['Copy all', 'Audit now', 'Clear', 'Close']
  );
  press('Clear');
  assert.ok(traced().length <= 1);
  press('Audit now');
  assert.equal(books().length, 1);
  assert.ok(lines('asked').length > 0);
  press('Close');
  assert.equal(books().length, 0);
});

test('a press on a named target that fires nothing is traced as dead after the dead wait, with an audit', () => {
  const layer = uiLayer();
  const dud = page.document.createElement('div');
  dud.setAttribute('data-tap', 'dud');
  layer.append(dud as unknown as Node);
  page.document.pointAt = () => dud;
  pointer(dud, 'pointerdown', { pointerId: 7, clientX: 30, clientY: 30 });
  pointer(dud, 'pointerup', { pointerId: 7, clientX: 30, clientY: 30 });
  assert.equal(lines('DEAD @dud').length, 0);
  run(TRACE.deadMs + 32);
  assert.equal(lines('DEAD @dud').length, 1);
  assert.ok(lines('dead tap').length > 0);
});

test('the visibility of the page is traced as it changes', () => {
  page.hide(true);
  page.hide(false);
  assert.deepEqual(
    traced()
      .filter((l) => /\[life\] (hidden|visible)$/.test(l))
      .slice(-2)
      .map((l) => l.split('[life] ')[1]),
    ['hidden', 'visible']
  );
});

test('the trace keeps one press per finger from down to up, and forgets a finger it never saw', async () => {
  const { pressed } = await import('../../../src/ui/base/trace-audit.ts');
  const press = {
    x: 1,
    y: 2,
    at: 3,
    el: null,
    name: 'none',
    fired: 0,
    under: [],
  };
  const one = pressed(new Map(), { type: 'Down', id: 1, press });
  const two = pressed(one, { type: 'Down', id: 2, press: { ...press, x: 9 } });
  assert.deepEqual([...two.keys()], [1, 2]);
  assert.equal(one.size, 1);
  const up = pressed(two, { type: 'Up', id: 1 });
  assert.deepEqual([...up.keys()], [2]);
  assert.equal(pressed(up, { type: 'Up', id: 7 }), up);
});
