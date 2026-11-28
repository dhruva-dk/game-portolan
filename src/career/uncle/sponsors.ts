import type { Said } from '../uncle.ts';
import type { Objective } from '../state.ts';
import type { SponsorsView } from '../views/sponsors.ts';

const offered = (v: SponsorsView, objective: Objective) =>
  [...v.slots, ...v.offers].some((card) => card?.objective === objective);

const goal = (
  objective: Objective,
  id: string,
  says: string
): Said<SponsorsView> => ({
  id,
  at: `goal-${objective}`,
  says,
  if: (v) => offered(v, objective),
});

export const SPONSORS: readonly Said<SponsorsView>[] = [
  {
    id: 'slots',
    at: 'hollow',
    says: 'Three slots. Signed deals stay till they run out.',
    if: (v) => v.slots.some((card) => card === null),
  },
  {
    id: 'pay',
    at: 'fee',
    says: 'Fee every race. Bonus on top if we hit the mark.',
  },
  goal('place', 'place', 'A ship finishes this high or better.'),
  goal('sinkings', 'sinkings', 'Sink this many between us.'),
  goal('sea', 'sea', 'Hold this much water, on average.'),
  goal('bothAfloat', 'afloat', 'Both ships afloat through the fourth ring.'),
  {
    id: 'vanish',
    at: 'offer-0',
    says: 'Unsigned offers go after the next race.',
    if: (v) => v.offers.length > 0,
    closes: 'offer',
  },
];
