import { appendFileSync, readFileSync } from 'node:fs';
import { apply } from '../../src/career/apply.ts';
import { matchSetup } from '../../src/career/fit.ts';
import { YOURS } from '../../src/career/state.ts';
import { seedOf } from '../../src/planet/seeds.ts';
import { createMatch } from '../../src/sim/engine.ts';
import type { DriverStats } from '../../src/sim/setup.ts';
import { STILL } from '../sim/still.ts';
import { worldOf } from '../sim/world.ts';
import { startCareer } from './career.ts';

const BOT: DriverStats = {
  gunnery: 10,
  helm: 10,
  nerve: 10,
  territory: 10,
  stormcraft: 10,
  lookout: 10,
};

type Row = {
  seed: string;
  sailed: 'still' | 'bot';
  place: number;
  ships: number;
  sunkAt: number | null;
  sunkBy: number | null;
  damageTaken: number;
  seconds: number;
  hash: string;
};

function race(seed: string, sailed: Row['sailed']): Row {
  const started = apply(startCareer(seed), { type: 'StartRace', team: YOURS });
  if (!started.ok) throw new Error(`${seed}: the first race was refused`);
  const setup = matchSetup(started.state, {
    hands: sailed === 'still' ? 'player' : BOT,
  });
  const you = setup.ships.findIndex((s) => s.team === YOURS && s.slot === 0);
  const match = createMatch(setup, worldOf(seedOf(setup.planet)).waters);
  while (!match.done) match.step(STILL);
  const result = match.result(),
    mine = result.ships[you];
  return {
    seed,
    sailed,
    place: mine.place,
    ships: result.ships.length,
    sunkAt: mine.sunkAt,
    sunkBy: mine.sunkBy,
    damageTaken: Math.round(mine.damageTaken),
    seconds: Math.round(result.seconds),
    hash: result.hash,
  };
}

const quantile = (sorted: readonly number[], q: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

function summary(files: readonly string[]) {
  const rows = files.flatMap((f) =>
    readFileSync(f, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Row)
  );
  const of = (sailed: Row['sailed']) => {
    const places = rows
      .filter((r) => r.sailed === sailed)
      .map((r) => r.place)
      .sort((a, b) => a - b);
    return {
      races: places.length,
      best: places[0],
      quartile: quantile(places, 0.25),
      median: quantile(places, 0.5),
      worst: places.at(-1),
      top10: places.filter((p) => p <= 10).length,
      top20: places.filter((p) => p <= 20).length,
    };
  };
  return { still: of('still'), bot: of('bot') };
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'race') {
  const [word, from, to, out] = rest;
  for (let k = Number(from); k <= Number(to); k++)
    for (const sailed of ['still', 'bot'] as const) {
      const row = race(`${word}-${k}`, sailed);
      appendFileSync(out, `${JSON.stringify(row)}\n`);
      console.log(JSON.stringify(row));
    }
} else if (command === 'summary') {
  console.log(JSON.stringify(summary(rest), null, 2));
} else {
  throw new Error(
    'usage: passive.ts race <word> <from> <to> <out.jsonl> | passive.ts summary <files…>'
  );
}
