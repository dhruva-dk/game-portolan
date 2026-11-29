import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cli, USAGE } from '../../tools/cli.ts';

const away = mkdtempSync(join(tmpdir(), 'cli-'));
process.chdir(away);

test('the sim command with no scenario prints its usage and exits 2', async () => {
  assert.deepEqual(await cli([]), { code: 2, error: USAGE });
});

test('a scenario file of no known kind is named in the error, with exit 2', async () => {
  const file = join(away, 'odd.json');
  writeFileSync(file, JSON.stringify({ kind: 'odd' }));
  assert.deepEqual(await cli([file]), {
    code: 2,
    error: `${file}: no kind (match, duel, season, career or terrain)`,
  });
});

test('a short match named by its scenario and seed runs, writes its summary and exits 0', async () => {
  const outcome = await cli(['match', '--seed', '1', '--seconds', '2']);
  assert.deepEqual(outcome, { code: 0, error: null });
  const [dir] = readdirSync(join(away, 'captures'));
  const summary = JSON.parse(
    readFileSync(join(away, 'captures', dir, 'summary.json'), 'utf8')
  );
  assert.equal(summary.scenario.match, 1);
  assert.equal(summary.scenario.seconds, 2);
  assert.equal(summary.end, 'out of time');
  rmSync(away, { recursive: true, force: true });
});
