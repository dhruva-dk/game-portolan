import type { Said } from './said.ts';

const GOAL_AFTER = 10;
const WINGMAN_AFTER = 15;
const PAINT_AFTER = 20;
const GUST_AFTER = 25;

export type SeaFacts = {
  live: boolean;
  sunk: boolean;
  offered: boolean;
  watching: boolean;
  time: number;
  near: boolean;
  locked: boolean;
  sprint: boolean;
  refused: boolean;
  looped: boolean;
  crate: boolean;
  took: boolean;
  struck: boolean;
  healing: boolean;
  rare: boolean;
  closing: boolean;
  final: boolean;
  outside: boolean;
  wiped: boolean;
  wide: boolean;
  aground: boolean;
  smoking: boolean;
  rammed: boolean;
  cut: boolean;
};

const afloat = (f: SeaFacts) => f.live && !f.sunk;
const when =
  (holds: (f: SeaFacts) => boolean) =>
  (f: SeaFacts): boolean =>
    afloat(f) && holds(f);

export const SEA: readonly Said<SeaFacts>[] = [
  {
    id: 'steer',
    at: 'stick',
    says: 'Thumb here. Point where you want to go.',
    if: afloat,
    closes: 'steer',
  },
  {
    id: 'fire',
    at: 'fire',
    says: 'Hold to fire. Drag to aim.',
    if: when((f) => f.near),
    closes: 'fire',
  },
  {
    id: 'lock',
    at: 'reticle',
    says: 'Gold sight: locked on. Fire.',
    if: when((f) => f.locked),
    closes: 'fire',
  },
  {
    id: 'goal',
    at: 'afloat',
    says: 'Eighty ships. Outlast them. Sink some on the way.',
    if: when((f) => f.time >= GOAL_AFTER),
  },
  {
    id: 'wingman',
    at: 'wingman',
    says: "That's me. Same sails. Your shots can't hurt me.",
    if: when((f) => f.time >= WINGMAN_AFTER),
  },
  {
    id: 'paint',
    at: 'sea',
    says: "Sail out, loop back. Inside the loop's ours.",
    if: when((f) => f.time >= PAINT_AFTER && !f.looped),
  },
  {
    id: 'home',
    at: 'sea',
    says: 'Our share. Even a little feeds the shield.',
    if: when((f) => f.looped),
  },
  {
    id: 'healSeen',
    at: 'crate',
    says: 'Glowing crate. Sail over it, it patches us up.',
    if: when((f) => f.crate && !f.took),
  },
  {
    id: 'heal',
    at: 'heal',
    says: "Tap it when you're hurt.",
    if: when((f) => f.took),
    closes: 'heal',
  },
  {
    id: 'gust',
    at: 'gust',
    says: 'Tap for a sprint. Spoils your aim, mind.',
    if: when((f) => f.time >= GUST_AFTER && f.sprint),
    closes: 'gust',
  },
  {
    id: 'notch',
    at: 'gust',
    says: 'Needs a third of a charge to go.',
    if: when((f) => f.refused),
  },
  {
    id: 'shield',
    at: 'shield',
    says: 'Shield starts empty. It fills while we hold water.',
    if: when((f) => f.struck),
  },
  {
    id: 'healSlow',
    at: 'heal',
    says: 'Healing slows us. Pick your moment.',
    if: when((f) => f.healing),
  },
  {
    id: 'rarity',
    at: 'heal',
    says: "Brighter heal, bigger fix. Gold's a full refit.",
    if: when((f) => f.rare),
  },
  {
    id: 'storm',
    at: 'storm',
    says: "Storm's closing. Stay inside the ring.",
    if: when((f) => f.closing),
  },
  {
    id: 'map',
    at: 'map',
    says: "Map. The inner ring's where the storm's going.",
    if: when((f) => f.closing),
  },
  {
    id: 'outside',
    at: 'vitals',
    says: "Outside the ring the shield won't save us.",
    if: when((f) => f.outside),
  },
  {
    id: 'wiped',
    at: 'sea',
    says: 'The storm eats any water outside the ring.',
    if: when((f) => f.wiped),
  },
  {
    id: 'range',
    at: 'reticle',
    says: 'Too far. Get closer.',
    if: when((f) => f.wide),
  },
  {
    id: 'land',
    at: 'reticle',
    says: 'Land stops shots. Theirs too.',
    if: when((f) => f.aground),
  },
  {
    id: 'smoke',
    at: 'vitals',
    says: "We're smoking. Heal or run.",
    if: when((f) => f.smoking),
    closes: 'heal',
  },
  {
    id: 'ram',
    at: 'vitals',
    says: 'Rams hurt both. Faster and bow-first hurts less.',
    if: when((f) => f.rammed),
  },
  {
    id: 'cut',
    at: 'vitals',
    says: 'They cut our rigging. Slow for a bit.',
    if: when((f) => f.cut),
  },
  {
    id: 'final',
    at: 'storm',
    says: "Last ring. Three minutes, then it's settled.",
    if: when((f) => f.final),
  },
  {
    id: 'sunk',
    at: 'watch',
    says: 'Happens to everyone. Mostly me.',
    if: (f) => f.sunk && f.offered,
  },
  {
    id: 'watch',
    at: 'watch',
    says: 'Watch the rest, or skip to the result.',
    if: (f) => f.sunk && f.offered,
    closes: 'watch',
  },
  {
    id: 'switch',
    at: 'next-ship',
    says: 'Arrows switch ships.',
    if: (f) => f.watching,
    closes: 'next',
  },
];
