import type { Sea } from '../snapshot.ts';

const NONE = -1;

interface Reading {
  fresh: boolean;
  missed: boolean;
  from: number;
}

export interface Cursor {
  generation: number;
  seq: number;
  readonly reading: Reading;
}

export const cursorOf = (): Cursor => ({
  generation: NONE,
  seq: 0,
  reading: { fresh: false, missed: false, from: 0 },
});

export function readSea(c: Cursor, sea: Sea | undefined): Readonly<Reading> {
  const reading = c.reading;
  if (!sea) {
    reading.fresh = c.generation !== NONE;
    reading.missed = false;
    reading.from = 0;
    c.generation = NONE;
    c.seq = 0;
    return reading;
  }
  const fresh = sea.generation !== c.generation;
  if (fresh) {
    c.generation = sea.generation;
    c.seq = 0;
  }
  const log = sea.changes;
  let from = log.length;
  while (from > 0 && log[from - 1].seq > c.seq) from--;
  reading.fresh = fresh;
  reading.missed =
    !fresh &&
    sea.seq > c.seq &&
    (from === log.length || log[from].seq !== c.seq + 1);
  reading.from = from;
  c.seq = sea.seq;
  return reading;
}
