import { Worker } from 'node:worker_threads';
import type { CareerState } from '../../src/career/state.ts';
import type { CareerRun, Told } from './career.ts';

type Message = { told?: Told; state?: CareerState; error?: string };

interface Pool {
  readonly runs: readonly CareerRun[];
  readonly tell: (run: number, told: Told) => void;
  readonly out: CareerState[];
  readonly workers: Worker[];
  readonly resolve: (states: CareerState[]) => void;
  readonly reject: (e: Error) => void;
  next: number;
  finished: number;
}

interface Hand {
  readonly w: Worker;
  at: number;
}

function fail(p: Pool, e: Error) {
  for (const w of p.workers) void w.terminate();
  p.reject(e);
}

function feed(p: Pool, h: Hand) {
  if (p.next >= p.runs.length) return void h.w.terminate();
  h.at = p.next++;
  h.w.postMessage(p.runs[h.at]);
}

function heard(p: Pool, h: Hand, m: Message) {
  if (m.told) return p.tell(h.at, m.told);
  if (m.error || m.state === undefined)
    return fail(
      p,
      new Error(`career ${p.runs[h.at].seed}: ${m.error ?? 'no state'}`)
    );
  p.out[h.at] = m.state;
  if (++p.finished === p.runs.length) {
    for (const k of p.workers) void k.terminate();
    p.resolve(p.out);
  } else feed(p, h);
}

function started(p: Pool) {
  const h: Hand = {
    w: new Worker(new URL('./worker.ts', import.meta.url)),
    at: -1,
  };
  p.workers.push(h.w);
  h.w.on('message', (m: Message) => heard(p, h, m));
  h.w.on('error', (e: Error) => fail(p, e));
  feed(p, h);
}

export function runCareers(
  runs: readonly CareerRun[],
  workers: number,
  tell: (run: number, told: Told) => void = () => {}
): Promise<CareerState[]> {
  return new Promise((resolve, reject) => {
    const p: Pool = {
      runs,
      tell,
      out: new Array<CareerState>(runs.length),
      workers: [],
      resolve,
      reject,
      next: 0,
      finished: 0,
    };
    if (runs.length === 0) return resolve(p.out);
    for (let i = 0; i < Math.min(Math.max(1, workers), runs.length); i++)
      started(p);
  });
}
