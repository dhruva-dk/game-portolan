import { stopwatch } from './stopwatch.ts';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { outDir, writeJson } from './out.ts';
import type { CareerScenario } from './career/career.ts';
import { runCareerScenario } from './career/careers.ts';
import { runDuels, type DuelScenario } from './app/duel.ts';
import { joinedHash } from './sim/figures.ts';
import { runMatch, type MatchScenario, type Summary } from './app/match.ts';
import { CORES, runPool } from './app/pool.ts';
import {
  pooled,
  printDuel,
  printDuelStart,
  printDuelTally,
  printMatch,
  printPooled,
} from './app/print.ts';
import { runTerrain, type TerrainScenario } from './render/terrain.ts';

type Scenario = MatchScenario | DuelScenario | TerrainScenario | CareerScenario;

export const USAGE =
  'usage: npm run sim -- <scenario | file.json> [--seed n] [--planet n] [--runs n] [--seconds n] [--seasons n] [--workers n] [--standin] [--subject name] [--levels a,b] [--stats a,b] [--gunnery a,b]';

const BOXES_WITH_SCENARIOS = ['app', 'career', 'render'];
const RUN_DIGITS = 2;
const USAGE_CODE = 2;
const FAILED_CODE = 1;

export interface Outcome {
  code: number;
  error: string | null;
}

interface Flags {
  seed?: string;
  planet?: string;
  runs: string;
  seconds?: string;
  workers: string;
  subject?: string;
  seasons?: string;
  standin: boolean;
  levels?: string;
  stats?: string;
  gunnery?: string;
}

interface Asked {
  flags: Flags;
  seed: number | undefined;
  word: string | undefined;
  runs: number;
  subject: string;
}

const num = (s: string | undefined) =>
  s === undefined ? undefined : Number(s);

function flagsOf(args: readonly string[]) {
  return parseArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      seed: { type: 'string' },
      planet: { type: 'string' },
      runs: { type: 'string', default: '1' },
      seconds: { type: 'string' },
      workers: { type: 'string', default: String(CORES) },
      subject: { type: 'string' },
      seasons: { type: 'string' },
      standin: { type: 'boolean', default: false },
      levels: { type: 'string' },
      stats: { type: 'string' },
      gunnery: { type: 'string' },
    },
  });
}

function pathOf(named: string): string {
  const scenarios = BOXES_WITH_SCENARIOS.map((box) =>
    join(import.meta.dirname, box, 'scenarios', `${named}.json`)
  );
  return named.endsWith('.json')
    ? named
    : (scenarios.find((file) => existsSync(file)) ?? scenarios[0]);
}

async function matchFailing(
  sc: MatchScenario,
  { flags: a, seed, word, runs, subject }: Asked
): Promise<boolean> {
  const one: MatchScenario = {
    ...sc,
    ...(seed !== undefined && word === undefined && { match: seed }),
    ...(word !== undefined && { seed: word }),
    ...(a.planet !== undefined && { planet: Number(a.planet) }),
    ...(a.seconds !== undefined && { seconds: Number(a.seconds) }),
    ...(a.gunnery !== undefined && {
      career: false,
      gunnery: a.gunnery.split(',').map(Number) as [number, number],
    }),
  };
  const dir = outDir(subject, { scenario: one, runs });
  if (runs <= 1) {
    const s = runMatch(one, dir);
    printMatch(one, s, dir);
    return s.invariants.broken > 0;
  }
  const from = one.match ?? 1;
  const jobs = Array.from({ length: runs }, (_, k) => {
    const sub = join(
      dir,
      `run-${String(k + 1).padStart(RUN_DIGITS, '0')}-match-${from + k}`
    );
    mkdirSync(sub);
    const scenario =
      word === undefined
        ? { ...one, match: from + k }
        : {
            ...one,
            match: from + k,
            seed: k === 0 ? word : `${word}-${k + 1}`,
          };
    return { scenario, dir: sub };
  });
  console.log(
    `${runs} matches on ${Math.min(Number(a.workers), runs)} workers`
  );
  const began = stopwatch();
  const all: Summary[] = await runPool(jobs, {
    workers: Number(a.workers),
    done: (s, job, n) =>
      console.log(
        `  ${n}/${runs} match ${job.scenario.match}: ${s.end} at ${s.seconds} s, ${s.left.length} left, hash ${s.hash}, ` +
          `${s.invariants.broken} broken  ${job.dir}`
      ),
  });
  const p = pooled(all);
  writeJson(join(dir, 'pooled.json'), p);
  printPooled(p, joinedHash(p.hashes), began.took(), dir);
  return all.some((s) => s.invariants.broken > 0);
}

function duelFailing(
  sc: DuelScenario,
  { flags: a, seed, runs, subject }: Asked
): boolean {
  const levels = a.levels?.split(',').map(Number),
    stats = a.stats?.split(',').map(Number);
  const ship = (i: number) => ({
    ...sc.ships[i],
    ...(levels && { levels: levels[i] }),
    ...(stats && { stats: stats[i] }),
  });
  const one: DuelScenario = {
    ...sc,
    ...(seed !== undefined && { match: seed }),
    ...(a.planet !== undefined && { planet: Number(a.planet) }),
    ships: [ship(0), ship(1)],
  };
  const dir = outDir(subject, { scenario: one, runs });
  printDuelStart(one, runs);
  const began = stopwatch();
  const { duels, tally } = runDuels(one, runs, dir, printDuel);
  writeJson(join(dir, 'duels.json'), { tally, duels });
  printDuelTally(
    one,
    tally,
    joinedHash(duels.map((d) => d.hash)),
    began.took(),
    dir
  );
  return false;
}

function terrainFailing(
  sc: TerrainScenario,
  { seed, subject }: Asked
): boolean {
  const one: TerrainScenario = {
    ...sc,
    ...(seed !== undefined && { seeds: [seed] }),
  };
  const dir = outDir(subject, { scenario: one });
  return !runTerrain(one, dir);
}

async function failing(sc: Scenario, asked: Asked): Promise<boolean | null> {
  if (sc.kind === 'match') return matchFailing(sc, asked);
  if (sc.kind === 'duel') return duelFailing(sc, asked);
  if (sc.kind === 'season' || sc.kind === 'career') {
    const a = asked.flags;
    await runCareerScenario(sc, {
      seed: a.seed,
      runs: asked.runs,
      seasons: num(a.seasons),
      workers: Number(a.workers),
      standin: a.standin,
      subject: asked.subject,
    });
    return false;
  }
  if (sc.kind === 'terrain') return terrainFailing(sc, asked);
  return null;
}

export async function cli(args: readonly string[]): Promise<Outcome> {
  const { values: flags, positionals } = flagsOf(args);
  const named = positionals[0];
  if (!named) return { code: USAGE_CODE, error: USAGE };
  const path = pathOf(named);
  const sc: Scenario = JSON.parse(readFileSync(path, 'utf8'));
  const seed = num(flags.seed);
  const asked: Asked = {
    flags,
    seed,
    word: seed !== undefined && !Number.isFinite(seed) ? flags.seed : undefined,
    runs: Number(flags.runs),
    subject: flags.subject ?? basename(named, '.json'),
  };
  const failed = await failing(sc, asked);
  if (failed === null)
    return {
      code: USAGE_CODE,
      error: `${path}: no kind (match, duel, season, career or terrain)`,
    };
  return { code: failed ? FAILED_CODE : 0, error: null };
}

if (import.meta.main) {
  const { code, error } = await cli(process.argv.slice(2));
  if (error) console.error(error);
  process.exit(code);
}
