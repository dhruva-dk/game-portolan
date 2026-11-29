import { deflateSync } from 'node:zlib';
import { chromium } from 'playwright';
import { INK, WASH, svg } from '../../../src/ui/draw/ink.ts';
import { ROSE, rose } from '../../../src/ui/draw/marks.ts';

const SIZE = 1024,
  RADIUS = SIZE * 0.4,
  CREAM = '#fbf4e2';

const INKS: typeof ROSE = {
  ...ROSE,
  weight: 5,
  breadth: 1.5,
  checker: 0.07,
  needle: null,
  face: '#fbf3df',
  cardinal: [INK.blue, CREAM],
  ordinal: [WASH.vermilion, CREAM],
  half: ['#3f7d4a', CREAM],
  quarter: [WASH.gold, CREAM],
};

const MARKUP = svg(
  SIZE,
  SIZE,
  `<defs><radialGradient id="g" cx="50%" cy="46%" r="72%">` +
    `<stop offset="0" stop-color="#2b5d93"/><stop offset="1" stop-color="#10264a"/></radialGradient></defs>` +
    `<rect width="${SIZE}" height="${SIZE}" fill="url(#g)"/>` +
    rose(SIZE / 2, SIZE / 2 + RADIUS * 0.06, RADIUS, 0, INKS)
);

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

const crc32 = (b: Buffer) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4),
    body = Buffer.concat([Buffer.from(type), data]),
    crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const png = (rgb: Buffer) => {
  const ihdr = Buffer.alloc(13),
    row = SIZE * 3,
    raw = Buffer.alloc((row + 1) * SIZE);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  for (let y = 0; y < SIZE; y++)
    rgb.copy(raw, y * (row + 1) + 1, y * row, (y + 1) * row);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

export async function icon() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const b64 = await page.evaluate(
      async ([markup, size]) => {
        const img = new Image();
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d', { alpha: false });
        if (!g) throw new Error('no 2d context');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, size, size);
        const rgba = g.getImageData(0, 0, size, size).data,
          rgb = new Uint8Array(size * size * 3);
        for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3)
          rgb.set(rgba.subarray(i, i + 3), j);
        let s = '';
        for (let i = 0; i < rgb.length; i += 0x8000)
          s += String.fromCharCode(...rgb.subarray(i, i + 0x8000));
        return btoa(s);
      },
      [MARKUP, SIZE] as const
    );
    return png(Buffer.from(b64, 'base64'));
  } finally {
    await browser.close();
  }
}
