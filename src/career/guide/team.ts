import type { Said } from '../guide.ts';
import type { Role } from '../state.ts';
import type { SeatView, TeamView } from '../views/team.ts';

const EXPIRING = 3;

const seat = (v: TeamView, role: Role): SeatView | undefined =>
  v.seats.find((one) => one.role === role);

const holds = (v: TeamView, role: Role) =>
  seat(v, role)?.card?.who === 'person';

const dealing = (v: TeamView) => v.seats.some((one) => one.deal.length > 0);

const expiring = (v: TeamView) =>
  v.seats.find(
    (one) => one.card?.who === 'person' && (one.card.racesLeft ?? 0) <= EXPIRING
  );

export const TEAM: readonly Said<TeamView>[] = [
  {
    id: 'seats',
    at: 'seats',
    says: 'Three seats. Driver, designer, mechanic.',
  },
  {
    id: 'uncleSeat',
    at: 'card-driver',
    says: "That's me sailing our second ship. Replace me when you can.",
    if: (v) => seat(v, 'driver')?.card?.who === 'standIn',
  },
  {
    id: 'candidates',
    at: 'deal',
    says: 'These ones will talk to us. Tap one.',
    if: dealing,
    closes: 'deal',
  },
  {
    id: 'scouting',
    at: 'scout',
    says: 'The spyglass seat gets new faces after every race.',
    closes: 'scout',
  },
  {
    id: 'stars',
    at: 'stars',
    says: 'Stars are overall skill. Half stars count.',
    if: (v) => v.seats.some((one) => one.card?.who === 'person'),
  },
  {
    id: 'driverJob',
    at: 'card-driver',
    says: 'A driver sails our second ship. Stats are habits.',
    if: (v) => holds(v, 'driver'),
  },
  {
    id: 'loops',
    at: 'stat-territory',
    says: 'Under eight territory, they never try to claim water.',
    if: (v) => holds(v, 'driver'),
  },
  {
    id: 'mechanicJob',
    at: 'card-mechanic',
    says: 'Mechanic: shield, heals, cheaper builds, less rot.',
    if: (v) => holds(v, 'mechanic'),
  },
  {
    id: 'reputation',
    at: 'deal',
    says: 'Better people want a better team. Climb first.',
    if: dealing,
  },
  {
    id: 'expiring',
    at: (v) => `card-${expiring(v)?.role ?? 'driver'}`,
    says: "Contract's nearly up. Renew or lose them.",
    if: (v) => expiring(v) !== undefined,
    closes: 'renew',
  },
  {
    id: 'renew',
    at: 'renew',
    says: 'Renewal opens ten races before a contract ends.',
  },
  {
    id: 'release',
    at: 'release',
    says: 'Letting go costs half their remaining pay.',
  },
];
