import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import {
  runTerrain,
  type TerrainScenario,
} from '../../tools/render/terrain.ts';

const ONE: TerrainScenario = { kind: 'terrain', seeds: [1], shares: [0.45] };
const PNG = [0x89, 0x50, 0x4e, 0x47];

function pixels(file: Buffer): Buffer {
  const data: Buffer[] = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at),
      type = file.subarray(at + 4, at + 8).toString();
    if (type === 'IDAT') data.push(file.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  return inflateSync(Buffer.concat(data));
}

test('the terrain tool maps a planet: one sailable sea, its stats, its globes and the sheet, all written', (t) => {
  t.mock.method(console, 'log', () => {});
  const dir = mkdtempSync(join(tmpdir(), 'terrain-'));
  assert.equal(runTerrain(ONE, dir), true);
  assert.deepEqual(readdirSync(dir).sort(), [
    's1-l0.45-marks.png',
    's1-l0.45.png',
    'sheet.png',
    'stats.jsonl',
    'summary.json',
  ]);
  const summary = JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8'));
  assert.deepEqual(summary, { scenario: ONE, maps: 1, bad: [] });
  const stats = readFileSync(join(dir, 'stats.jsonl'), 'utf8')
    .trimEnd()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.equal(stats.length, 1);
  assert.equal(stats[0].seed, 1);
  assert.equal(stats[0].land, 0.45);
  assert.equal(stats[0].sailableAfter, 1);
  const pngs = ['s1-l0.45.png', 's1-l0.45-marks.png', 'sheet.png'];
  for (const png of pngs)
    assert.deepEqual([...readFileSync(join(dir, png)).subarray(0, 4)], PNG);
  assert.deepEqual(
    pngs.map((png) =>
      createHash('sha256')
        .update(pixels(readFileSync(join(dir, png))))
        .digest('hex')
        .slice(0, 8)
    ),
    ['b623ed1c', 'a880c546', 'e58739db']
  );
});
