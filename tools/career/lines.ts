import {
  GUIDE_LINES,
  spokenLine,
  type Facts,
  type Line,
} from '../../src/career/guide.ts';
import type { Said, Spoken } from '../../src/career/guide/said.ts';

export function lineOf<S extends Spoken>(
  screen: S,
  id: string,
  facts: Facts[S]
): Line | null {
  const table: readonly Said<Facts[S]>[] = GUIDE_LINES[screen];
  const line = table.find((one) => one.id === id);
  return line ? spokenLine(screen, line, facts) : null;
}
