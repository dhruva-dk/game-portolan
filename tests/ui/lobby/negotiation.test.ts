import '../base/installed.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animating, fingerprint, tree } from '../base/dom.ts';
import { pinsFor, quiet, rested, run, tap } from '../base/drive.ts';
import { createNegotiation } from '../../../src/ui/lobby/negotiation.ts';
import type { LobbyCalls } from '../../../src/ui/lobby/calls.ts';
import {
  negotiationView,
  type Edit,
  type NegotiationView,
} from '../../../src/career/views/negotiation.ts';
import { rehearsed } from '../../../tools/career/staging.ts';

const pin = pinsFor(import.meta.url);

const career = rehearsed('test', 1);
const person = career.teams[0].deals.driver?.candidates[0] ?? -1;

test('a negotiation steps its terms, refuses a same step, offers, reveals a counter, accepts it, refuses an offer, seals the signing and resets', async () => {
  const said: string[] = [];
  const refusing = { now: false };
  const calls: LobbyCalls = {
    send: (command) => {
      said.push(JSON.stringify(command));
      return refusing.now ? 'funds' : null;
    },
    open: () => undefined,
    close: () => undefined,
    enlarge: () => undefined,
    stop: () => undefined,
    replay: () => undefined,
    scene: {
      wear: () => undefined,
      planet: () => undefined,
      jolt: () => undefined,
    },
    chart: () => null,
    marks: () => null,
  };
  const negotiation = createNegotiation(calls);
  negotiation.el.hidden = false;
  const log: string[] = [];
  const at = (label: string) =>
    log.push(
      `${label} | ${fingerprint(tree(negotiation.el))} | moving ${animating(negotiation.el).length} | ${said.splice(0).join(',')}`
    );
  const told =
    (patch: (v: NegotiationView) => Partial<NegotiationView>) =>
    (edit: Edit | null) => {
      const v = negotiationView(career, person, edit);
      return v && { ...v, ...patch(v) };
    };
  const plain = told(() => ({}));
  assert.ok(plain(null));
  at('made');
  assert.equal(negotiation.show(plain)?.person, person);
  at('built');
  await quiet();
  at('settled');
  await tap('wage-plus');
  at('wage up');
  await tap('fee-minus');
  at('fee at least');
  await tap('seasons-2');
  at('three seasons');
  await quiet();
  await tap('offer');
  at('offered');
  const countered = told((v) => ({
    attempts: { ...v.attempts, used: v.attempts.used + 1 },
    answer: 'countered',
    counter: { wage: v.terms.wage + 50, faint: false, why: null },
  }));
  negotiation.show(countered);
  at('suspense');
  await run(200);
  at('suspense on');
  await rested();
  at('countered');
  negotiation.show(countered);
  at('same again');
  refusing.now = true;
  await tap('accept');
  at('accept refused');
  refusing.now = false;
  await tap('accept');
  at('accepted');
  refusing.now = true;
  await tap('offer');
  at('offer refused');
  refusing.now = false;
  await quiet();
  const signed = told((v) => ({
    attempts: { ...v.attempts, used: v.attempts.used + 2 },
    answer: 'signed',
    counter: null,
  }));
  const sealing = negotiation.seal(signed);
  assert.ok(sealing);
  at('sealing');
  assert.equal(negotiation.seal(signed), null);
  await tap('offer');
  at('offer while done');
  await run(400);
  at('sealing on');
  await rested();
  await sealing;
  at('sealed');
  negotiation.reset();
  at('reset');
  negotiation.show(plain);
  await quiet();
  at('rebuilt');
  negotiation.reset();
  negotiation.el.remove();
  pin('negotiation', log);
});
