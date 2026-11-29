import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { MatchScenario, Summary } from './match.ts';

export const CORES = Math.max(1, availableParallelism() - 1);

export interface Job {
  scenario: MatchScenario;
  dir: string;
}

interface Options {
  workers?: number;
  timeout?: number;
  done?: (s: Summary, job: Job, n: number) => void;
}

interface Pool {
  readonly jobs: readonly Job[];
  readonly timeout: number;
  readonly done: (s: Summary, job: Job, n: number) => void;
  readonly out: Summary[];
  readonly workers: Worker[];
  readonly resolve: (summaries: Summary[]) => void;
  readonly reject: (e: Error) => void;
  next: number;
  finished: number;
}

interface Hand {
  readonly w: Worker;
  at: number;
  timer: ReturnType<typeof setTimeout> | undefined;
}

type Message = { ok?: Summary; error?: string };

function fail(p: Pool, e: Error) {
  for (const w of p.workers) void w.terminate();
  p.reject(e);
}

function feed(p: Pool, h: Hand) {
  if (p.next >= p.jobs.length) return void h.w.terminate();
  h.at = p.next++;
  const dir = p.jobs[h.at].dir;
  h.timer = setTimeout(
    () => fail(p, new Error(`${dir} ran past ${p.timeout} ms`)),
    p.timeout
  );
  h.w.postMessage(p.jobs[h.at]);
}

function heard(p: Pool, h: Hand, m: Message) {
  clearTimeout(h.timer);
  if (m.error || m.ok === undefined)
    return fail(p, new Error(`${p.jobs[h.at].dir}: ${m.error ?? 'no result'}`));
  p.out[h.at] = m.ok;
  p.done(m.ok, p.jobs[h.at], ++p.finished);
  if (p.finished === p.jobs.length) {
    for (const k of p.workers) void k.terminate();
    p.resolve(p.out);
  } else feed(p, h);
}

function started(p: Pool) {
  const h: Hand = {
    w: new Worker(new URL('./worker.ts', import.meta.url)),
    at: -1,
    timer: undefined,
  };
  p.workers.push(h.w);
  h.w.on('message', (m: Message) => heard(p, h, m));
  h.w.on('error', (e: Error) => fail(p, e));
  feed(p, h);
}

export function runPool(
  jobs: readonly Job[],
  { workers = CORES, timeout = 1_800_000, done = () => {} }: Options = {}
): Promise<Summary[]> {
  return new Promise((resolve, reject) => {
    const p: Pool = {
      jobs,
      timeout,
      done,
      out: new Array<Summary>(jobs.length),
      workers: [],
      resolve,
      reject,
      next: 0,
      finished: 0,
    };
    if (jobs.length === 0) return resolve(p.out);
    for (let i = 0; i < Math.min(workers, jobs.length); i++) started(p);
  });
}
