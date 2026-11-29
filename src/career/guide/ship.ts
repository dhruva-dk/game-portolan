import type { Said } from '../guide.ts';
import type { GunKind } from '../../sim/gun-kinds.ts';
import type { Line } from '../state.ts';
import { LEAGUE } from '../tuning.ts';
import type { ShipView } from '../views/ship.ts';

const seated = (v: ShipView) => v.designer !== null;

const raced = (v: ShipView) => (v.race ?? 0) > 1;

const stop = (line: Line, says: string): Said<ShipView> => ({
  id: line,
  at: `head-${line}`,
  says,
});

const gun = (kind: GunKind, says: string): Said<ShipView> => ({
  id: kind,
  at: `gun-${kind}`,
  says,
  if: (v) => v.pick === kind,
});

export const SHIP: readonly Said<ShipView>[] = [
  {
    id: 'design',
    at: 'design',
    says: "Top number's the design. Best we can build.",
  },
  { id: 'fitted', at: 'rows', says: 'These rows are what each ship has on.' },
  { id: 'ghost', at: 'ghost', says: "The pale bit's what a build adds." },
  {
    id: 'build',
    at: 'build',
    says: 'Build brings a ship up to the design. All of it.',
    closes: 'build',
  },
  {
    id: 'focus',
    at: 'focus',
    says: "Focus doubles one part's growth. Pick one.",
    if: seated,
    closes: 'focus',
  },
  {
    id: 'gain',
    at: 'gain',
    says: "That's what the designer adds each race.",
    if: seated,
  },
  {
    id: 'noDesigner',
    at: 'focus',
    says: 'No designer, no progress. Hire one.',
    if: (v) => !seated(v),
  },
  {
    id: 'idle',
    at: 'focus',
    says: "No focus wastes the designer's best work.",
    if: (v) => seated(v) && raced(v) && !v.stops.some((s) => s.focused),
    closes: 'focus',
  },
  {
    id: 'stops',
    at: 'stops',
    says: 'Seven parts. Tap one, or the arrows.',
    closes: 'stop',
  },
  stop('sails', 'Sails is top speed.'),
  stop('rigging', 'Rigging is pickup, and how long you sprint.'),
  stop('rudder', 'Rudder is how sharp we turn.'),
  stop('hull', 'Hull is how much beating we take.'),
  stop('keel', 'Keel tightens our shots.'),
  stop('mounts', "Mounts reload faster. They don't fire faster."),
  stop('gun', 'Gun level is damage, for whichever gun it is.'),
  { id: 'kinds', at: 'kinds', says: 'Five guns, each with its own level.' },
  {
    id: 'pick',
    at: 'pick',
    says: "Tap a gun and I'll put the designer on it.",
    closes: 'kind',
  },
  {
    id: 'still',
    at: 'still',
    says: 'The others stand still till we pick them.',
  },
  {
    id: 'fit',
    at: 'fits',
    says: 'Tap a gun here to fit it to this ship.',
    closes: 'fit',
  },
  {
    id: 'refit',
    at: 'refit',
    says: 'A new gun is built from scratch. Swapping back costs again.',
  },
  {
    id: 'downgrade',
    at: 'downgrade',
    says: "Red means weaker than what we've got.",
  },
  gun('cannon', 'Cannon. Good at everything, best at nothing.'),
  gun('scatter', 'Scatter. Close range. Cuts their rigging.'),
  gun('repeater', 'Repeater. Small shots, lots of them.'),
  gun('harpoon', 'Harpoon. One big hit, from far. Slow to wind up.'),
  gun('mortar', 'Mortar. Lobs over land. Useless up close.'),
  {
    id: 'lateBuild',
    at: 'build',
    says: 'Parts rot in winter. Build after, not before.',
    if: (v) =>
      (v.race ?? 0) >= LEAGUE.racesPerSeason - 1 &&
      v.rows.some((row) => !row.build.faint),
  },
  { id: 'paint', at: 'paint', says: "Paint's 1,000. Pure vanity. I approve." },
];
