import { HEARD, REPORTS_HEARD, type Heard } from './tuning.ts';
import type { Samples } from './dsp.ts';
import {
  GUNS,
  ready,
  reload,
  report,
  select,
  wind,
  type GunKind,
} from './sounds/guns.ts';
import {
  hurt,
  ring,
  shatter,
  sink,
  splash,
  strike,
  thud,
  whistle,
} from './sounds/blows.ts';
import { claim, closing, gust, mendHull, thunder, took } from './sounds/sea.ts';
import {
  built,
  card,
  close,
  coin,
  debt,
  frost,
  furl,
  knock,
  landed,
  launch,
  laurel,
  lost,
  open,
  painted,
  row,
  salute,
  seal,
  slam,
  stamp,
  standing,
  tap,
  tossed,
  unroll,
} from './sounds/ui.ts';

interface Sound extends Heard {
  make: (rate: number, seed: number) => Samples;
}

const REPORTS: Record<GunKind, Sound> = {
  cannon: { make: report(GUNS.cannon), ...REPORTS_HEARD.cannon },
  scatter: { make: report(GUNS.scatter), ...REPORTS_HEARD.scatter },
  repeater: { make: report(GUNS.repeater), ...REPORTS_HEARD.repeater },
  harpoon: { make: report(GUNS.harpoon), ...REPORTS_HEARD.harpoon },
  mortar: { make: report(GUNS.mortar), ...REPORTS_HEARD.mortar },
};

const SOUND = {
  ready: { make: ready, ...HEARD.ready },
  wind: { make: wind, ...HEARD.wind },
  reload: { make: reload, ...HEARD.reload },
  select: { make: select, ...HEARD.select },
  whistle: { make: whistle, ...HEARD.whistle },
  splash: { make: splash, ...HEARD.splash },
  thud: { make: thud, ...HEARD.thud },
  strike: { make: strike, ...HEARD.strike },
  hurt: { make: hurt, ...HEARD.hurt },
  ring: { make: ring, ...HEARD.ring },
  shatter: { make: shatter, ...HEARD.shatter },
  sink: { make: sink, ...HEARD.sink },
  gust: { make: gust, ...HEARD.gust },
  took: { make: took, ...HEARD.took },
  mendHull: { make: mendHull, ...HEARD.mendHull },
  claim: { make: claim, ...HEARD.claim },
  closing: { make: closing, ...HEARD.closing },
  thunder: { make: thunder, ...HEARD.thunder },
  tap: { make: tap, ...HEARD.tap },
  open: { make: open, ...HEARD.open },
  close: { make: close, ...HEARD.close },
  launch: { make: launch, ...HEARD.launch },
  lost: { make: lost, ...HEARD.lost },
  salute: { make: salute, ...HEARD.salute },
  stamp: { make: stamp, ...HEARD.stamp },
  row: { make: row, ...HEARD.row },
  coin: { make: coin, ...HEARD.coin },
  standing: { make: standing, ...HEARD.standing },
  landed: { make: landed, ...HEARD.landed },
  tossed: { make: tossed, ...HEARD.tossed },
  slam: { make: slam, ...HEARD.slam },
  seal: { make: seal, ...HEARD.seal },
  built: { make: built, ...HEARD.built },
  painted: { make: painted, ...HEARD.painted },
  knock: { make: knock, ...HEARD.knock },
  unroll: { make: unroll, ...HEARD.unroll },
  furl: { make: furl, ...HEARD.furl },
  laurel: { make: laurel, ...HEARD.laurel },
  card: { make: card, ...HEARD.card },
  frost: { make: frost, ...HEARD.frost },
  debt: { make: debt, ...HEARD.debt },
} satisfies Record<keyof typeof HEARD, Sound>;

export type SoundName = GunKind | keyof typeof HEARD;

export const SOUNDS: Record<SoundName, Sound> = { ...REPORTS, ...SOUND };

export const NAMES: readonly SoundName[] = Object.keys(SOUNDS).filter(
  (k): k is SoundName => k in SOUNDS
);
