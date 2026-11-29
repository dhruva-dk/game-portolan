import type { Said } from '../guide.ts';
import type { DealView } from '../views/deal.ts';
import type { NegotiationView } from '../views/negotiation.ts';

export const DEAL: readonly Said<DealView>[] = [
  {
    id: 'lock',
    at: 'negotiate',
    says: 'Offer one and the others walk.',
    closes: 'negotiate',
  },
  {
    id: 'approach',
    at: 'approach',
    says: '500 puts anyone top of the next list.',
  },
];

export const NEGOTIATION: readonly Said<NegotiationView>[] = [
  {
    id: 'terms',
    at: 'wage',
    says: 'Wage, seasons, fee, clause. Push any of them.',
    closes: 'wage',
  },
  {
    id: 'seasons',
    at: 'seasons',
    says: 'Everyone has a length they like best.',
  },
  { id: 'fee', at: 'fee', says: 'A fee counts half again what wage does.' },
  {
    id: 'clause',
    at: 'clause',
    says: 'Clause is what a rival pays to steal them.',
  },
  {
    id: 'counter',
    at: 'accept',
    says: "That's a counter. Take it or try again.",
    if: (v) => v.answer === 'countered',
    closes: 'accept',
  },
  {
    id: 'tries',
    at: 'attempts',
    says: 'Three tries each. Then they stop listening.',
    if: (v) => v.attempts.used > 0 && v.answer !== 'signed',
  },
  {
    id: 'reserve',
    at: 'offer',
    says: 'We must keep three races of wages in the bank.',
    if: (v) => !v.cost.funds,
  },
];
