import { deflateSync } from 'node:zlib';

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const BYTE_VALUES = 256;
const BYTE_BITS = 8;
const BYTE_MASK = 0xff;
const CRC_POLYNOMIAL = 0xedb88320;
const CRC_ALL = 0xffffffff;
const WORD_BYTES = 4;
const HEADER_BYTES = 13;
const HEADER_FORMAT_AT = 8;
const RGB_BITS_PER_CHANNEL = 8;
const RGB_COLOR_TYPE = 2;
const DEFLATE = 0;
const FILTERS_PER_ROW = 0;
const NOT_INTERLACED = 0;
const RGB = 3;

const CRC = Uint32Array.from({ length: BYTE_VALUES }, (_, n) => {
  let c = n;
  for (let k = 0; k < BYTE_BITS; k++)
    c = c & 1 ? CRC_POLYNOMIAL ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(b: Buffer): number {
  let c = CRC_ALL;
  for (const x of b) c = CRC[(c ^ x) & BYTE_MASK] ^ (c >>> BYTE_BITS);
  return (c ^ CRC_ALL) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(WORD_BYTES),
    body = Buffer.concat([Buffer.from(type), data]),
    crc = Buffer.alloc(WORD_BYTES);
  len.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export function png(width: number, height: number, rgb: Uint8Array): Buffer {
  const header = Buffer.alloc(HEADER_BYTES);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, WORD_BYTES);
  header.set(
    [
      RGB_BITS_PER_CHANNEL,
      RGB_COLOR_TYPE,
      DEFLATE,
      FILTERS_PER_ROW,
      NOT_INTERLACED,
    ],
    HEADER_FORMAT_AT
  );
  const row = width * RGB,
    raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++)
    raw.set(rgb.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  return Buffer.concat([
    Buffer.from(SIGNATURE),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
