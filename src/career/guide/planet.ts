import type { Said } from '../guide.ts';
import type { PlanetView } from '../views/planet.ts';

export const PLANET: readonly Said<PlanetView>[] = [
  {
    id: 'ring',
    at: 'ring',
    says: "That line's the first storm ring. Start inside it.",
  },
  { id: 'berths', at: 'berths', says: "That's us. We start side by side." },
  {
    id: 'stormSpeed',
    at: 'storm',
    says: 'More storm stars, faster storm. Shorter race.',
  },
  {
    id: 'healStars',
    at: 'heals',
    says: 'More heal stars, more heals floating about.',
  },
];
