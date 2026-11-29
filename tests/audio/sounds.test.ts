import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS, type SoundName } from '../../src/audio/bank.ts';

const MADE: Record<SoundName, string> = {
  built: '8640 8d49e3b5',
  cannon: '64801 ed03e85a',
  card: '3600 35732e02',
  claim: '81600 34b062b5',
  close: '9600 71f2a26d',
  closing: '120000 1173809',
  coin: '2880 2e97719f',
  debt: '6240 539b479e',
  frost: '9600 cf903f5f',
  furl: '5280 e5828977',
  gust: '45600 6c8a816e',
  harpoon: '33600 c1a500f1',
  hurt: '38400 78a0824c',
  knock: '3600 e5225485',
  landed: '6240 b1979d3e',
  launch: '62400 aef09e06',
  laurel: '9600 6e52c61d',
  lost: '81600 775e7e',
  mendHull: '28800 6ac7cfba',
  mortar: '84000 48ef72d8',
  open: '13201 cf4b5eb4',
  painted: '8161 297407b4',
  ready: '10800 8a0a31c5',
  reload: '12000 9a43841f',
  repeater: '22800 c71a29a5',
  ring: '33600 446e8d83',
  row: '3361 e7f30f9e',
  salute: '144000 ed7e0345',
  scatter: '43200 30ab804f',
  seal: '5760 68843019',
  select: '4320 56f0c8c8',
  shatter: '36000 9188c0e7',
  sink: '115200 5969dad1',
  slam: '19200 ec75a119',
  splash: '33600 277c14f6',
  stamp: '4320 868c876c',
  standing: '8640 37e7a84e',
  strike: '26401 13c90721',
  tap: '2160 b4e1c9f1',
  thud: '21600 bac4f1d8',
  thunder: '108000 62e7d37a',
  took: '24000 113db9b2',
  tossed: '7200 ff4e25ff',
  unroll: '7200 b5bdf0da',
  whistle: '18000 ba478e41',
  wind: '19200 7491ac42',
};

const madeAt = (rate: number, seed: number) =>
  Object.fromEntries(
    Object.entries(SOUNDS).map(([name, sound]) => {
      const x = sound.make(rate, seed),
        bytes = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
      let h = 0x811c9dc5;
      for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
      return [name, `${x.length} ${h.toString(16)}`];
    })
  );

test('every sound is made to the same samples, to the bit, at a given rate and seed', () => {
  assert.deepEqual(madeAt(24000, 7), MADE);
});
