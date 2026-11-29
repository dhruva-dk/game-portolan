import { closings, type StormTable } from '../../src/sim/storm.ts';

export const closedBy = (table: StormTable): number =>
  closings(table).at(-1) ?? 0;
