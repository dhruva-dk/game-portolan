import type { Said } from '../uncle.ts';
import type { OpponentsView } from '../views/opponents.ts';

export const OPPONENTS: readonly Said<OpponentsView>[] = [
  {
    id: 'table',
    at: 'row',
    says: 'Everyone, by points. Tap a team for a look.',
    closes: 'row',
  },
  {
    id: 'points',
    at: 'points',
    says: 'Top forty places score. Plus two a sinking.',
  },
  {
    id: 'strength',
    at: 'strength',
    says: "The bar's their ship, as best we know.",
  },
  {
    id: 'sheetShips',
    at: 'columns',
    says: 'Their parts against ours. Clears up as we race.',
  },
  {
    id: 'report',
    at: 'report',
    says: 'A report shows true numbers. Till winter.',
    closes: 'report',
  },
  {
    id: 'poach',
    at: 'approach',
    says: 'Approach to poach. We pay their clause.',
  },
  {
    id: 'owner',
    at: 'owner',
    says: "Owners sail their own ship. Nerve's their spending.",
  },
];
