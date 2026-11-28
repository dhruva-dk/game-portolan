import type { Said } from '../uncle.ts';

export type SeaFacts = {
  live: boolean;
  sunk: boolean;
  near: boolean;
  gust: number;
  hit: boolean;
  sea: number;
  closing: boolean;
  offered: boolean;
};

const afloat = (f: SeaFacts) => f.live && !f.sunk;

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
    if: (f) => afloat(f) && f.near,
    closes: 'fire',
  },
  {
    id: 'gust',
    at: 'gust',
    says: 'Tap for a sprint.',
    if: (f) => afloat(f) && f.near && f.gust >= 1,
    closes: 'gust',
  },
  {
    id: 'heal',
    at: 'heal',
    says: "That's a heal. Tap it when you're hurt.",
    if: (f) => afloat(f) && f.hit,
    closes: 'heal',
  },
  {
    id: 'home',
    at: 'sea',
    says: "That's our water. More water, faster shield.",
    if: (f) => afloat(f) && f.sea > 0,
  },
  {
    id: 'storm',
    at: 'storm',
    says: "Storm's closing. Stay inside the ring.",
    if: (f) => afloat(f) && f.closing,
  },
  {
    id: 'sunk',
    at: 'watch',
    says: 'Happens to everyone. Mostly me.',
    if: (f) => f.sunk && f.offered,
    closes: 'watch',
  },
];
