import { page } from '../ui/base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, press, quiet, tap, tapped, taps } from '../ui/base/drive.ts';
import { home, lobbyOn } from './scene.ts';
import { apply } from '../../src/career/apply.ts';
import { personOf } from '../../src/career/people.ts';
import { negotiationView } from '../../src/career/views/negotiation.ts';
import { traced } from '../../src/ui/base/trace.ts';
import { rehearsed } from '../../tools/career/staging.ts';

const career = rehearsed('test', 1);
const person = career.teams[0].deals.driver?.candidates[0] ?? -1;
const { lobby } = await lobbyOn(career);

function stepsToSign(): number {
  const view = negotiationView(career, person);
  assert.ok(view);
  const { edit, wage } = view;
  for (let steps = 0; edit.wage + steps * wage.step <= wage.most; steps++) {
    const terms = negotiationView(career, person, {
      ...edit,
      wage: edit.wage + steps * wage.step,
    })?.terms;
    assert.ok(terms);
    const a = apply(career, { type: 'Offer', team: 0, person, terms });
    if (a.ok && a.state.teams[0].seats.driver === person) return steps;
  }
  assert.fail('no wage signs');
}

const shown = () =>
  (page.document.querySelector('.ui')?.children ?? [])
    .filter((el) => !el.hidden && el.hasAttribute('data-ui'))
    .map((el) => el.getAttribute('data-ui'));

test('the X pressed the moment a signing offer goes in hurries the seal and lands on the team with the new driver in the seat', async () => {
  await tap('team');
  await quiet();
  await tap('deal-driver');
  await quiet();
  await tap('negotiate-0');
  await quiet();
  assert.ok(shown().includes('negotiation'));
  const x = tapped('close');
  for (let i = stepsToSign(); i > 0; i--) await tap('wage-plus');
  await quiet();
  await tap('offer');
  assert.equal(lobby.state().teams[0].seats.driver, person);
  const mark = traced().length;
  await press(x);
  assert.ok(
    traced()
      .slice(mark)
      .some((l) => /skipped .*it finishes what was moving/.test(l)),
    traced().slice(mark).join('\n')
  );
  await quiet();
  assert.equal(lobby.state().teams[0].seats.driver, person);
  assert.ok(shown().includes('team'), shown().join(' '));
  assert.ok(!shown().includes('negotiation'), shown().join(' '));
  assert.ok(!shown().includes('deal'), shown().join(' '));
  assert.ok(taps().includes('card-driver'), taps().join(' '));
  assert.ok(!taps().includes('deal-driver'), taps().join(' '));
  const name = personOf(career, person)?.name ?? '';
  assert.ok(name.length > 0);
  const team = page.document.querySelector('[data-ui="team"]');
  assert.ok(team?.textContent.includes(name), `${name} on the team`);
  await home([]);
  assert.deepEqual(clean(), []);
});
