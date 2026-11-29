import { page } from '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeEvent, animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, press, rested, run, tap } from '../base/drive.ts';
import { createNewCareer } from '../../../src/ui/lobby/new-career.ts';
import type { NewCareerCalls } from '../../../src/ui/lobby/calls.ts';
import {
  newCareerView,
  type NewCareerForm,
} from '../../../src/career/views/new-career.ts';

const pin = pinsFor(import.meta.url);

test('a new career sheet arrives, goes back, rolls a seed that a reopen cancels, refuses an empty name, wakes its start, arms and disarms it, picks a dye and leaves once', async () => {
  const said: string[] = [];
  const rolls = { n: 0 };
  const calls: NewCareerCalls = {
    start: (options) => void said.push(`start ${JSON.stringify(options)}`),
    close: () => void said.push('close'),
    roll: () => `rolled-${++rolls.n}`,
    scene: {
      wear: (livery, emblem) =>
        void said.push(`wear ${JSON.stringify(livery)} ${emblem}`),
    },
  };
  const sheet = createNewCareer(calls);
  const log: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | hidden ${sheet.el.hidden} | ${fingerprint(tree(sheet.el))} | moving ${animating(sheet.el).length} | ${said.splice(0).join(',')}`
    );
  const pricing = (form: NewCareerForm | null) =>
    newCareerView(form, { rolled: 'first-seed', existing: true });
  const typed = (name: string, value: string) => {
    const input = sheet.el.querySelector<HTMLInputElement>(
      `input[name="${name}"]`
    );
    assert.ok(input);
    input.value = value;
    input.dispatchEvent(new FakeEvent('input') as unknown as Event);
  };
  at('made');
  sheet.open(pricing);
  at('opened');
  await rested();
  at('arrived');
  await tap('back');
  at('back');
  await tap('roll');
  at('rolling');
  await run(100);
  sheet.open(pricing);
  at('reopened while rolling');
  await rested();
  at('reopened settled');
  await tap('roll');
  await rested();
  at('rolled');
  typed('name', '');
  at('name emptied');
  await tap('start');
  at('start refused');
  await rested();
  typed('name', 'Ada');
  at('name typed');
  await rested();
  at('name settled');
  typed('seed', 'salt');
  await rested();
  at('seed typed');
  await tap('dye-3');
  await rested();
  at('dyed');
  await tap('pattern-1');
  await tap('emblem-2');
  await rested();
  at('patterned');
  await tap('start');
  at('armed');
  await press(page.document.body);
  at('disarmed elsewhere');
  await tap('start');
  at('armed again');
  await tap('start');
  at('leaving');
  await tap('start');
  at('start while leaving');
  await rested();
  at('left');
  sheet.open(pricing);
  await rested();
  at('opened after leaving');
  sheet.el.remove();
  pin('sheet', log);
});
