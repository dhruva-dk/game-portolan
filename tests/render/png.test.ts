import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, inflateSync } from 'node:zlib';
import { png } from '../../tools/render/png.ts';

interface Chunk {
  type: string;
  data: Buffer;
}

function chunksOf(file: Buffer): Chunk[] {
  const chunks: Chunk[] = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at),
      body = file.subarray(at + 4, at + 8 + length);
    assert.equal(file.readUInt32BE(at + 8 + length), crc32(body));
    chunks.push({
      type: body.subarray(0, 4).toString(),
      data: body.subarray(4),
    });
    at += 12 + length;
  }
  return chunks;
}

test('a png is the signature, a header of its size as 8-bit rgb, its rows each behind a filter byte of none, and an end, each chunk with its crc', () => {
  const width = 5,
    height = 3,
    rgb = Uint8Array.from({ length: width * height * 3 }, (_, i) => i * 7);
  const file = png(width, height, rgb);
  assert.deepEqual([...file.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = chunksOf(file);
  assert.deepEqual(
    chunks.map((c) => c.type),
    ['IHDR', 'IDAT', 'IEND']
  );
  const [header, data, end] = chunks;
  assert.equal(header.data.readUInt32BE(0), width);
  assert.equal(header.data.readUInt32BE(4), height);
  assert.deepEqual([...header.data.subarray(8)], [8, 2, 0, 0, 0]);
  const raw = inflateSync(data.data);
  assert.equal(raw.length, (width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = raw.subarray(y * (width * 3 + 1), (y + 1) * (width * 3 + 1));
    assert.equal(row[0], 0);
    assert.deepEqual(
      [...row.subarray(1)],
      [...rgb.subarray(y * width * 3, (y + 1) * width * 3)]
    );
  }
  assert.equal(end.data.length, 0);
});
