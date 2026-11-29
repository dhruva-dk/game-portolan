import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animating, canvasCalls, installDom, tree } from './dom.ts';

const page = installDom();
const sheet = document.createElement('style');
sheet.textContent = `
.ui [hidden] { display: none !important; }
.ui .pop { animation: pop 200ms ease both; }
.ui .spin { animation: spin 1s linear infinite; }
.ui .late { animation: pop 200ms ease var(--d, 0ms) both; }
.ui .faded { opacity: 0; transition: opacity 300ms ease; }
@keyframes pop { from { opacity: 0 } }
@keyframes spin { to { transform: rotate(1turn) } }
`;
document.head.append(sheet);
const layer = document.createElement('div');
layer.className = 'ui';
document.body.append(layer);

test('markup parses into elements and serialises back the same', () => {
  const host = document.createElement('div');
  host.innerHTML =
    '<svg viewBox="0 0 2 2"><g id="a" class="x y" data-tap="go"><path d="M0 0"/></g></svg><p>a &amp; b</p><input value="1">';
  assert.equal(
    tree(host),
    '<div><svg viewBox="0 0 2 2"><g id="a" class="x y" data-tap="go"><path d="M0 0"></path></g></svg><p>a &amp; b</p><input value="1"></div>'
  );
  assert.equal(host.querySelector('svg #a')?.getAttribute('data-tap'), 'go');
  assert.equal(host.querySelectorAll('[data-tap="go"] > path').length, 1);
  assert.equal(host.querySelector('g:not(.y)'), null);
  assert.equal(host.querySelector('path')?.closest('[data-tap]')?.id, 'a');
});

test('appending a child it already holds moves it to the end, and prepending to the front', () => {
  const host = document.createElement('div');
  host.innerHTML = '<i></i><b></b><u></u>';
  const names = () => Array.from(host.children, (c) => c.localName);
  const [i, , u] = Array.from(host.children);
  host.append(i);
  assert.deepEqual(names(), ['b', 'u', 'i']);
  host.prepend(u);
  assert.deepEqual(names(), ['u', 'b', 'i']);
  assert.equal(i.parentElement, host);
});

test('a class with a keyframes animation starts it at the next style flush, and it ends on the timeline', () => {
  const el = document.createElement('div');
  layer.append(el);
  const heard: string[] = [];
  el.addEventListener('animationstart', (e) =>
    heard.push(`start ${(e as AnimationEvent).animationName}`)
  );
  el.addEventListener('animationend', () => heard.push('end'));
  page.frame(1000);
  el.classList.add('pop');
  assert.equal(el.getAnimations().length, 1);
  page.frame(1016);
  assert.deepEqual(heard, ['start pop']);
  page.frame(1199);
  assert.equal(animating(el).length, 1);
  page.frame(1200);
  assert.deepEqual(heard, ['start pop', 'end']);
  assert.equal(animating(el).length, 0);
  el.remove();
});

test('an endless animation never ends, a hidden element runs none, and a delay comes from a custom property', () => {
  const el = document.createElement('div');
  layer.append(el);
  el.className = 'spin';
  page.frame(2000);
  page.frame(9000);
  assert.equal(el.getAnimations()[0].playState, 'running');
  el.hidden = true;
  assert.equal(el.getAnimations().length, 0);
  el.hidden = false;
  el.className = 'late';
  el.style.setProperty('--d', '100ms');
  const [late] = el.getAnimations();
  assert.equal(late.effect?.getComputedTiming().endTime, 300);
  assert.equal(getComputedStyle(el).animationDelay, '0.1s');
  el.remove();
});

test('a style change on a rendered element starts a transition; on a hidden one it does not', () => {
  const el = document.createElement('div');
  layer.append(el);
  page.frame(10000);
  el.classList.add('faded');
  assert.equal(el.getAnimations().length, 1);
  page.frame(10300);
  assert.equal(el.getAnimations().length, 0);
  el.hidden = true;
  el.classList.remove('faded');
  void el.getBoundingClientRect();
  el.hidden = false;
  assert.equal(el.getAnimations().length, 0);
  el.remove();
});

test('a canvas context records what is drawn', () => {
  const c = document.createElement('canvas') as unknown as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#123';
  ctx.beginPath();
  ctx.arc(1, 2, 3, 0, Math.PI);
  ctx.fill();
  assert.deepEqual(canvasCalls(c), [
    ['fillStyle=', '#123'],
    ['beginPath'],
    ['arc', 1, 2, 3, 0, 3.141593],
    ['fill'],
  ]);
  assert.equal(ctx.measureText('abcd').width, 4 * 10 * 0.52);
});
