import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resulted, unresulted } from '../../../src/ui/lobby/result.ts';
import { seasoned, unseasoned } from '../../../src/ui/lobby/offseason.ts';
import type {
  MoneyView,
  ResultView,
} from '../../../src/career/views/result.ts';
import type { OffseasonPages } from '../../../src/career/views/offseason.ts';
import { sheeted, unsheeted } from '../../../src/ui/lobby/team-sheet.ts';
import type {
  SheetCard,
  TeamSheetView,
} from '../../../src/career/views/opponents.ts';
import type { CardView } from '../../../src/career/views/card.ts';
import { opposed, unopposed } from '../../../src/ui/lobby/opponents.ts';
import type { OpponentsView } from '../../../src/career/views/opponents.ts';
import { painted, unpainted } from '../../../src/ui/lobby/paint.ts';
import { dealt, undealt } from '../../../src/ui/lobby/deal.ts';
import type { DealView } from '../../../src/career/views/deal.ts';
import { sponsored, unsponsored } from '../../../src/ui/lobby/sponsors.ts';
import type { SponsorsView } from '../../../src/career/views/sponsors.ts';
import { teamed, unteamed } from '../../../src/ui/lobby/team.ts';
import { teamView, type TeamView } from '../../../src/career/views/team.ts';
import { rehearsed } from '../../../tools/career/staging.ts';
import { lobbied, unlobbied } from '../../../src/ui/lobby/lobby.ts';
import type { LobbyView } from '../../../src/career/views/lobby.ts';
import { negotiated, unnegotiated } from '../../../src/ui/lobby/negotiation.ts';
import {
  negotiationView,
  type Edit,
} from '../../../src/career/views/negotiation.ts';
import type { PaintEdit, PaintView } from '../../../src/career/views/paint.ts';
import { shipLine, shipped, unshipped } from '../../../src/ui/lobby/ship.ts';
import { shipView } from '../../../src/career/views/ship.ts';
import { papered, unpapered } from '../../../src/ui/lobby/paper.ts';
import type { PaperView } from '../../../src/career/views/paper.ts';
import { careered, uncareered } from '../../../src/ui/lobby/new-career.ts';
import {
  newCareerView,
  type NewCareerForm,
} from '../../../src/career/views/new-career.ts';
import { apply } from '../../../src/career/apply.ts';
import { MOTION } from '../../../src/ui/base/tokens.ts';

const race = {} as ResultView,
  money = {} as MoneyView;

test('the result lands its step, finishes a landing still moving on a tap, then asks for the ledger and the paper', () => {
  const shown = resulted(unresulted, { type: 'Show', race, money, from: 1 });
  assert.deepEqual([shown.step, shown.lands, shown.shows], [1, 1, 1]);
  const early = resulted(shown, { type: 'Tap', done: false });
  assert.deepEqual([early.finishes, early.asked], [1, null]);
  assert.deepEqual(resulted(shown, { type: 'Tap', done: true }).asked, {
    to: 'result',
  });
  const ledger = resulted(shown, { type: 'Show', race, money, from: 2 });
  const paper = resulted(ledger, { type: 'Tap', done: true });
  assert.deepEqual(
    [paper.step, paper.lifts, paper.asked],
    [3, 1, { to: 'paper' }]
  );
  assert.equal(resulted(paper, { type: 'Tap', done: true }), paper);
  const hidden = resulted(paper, { type: 'Hide' });
  assert.deepEqual([hidden.step, hidden.hides], [0, 1]);
  assert.equal(
    resulted(unresulted, { type: 'Show', race, money, from: 3 }).lands,
    0
  );
});

test('the offseason lands its page, a continue finishes first and then asks for the next page, a hide finishes and lifts', () => {
  const pages = {} as OffseasonPages;
  const s = seasoned(unseasoned, { type: 'Show', pages, from: 2 });
  assert.deepEqual([s.page, s.lands], [2, 1]);
  assert.equal(seasoned(s, { type: 'Tap', done: true }), s);
  assert.equal(seasoned(s, { type: 'Continue', done: false }).finishes, 1);
  assert.deepEqual(seasoned(s, { type: 'Continue', done: true }).asked, {
    page: 3,
  });
  const h = seasoned(s, { type: 'Hide' });
  assert.deepEqual([h.page, h.finishes, h.hides], [0, 1, 1]);
});

test('a team sheet builds once per team, grows and shrinks its card, resolves it frame by frame and goes away', () => {
  const face = (lo: number, hi: number) =>
    ({ stars: { lo, hi }, stats: [], wage: null }) as unknown as CardView;
  const card = (exact: boolean, pinned = false) =>
    ({ card: face(exact ? 2 : 0, exact ? 2 : 5), exact, pinned }) as SheetCard;
  const sheet = (team: number, c: SheetCard) =>
    ({ team, cards: [c] }) as unknown as TeamSheetView;
  const opened = sheeted(unsheeted, {
    type: 'Show',
    next: { view: sheet(1, card(false)), enlarged: null },
    at: 0,
  });
  assert.deepEqual([opened.builds, opened.aways, opened.over], [1, 0, false]);
  const grown = sheeted(opened, {
    type: 'Show',
    next: { view: sheet(1, card(false)), enlarged: 0 },
    at: 0,
  });
  assert.deepEqual([grown.builds, grown.grows, grown.enlarged], [1, 1, 0]);
  const resolving = sheeted(grown, {
    type: 'Show',
    next: { view: sheet(1, card(true)), enlarged: 0 },
    at: 100,
  });
  assert.deepEqual([resolving.frames, resolving.resolve?.t], [true, 0]);
  const ended = sheeted(resolving, { type: 'Frame', at: 100 + 1e9 });
  assert.deepEqual([ended.frames, ended.resolve?.t], [false, 1]);
  const stamped = sheeted(ended, {
    type: 'Show',
    next: { view: sheet(1, card(true, true)), enlarged: 0 },
    at: 200,
  });
  assert.equal(stamped.stamps, 1);
  const shrunk = sheeted(resolving, {
    type: 'Show',
    next: { view: sheet(1, card(true)), enlarged: null },
    at: 150,
  });
  assert.deepEqual(
    [shrunk.shrinks, shrunk.instant, shrunk.resolve, shrunk.frames],
    [1, false, null, false]
  );
  const swapped = sheeted(grown, {
    type: 'Show',
    next: { view: sheet(2, card(true)), enlarged: null },
    at: 0,
  });
  assert.deepEqual(
    [swapped.builds, swapped.aways, swapped.how, swapped.over],
    [2, 1, 'swap-out', true]
  );
  const away = sheeted(swapped, { type: 'Show', next: null, at: 0 });
  assert.deepEqual([away.view, away.aways, away.how], [null, 2, 'swap-away']);
  assert.equal(sheeted(away, { type: 'Show', next: null, at: 0 }), away);
  assert.equal(sheeted(away, { type: 'Reset' }), away);
  assert.equal(sheeted(swapped, { type: 'Reset' }).resets, 1);
});

test('the standings redraw only on new rows, ink only when freshly opened, choose and bring the sheet team, and shake a tap on it', () => {
  const v = { rows: [], mean: 1, open: 0 } as unknown as OpponentsView;
  const sheetOf = (team: number) => ({
    view: { team } as unknown as TeamSheetView,
    enlarged: null,
  });
  const first = opposed(unopposed, { type: 'Show', view: v, sheet: null });
  assert.deepEqual(
    [first.draws, first.inking, first.fresh, first.brings],
    [1, true, false, 0]
  );
  const again = opposed(first, { type: 'Show', view: v, sheet: null });
  assert.deepEqual([again.draws, again.shows], [1, 2]);
  const tapped = opposed(again, { type: 'Tap', team: 3 });
  assert.deepEqual([tapped.chosen, tapped.asked], [3, { team: 3 }]);
  const open = opposed(tapped, { type: 'Show', view: v, sheet: sheetOf(3) });
  assert.deepEqual([open.team, open.chosen, open.brings], [3, 3, 1]);
  const shaken = opposed(open, { type: 'Tap', team: 3 });
  assert.deepEqual([shaken.shook, shaken.asked], [{ team: 3 }, { team: 3 }]);
  assert.equal(shaken.asked, open.asked);
  const redrawn = opposed(open, {
    type: 'Show',
    view: { ...v, mean: 2 },
    sheet: sheetOf(3),
  });
  assert.deepEqual([redrawn.draws, redrawn.inking], [2, false]);
  const reset = opposed(open, { type: 'Reset' });
  assert.deepEqual([reset.team, reset.chosen, reset.resets], [null, null, 1]);
  const reopened = opposed(opposed(reset, { type: 'Open' }), {
    type: 'Show',
    view: v,
    sheet: null,
  });
  assert.deepEqual([reopened.draws, reopened.inking], [2, true]);
});

test('paint builds once, prices each pick, refuses a faint swatch and a faint repaint, and asks once to repaint until refused', () => {
  const swatches = [{ faint: false }, { faint: true }];
  const price = (edit: PaintEdit | null) =>
    ({
      livery: edit?.livery ?? { dye: 0, pattern: 0 },
      emblem: edit?.emblem ?? 0,
      dyes: swatches,
      patterns: swatches,
      emblems: swatches,
      faint: (edit?.emblem ?? 0) === 0,
    }) as unknown as PaintView;
  const built = painted(unpainted, { type: 'Show', price });
  assert.equal(built.builds, 1);
  const again = painted(built, { type: 'Show', price });
  assert.deepEqual([again.builds, again.view?.emblem], [1, 0]);
  assert.equal(painted(again, { type: 'Pick', kind: 'dye', i: 1 }), again);
  assert.equal(painted(again, { type: 'Repaint' }).refusals, 1);
  const picked = painted(again, { type: 'Pick', kind: 'emblem', i: 0 });
  assert.notEqual(picked, again);
  const bold = { ...picked, view: price({ ...picked.view!, emblem: 2 }) };
  const asked = painted(bold, { type: 'Repaint' });
  assert.deepEqual([asked.done, asked.asked?.emblem], [true, 2]);
  assert.equal(painted(asked, { type: 'Repaint' }), asked);
  assert.equal(painted(asked, { type: 'Pick', kind: 'emblem', i: 0 }), asked);
  const priced = painted(asked, { type: 'Show', price });
  assert.deepEqual([priced.view, priced.price], [asked.view, price]);
  const refused = painted(asked, { type: 'Refused' });
  assert.deepEqual([refused.done, refused.refusals], [false, 1]);
  const opened = painted(asked, { type: 'Open' });
  assert.equal(painted(opened, { type: 'Show', price }).builds, 2);
});

test('a deal deals on open, keeps an enlarged card, grows and shrinks by the wanted person, resolves and stamps a card that came clear', () => {
  const face = (lo: number) =>
    ({ person: 0, stars: { lo, hi: 5 }, stats: [], wage: null }) as unknown;
  const candidate = (person: number, exact: boolean, pinned = false) => ({
    card: { ...(face(exact ? 3 : 0) as object), person },
    exact,
    pinned,
  });
  const deal = (...candidates: ReturnType<typeof candidate>[]) =>
    ({ role: 'driver', holder: null, candidates }) as unknown as DealView;
  const opened = dealt(undealt, { type: 'Open' });
  assert.equal(opened.dealing, true);
  const first = dealt(opened, {
    type: 'Show',
    view: deal(candidate(7, false), candidate(8, true)),
    want: null,
    at: 0,
  });
  assert.deepEqual(
    [first.builds, first.dealt, first.dealing],
    [1, true, false]
  );
  const grown = dealt(first, {
    type: 'Show',
    view: first.view!,
    want: 8,
    at: 0,
  });
  assert.deepEqual(
    [grown.builds, grown.grows, grown.growAt, grown.showing],
    [1, 1, 1, 8]
  );
  const kept = dealt(grown, {
    type: 'Show',
    view: grown.view!,
    want: 8,
    at: 0,
  });
  assert.deepEqual([kept.keeps, kept.grows], [1, 1]);
  const clear = dealt(grown, {
    type: 'Show',
    view: deal(candidate(7, true, true), candidate(8, true)),
    want: null,
    at: 100,
  });
  assert.deepEqual(
    [clear.builds, clear.shrinks, clear.instant, clear.showing],
    [2, 1, false, null]
  );
  assert.deepEqual(
    [clear.resolves.map((r) => [r.i, r.start, r.t]), clear.frames],
    [[[0, 100, 0]], true]
  );
  assert.deepEqual(clear.stamped, [0]);
  const settled = dealt(clear, { type: 'Frame', at: 100 + 1e9 });
  assert.deepEqual([settled.resolves[0]?.t, settled.frames], [1, false]);
  const gone = dealt(grown, {
    type: 'Show',
    view: deal(candidate(7, false)),
    want: null,
    at: 0,
  });
  assert.deepEqual([gone.shrinks, gone.instant], [1, true]);
  const reopened = dealt(grown, { type: 'Open' });
  assert.deepEqual(
    [reopened.instant, reopened.view, reopened.hand, reopened.dealing],
    [true, null, '', true]
  );
});

test('sponsors lift a signable offer, refuse a faint one, sign it into an empty slot, fly it there once shown and take back a refusal', () => {
  const offer = (sponsor: number, signable = true) => ({ sponsor, signable });
  const view = (slots: unknown[], offers: unknown[]) =>
    ({ slots, offers, open: [0] }) as unknown as SponsorsView;
  const shown = sponsored(unsponsored, {
    type: 'Show',
    view: view(
      [null, { sponsor: 9, racesLeft: 2 }],
      [offer(4), offer(5, false)]
    ),
  });
  assert.deepEqual(
    [shown.opening, shown.bare, shown.slots],
    [true, false, ['empty', '9:2']]
  );
  assert.deepEqual(sponsored(shown, { type: 'Offer', i: 1 }).answer, {
    to: 'refuse offer',
    i: 1,
  });
  assert.deepEqual(sponsored(shown, { type: 'Slot', i: 0 }).answer, {
    to: 'beckon',
  });
  const lifted = sponsored(shown, { type: 'Offer', i: 0 });
  assert.equal(lifted.lifted, 4);
  assert.equal(sponsored(lifted, { type: 'Offer', i: 0 }).lifted, null);
  assert.deepEqual(sponsored(lifted, { type: 'Slot', i: 1 }).answer, {
    to: 'refuse slot',
    i: 1,
  });
  const signing = sponsored(lifted, { type: 'Slot', i: 0 });
  assert.deepEqual(
    [signing.lifted, signing.flight, signing.asked],
    [null, { sponsor: 4, from: 0, slot: 0 }, { offer: 0, slot: 0 }]
  );
  const signed = sponsored(signing, {
    type: 'Show',
    view: view(
      [
        { sponsor: 4, racesLeft: 3 },
        { sponsor: 9, racesLeft: 2 },
      ],
      [offer(5, false)]
    ),
  });
  assert.deepEqual(
    [signed.flight, signed.flown?.slot, signed.opening, signed.before],
    [null, 0, false, [4, 5]]
  );
  const refused = sponsored(signing, { type: 'Refused', slot: 0 });
  assert.deepEqual(
    [refused.flight, refused.answer],
    [null, { to: 'refuse slot', i: 0 }]
  );
  const opened = sponsored(signed, { type: 'Open' });
  assert.deepEqual([opened.view, opened.slots], [null, ['', '', '']]);
});

test('the team redraws only changed faces and tabs, seats a new person, piles deals, and grows, keeps and shrinks the wanted card', () => {
  const v = teamView(rehearsed('test', 1));
  const role =
    v.seats.find((seat) => (seat.card?.person ?? null) !== null)?.role ?? null;
  assert.ok(role);
  const first = teamed(unteamed, { type: 'Show', view: v, want: null });
  assert.deepEqual(
    [first.faces.length, first.seated, first.scouted, first.enlarged],
    [3, null, -1, null]
  );
  assert.equal(typeof first.deals, 'string');
  const grown = teamed(first, { type: 'Show', view: v, want: role });
  assert.deepEqual([grown.grows, grown.enlarged], [1, role]);
  assert.notEqual(grown.large, '');
  const kept = teamed(grown, { type: 'Show', view: v, want: role });
  assert.deepEqual([kept.grows, kept.large], [1, grown.large]);
  const held = v.seats.find((seat) => seat.role === role)?.card ?? null;
  const moved: TeamView = {
    seats: v.seats.map((seat, i) =>
      i === 2 ? { ...seat, card: held, scouting: !seat.scouting } : seat
    ),
  };
  const seated = teamed(kept, { type: 'Show', view: moved, want: null });
  assert.deepEqual(
    [seated.shrinks, seated.instant, seated.shrunk, seated.enlarged],
    [1, false, role, null]
  );
  assert.equal(seated.faces[0], kept.faces[0]);
  if (v.seats[2].card?.person !== held?.person)
    assert.deepEqual(seated.seated, [2]);
  const swapped = teamed(grown, {
    type: 'Show',
    view: v,
    want: v.seats.find((seat) => seat.role !== role)?.role ?? null,
  });
  assert.deepEqual(
    [swapped.shrinks, swapped.instant, swapped.grows],
    [1, true, 2]
  );
  const reset = teamed(grown, { type: 'Reset' });
  assert.deepEqual(
    [reset.enlarged, reset.instant, reset.deals],
    [null, true, null]
  );
  assert.equal(teamed(reset, { type: 'Reset' }).shrinks, 1);
});

test('the lobby shows the balance at once, then counts each change over frames, redraws its corner when covered and replays the debt only when red', () => {
  const view = (balance: number): LobbyView => ({
    seed: 's',
    next: { planet: 'Kell', storm: 1, heals: 2 },
    money: { balance, interest: null },
    standing: { place: 3, of: 8, moved: 0 },
    race: null,
    designer: false,
    buildable: true,
    sail: [],
  });
  const first = lobbied(unlobbied, { type: 'Show', view: view(500), at: 0 });
  assert.deepEqual([first.shown, first.count, first.red], [500, null, false]);
  assert.equal(lobbied(first, { type: 'Arrive' }), first);
  const spent = lobbied(first, { type: 'Show', view: view(-100), at: 1000 });
  assert.deepEqual(
    [spent.shown, spent.count?.from, spent.count?.to, spent.frames],
    [500, 500, -100, true]
  );
  assert.deepEqual([spent.corner !== first.corner, spent.red], [true, false]);
  const done = lobbied(spent, { type: 'Frame', at: 1000 + 1e9 });
  assert.deepEqual([done.shown, done.frames, done.count?.t], [-100, false, 1]);
  const covered = lobbied(done, { type: 'Cover', on: true });
  assert.deepEqual([covered.covered, covered.red], [true, true]);
  assert.notEqual(covered.corner, done.corner);
  assert.equal(lobbied(covered, { type: 'Cover', on: true }), covered);
  assert.equal(lobbied(covered, { type: 'Arrive' }).arrivals, 1);
});

test('a negotiation builds per person, prices each step, refuses an unmoved one, reveals a used attempt, lands it and stays done once signed', () => {
  const career = rehearsed('test', 1);
  const person = career.teams[0].deals.driver?.candidates[0] ?? -1;
  const price = (edit: Edit | null) => negotiationView(career, person, edit);
  const built = negotiated(unnegotiated, { type: 'Show', price });
  assert.deepEqual(
    [built.builds, built.person, built.built],
    [1, person, true]
  );
  const v = built.view!;
  const up = negotiated(built, {
    type: 'Step',
    key: 'wage',
    by: v.wage.step,
    from: 'wage-plus',
  });
  assert.deepEqual(
    [up.view?.terms.wage, up.termed?.before],
    [v.terms.wage + v.wage.step, v]
  );
  const floor = negotiated(built, {
    type: 'Step',
    key: 'fee',
    by: -v.fee.step,
    from: 'fee-minus',
  });
  assert.deepEqual(floor.refused, { id: 'fee-minus' });
  const asked = negotiated(up, { type: 'Offer' });
  assert.deepEqual(asked.asked?.type, 'Offer');
  const used = (e: Edit | null) => {
    const w = price(e);
    return (
      w && { ...w, attempts: { ...w.attempts, used: w.attempts.used + 1 } }
    );
  };
  const revealing = negotiated(asked, { type: 'Show', price: used });
  assert.deepEqual(
    [revealing.revealing, revealing.reveal?.before],
    [true, up.view]
  );
  assert.deepEqual(negotiated(revealing, { type: 'Offer' }).skipped, {
    view: true,
    done: false,
    revealing: true,
  });
  const landed = negotiated(revealing, { type: 'Revealed', before: up.view! });
  assert.deepEqual(
    [landed.revealing, landed.landed?.view],
    [false, revealing.view]
  );
  const signedView = { ...revealing.view!, answer: 'signed' as const };
  const sealed = negotiated(
    negotiated(landed, { type: 'Seal', view: signedView }),
    { type: 'Land', view: signedView, before: landed.view }
  );
  assert.deepEqual([sealed.done, sealed.landed?.view], [true, signedView]);
  assert.equal(
    negotiated(sealed, { type: 'Step', key: 'wage', by: 1, from: 'wage-plus' }),
    sealed
  );
  const reset = negotiated(sealed, { type: 'Reset' });
  assert.deepEqual([reset.done, reset.built, reset.view], [false, false, null]);
  assert.equal(negotiated(reset, { type: 'Show', price }).builds, 2);
});

test('a ship draws once, asks for a build and lands it with a count on frames, turns lines, keeps a fit choice until a build, refuses a faint focus, and resets without its line', () => {
  const career = rehearsed('test', 1);
  const opened = shipped(unshipped, { type: 'Open', stop: 2 });
  assert.equal(shipLine(opened, 5), 'rudder');
  const shown = shipped(opened, {
    type: 'Show',
    line: 'rudder',
    view: shipView(career, 'rudder'),
    at: 0,
  });
  assert.deepEqual(
    [shown.drawn, shown.framed, shown.builds, shown.priced],
    [true, 1, 1, true]
  );
  assert.equal(shipLine(shown, 5), 'mounts');
  const asked = shipped(shown, { type: 'Build', slot: 0 });
  assert.deepEqual(asked.asked?.command, {
    type: 'Build',
    team: 0,
    slot: 0,
    line: 'rudder',
  });
  const done = apply(career, asked.asked!.command);
  assert.ok(done.ok);
  const landed = shipped(asked, {
    type: 'Show',
    line: 'rudder',
    view: shipView(done.state, 'rudder'),
    at: 100,
  });
  assert.deepEqual(
    [landed.acted, landed.landed?.kind, landed.count?.id, landed.frames],
    [null, 'build', 'fitted-0', true]
  );
  const half = shipped(landed, {
    type: 'Frame',
    at: 100 + MOTION.number.ms / 2,
  });
  assert.deepEqual([half.count?.t, half.frames], [0.5, true]);
  const whole = shipped(half, { type: 'Frame', at: 100 + MOTION.number.ms });
  assert.deepEqual([whole.count?.t, whole.frames], [1, false]);
  assert.equal(
    shipped(whole, {
      type: 'Show',
      line: 'rudder',
      view: shipView(done.state, 'rudder'),
      at: 900,
    }),
    whole
  );
  const turned = shipped(landed, {
    type: 'Show',
    line: 'gun',
    view: shipView(done.state, 'gun'),
    at: 200,
  });
  assert.deepEqual(
    [turned.line, turned.turn, turned.builds, turned.count, turned.frames],
    ['gun', 'prev', 2, null, false]
  );
  const kind = turned.view!.rows[0].fits![1].kind;
  const fit = shipped(turned, { type: 'Fit', slot: 0, kind });
  assert.deepEqual(
    [fit.chosen, fit.fitting],
    [[kind, null], { slot: 0, index: 1 }]
  );
  assert.deepEqual(shipped(fit, { type: 'Build', slot: 0 }).asked?.command, {
    type: 'FitGun',
    team: 0,
    slot: 0,
    kind,
  });
  const refused = shipped(shipped(fit, { type: 'Pick', kind, i: 1 }), {
    type: 'Refused',
    id: 'kind-1',
  });
  assert.deepEqual([refused.acted, refused.refused], [null, { id: 'kind-1' }]);
  const faint = {
    ...fit,
    view: { ...fit.view!, focus: { ...fit.view!.focus, faint: true } },
  };
  const noFocus = shipped(faint, { type: 'Focus' });
  assert.deepEqual(
    [noFocus.asked, noFocus.refused],
    [fit.asked, { id: 'focus' }]
  );
  const reset = shipped(landed, { type: 'Reset' });
  assert.deepEqual(
    [reset.drawn, reset.view, reset.line, reset.count, reset.priced],
    [false, null, 'rudder', null, true]
  );
});

test('a paper refuses its continue until ready, wakes it only once and only when shown, reads after, and counts each throw and toss', () => {
  const view = {} as PaperView;
  const early = papered(unpapered, { type: 'Ready' });
  assert.deepEqual([early.waiting, early.wakes], [false, 0]);
  const shown = papered(unpapered, { type: 'Show', view });
  assert.deepEqual([shown.shows, shown.waiting], [1, true]);
  const refused = papered(shown, { type: 'Continue' });
  assert.deepEqual([refused.refusals, refused.reads], [1, 0]);
  const ready = papered(refused, { type: 'Ready' });
  assert.deepEqual([ready.waiting, ready.wakes], [false, 1]);
  assert.equal(papered(ready, { type: 'Ready' }), ready);
  const read = papered(ready, { type: 'Continue' });
  assert.deepEqual([read.refusals, read.reads], [1, 1]);
  const tossed = papered(read, { type: 'Hide' });
  assert.deepEqual([tossed.tosses, tossed.view], [1, view]);
  const again = papered(tossed, { type: 'Show', view });
  assert.deepEqual([again.shows, again.waiting], [2, false]);
});

test('a new career sheet prices each edit, lands each roll by its own wait, cancels rolls on a reopen, refuses a start without options, arms a second tap, disarms when faint and leaves once', () => {
  const price = (form: NewCareerForm | null) =>
    newCareerView(form, { rolled: 'first', existing: true });
  const opened = careered(uncareered, { type: 'Open', price });
  assert.deepEqual([opened.opens, opened.view?.form.seed], [1, 'first']);
  const rolled = careered(
    careered(opened, { type: 'Roll', seed: 'one', at: 0 }),
    { type: 'Roll', seed: 'two', at: 10 }
  );
  assert.deepEqual(Object.keys(rolled.waits), ['roll-1', 'roll-2']);
  assert.deepEqual(rolled.waits['roll-1'], {
    at: MOTION.roll.land,
    as: 'roll lands',
  });
  const one = careered(rolled, { type: 'Woke', name: 'roll-1', at: 1 });
  assert.deepEqual(
    [one.view?.form.seed, one.landed, Object.keys(one.waits)],
    ['one', { seed: 'one' }, ['roll-2']]
  );
  assert.equal(careered(one, { type: 'Woke', name: 'roll-1', at: 2 }), one);
  const reopened = careered(rolled, { type: 'Open', price });
  assert.deepEqual([reopened.waits, reopened.rolling], [{}, {}]);
  const empty = careered(opened, { type: 'Typed', key: 'name', value: '' });
  assert.equal(empty.view?.options, null);
  assert.equal(careered(empty, { type: 'Start' }).refusals, 1);
  const armed = careered(opened, { type: 'Start' });
  assert.deepEqual([armed.armed, armed.leaving], [true, false]);
  assert.equal(
    careered(armed, { type: 'Typed', key: 'name', value: '' }).armed,
    false
  );
  assert.equal(careered(armed, { type: 'Disarm' }).armed, false);
  const leaving = careered(armed, { type: 'Start' });
  assert.deepEqual([leaving.armed, leaving.leaving], [false, true]);
  assert.equal(careered(leaving, { type: 'Start' }), leaving);
  const dyed = careered(opened, { type: 'Pick', kind: 'dye', i: 3 });
  assert.deepEqual(
    [dyed.view?.form.livery.dye, dyed.view?.form.dyed],
    [3, true]
  );
});
