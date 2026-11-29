import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPool, type Job } from '../../tools/app/pool.ts';

test('a pool of match workers answers each job in its place, and tells each one done as it finishes', async () => {
  const away = mkdtempSync(join(tmpdir(), 'pool-'));
  const jobs: Job[] = [1, 2, 3].map((match) => {
    const dir = join(away, `match-${match}`);
    mkdirSync(dir);
    return { scenario: { kind: 'match', match, seconds: 1 }, dir };
  });
  const finished: number[] = [],
    matches: number[] = [];
  const all = await runPool(jobs, {
    workers: 2,
    done: (_s, job, n) => {
      finished.push(n);
      matches.push(job.scenario.match ?? 0);
    },
  });
  assert.deepEqual(
    all.map((s) => s.end),
    ['out of time', 'out of time', 'out of time']
  );
  assert.deepEqual(finished, [1, 2, 3]);
  assert.deepEqual(matches.sort(), [1, 2, 3]);
  assert.deepEqual(await runPool([]), []);
  rmSync(away, { recursive: true, force: true });
});
