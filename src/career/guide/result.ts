import type { Said } from '../guide.ts';
import type { OffseasonPages } from '../views/offseason.ts';
import type { PaperView } from '../views/paper.ts';
import type { MoneyMark, MoneyView, ResultView } from '../views/result.ts';

export type ResultFacts = { race: ResultView; money: MoneyView };

const row = (v: ResultFacts, kind: MoneyMark['kind']) =>
  v.money.rows.find((one) => one.mark.kind === kind);

const sponsored = (v: ResultFacts, met: boolean) =>
  v.money.rows.some(
    (one) => one.mark.kind === 'sponsor' && one.mark.met === met
  );

const listed = (kind: MoneyMark['kind']) => (v: ResultFacts) =>
  row(v, kind) !== undefined;

const moved = (kind: MoneyMark['kind']) => (v: ResultFacts) =>
  (row(v, kind)?.amount ?? 0) !== 0;

export const RESULT: readonly Said<ResultFacts>[] = [
  {
    id: 'placing',
    at: 'place',
    says: 'Afloat beats sunk. Then sinkings, then water.',
  },
  {
    id: 'scoring',
    at: 'points',
    says: 'Top forty score points. Fortieth gets one.',
  },
  {
    id: 'prize',
    at: 'money-place',
    says: 'Prize money, by where we finished.',
    if: listed('place'),
  },
  {
    id: 'seaMoney',
    at: 'money-sea',
    says: 'Water held at each ring close pays us.',
    if: moved('sea'),
  },
  {
    id: 'sponsorRow',
    at: 'money-sponsor',
    says: 'Sponsor fees, paid now.',
    if: moved('sponsor'),
  },
  {
    id: 'wages',
    at: 'money-wages',
    says: 'Wages. Every race, win or lose.',
    if: listed('wages'),
  },
  {
    id: 'interest',
    at: 'money-interest',
    says: 'Interest. Five percent of what we owe.',
    if: moved('interest'),
  },
  {
    id: 'met',
    at: 'met',
    says: 'Mark hit, bonus paid.',
    if: (v) => sponsored(v, true),
  },
  {
    id: 'missed',
    at: 'missed',
    says: 'Missed. Fee only.',
    if: (v) => sponsored(v, false),
  },
];

export const PAPER: readonly Said<PaperView>[] = [
  {
    id: 'workshop',
    at: 'workshop',
    says: "Designer's progress on our focus. Slow, isn't it?",
    if: (v) => v.workshop !== null,
  },
  {
    id: 'names',
    at: 'link',
    says: "Tap a team's name for a look at them.",
    closes: 'link',
  },
];

export const OFFSEASON: readonly Said<OffseasonPages>[] = [
  {
    id: 'seasonTable',
    at: 'season-table',
    says: 'Final table. Prize money by place.',
  },
  {
    id: 'ageing',
    at: 'people',
    says: 'Everyone ages. Peaks near thirty, then fades.',
  },
  {
    id: 'decay',
    at: 'winter-bars',
    says: 'Designs lose a fifth. Fitted parts, more.',
  },
  {
    id: 'upkeep',
    at: 'winter-bars',
    says: 'No mechanic, so we lost more. Ouch.',
    if: (v) =>
      v.people.seats.some(
        (seat) => seat.role === 'mechanic' && seat.kind === 'empty'
      ),
  },
];
