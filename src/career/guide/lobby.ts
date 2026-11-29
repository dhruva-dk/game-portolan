import type { Said } from '../guide.ts';
import { REPOSSESSION } from '../tuning.ts';
import type { LobbyView } from '../views/lobby.ts';

const raced = (v: LobbyView, n: number) => (v.race?.race ?? 0) > n;

export const LOBBY: readonly Said<LobbyView>[] = [
  {
    id: 'opening',
    at: 'uncle',
    says: "I'm Uncle. I'll show you the ropes for three races.",
  },
  {
    id: 'welcome',
    at: 'standing',
    says: "Forty teams. We're fortieth. Up is the only way.",
    if: (v) => v.standing.place === v.standing.of,
    closes: 'standing',
  },
  {
    id: 'designer',
    at: 'team',
    says: 'Without a designer, nothing on the ship improves. Hire one.',
    if: (v) => !v.designer,
    closes: 'team',
  },
  {
    id: 'shipFirst',
    at: 'ship',
    says: 'Now tell them what to work on.',
    if: (v) => v.designer,
    closes: 'ship',
  },
  {
    id: 'sail',
    at: 'sail',
    says: "Ready? Sail. I'll take the other ship.",
    closes: 'sail',
  },
  {
    id: 'sponsorsNow',
    at: 'sponsors',
    says: 'Sponsors pay every race. Sign one.',
    if: (v) => raced(v, 1),
    closes: 'sponsors',
  },
  {
    id: 'buildNow',
    at: 'ship',
    says: 'The design moved on. Build it onto the ship.',
    if: (v) => raced(v, 1) && v.buildable,
    closes: 'ship',
  },
  {
    id: 'spyglass',
    at: 'team',
    says: "Move the spyglass to Mechanic. See who's out there.",
    if: (v) => raced(v, 2),
    closes: 'team',
  },
  {
    id: 'money',
    at: 'money',
    says: 'Our money. Wages leave after every race.',
    if: (v) => raced(v, 1),
  },
  {
    id: 'next',
    at: 'next',
    says: 'Next planet. Tap it for a look.',
    if: (v) => raced(v, 1),
    closes: 'next',
  },
  {
    id: 'race',
    at: 'race',
    says: 'Ten races a season. Then winter.',
    if: (v) => raced(v, 1),
  },
  {
    id: 'moved',
    at: 'moved',
    says: "The arrow's how far we moved last race.",
    if: (v) => v.standing.moved !== 0,
  },
  {
    id: 'debt',
    at: 'money',
    says: "We're in the red. They charge five percent.",
    if: (v) => v.money.balance < 0,
  },
  {
    id: 'brink',
    at: 'money',
    says: 'Under minus ten thousand, they take everything.',
    if: (v) => v.money.balance < REPOSSESSION.below / 2,
  },
  {
    id: 'shop',
    at: 'team',
    says: 'Every seat has fresh faces now. Go shopping.',
    if: (v) => v.race === null,
    closes: 'team',
  },
  {
    id: 'winter',
    at: 'winter',
    says: 'Winter. Parts rot, people age. Shop for staff.',
    if: (v) => v.race === null,
  },
];
