import { IDLE, type Thumbs } from '../../src/play/thumbs.ts';
import { inLivery, livery } from '../../src/play/outfit.ts';
import { STEP } from '../../src/sim/fixed-step.ts';
import { PLAYER } from '../../src/sim/match.ts';
import { uiLayer } from '../../src/ui/base/page.ts';
import { hurtShip, shoot } from '../play/debug.ts';
import { bench, seaParts, type Played } from './bench.ts';
import type { Snapshot } from '../../src/render/snapshot.ts';
import { demoShips } from './demo-ships.ts';
import { room } from './fly-over.ts';
import { asked, damage, number, params, safeArea } from './params.ts';
import type { Plan } from './plan.ts';
import {
  downOne,
  kit,
  placeSea,
  sinkMate,
  sinkPlayerShip,
  stageSea,
  winPlayerShip,
} from './sea-staging.ts';

interface Scripted {
  readonly p: Played;
  readonly timed: readonly { at: number; hands: Partial<Thumbs> }[];
  readonly ends: readonly { at: number; act: () => void }[];
  readonly paused: boolean;
  readonly slow: number;
  readonly fireAt: number;
  readonly held: number;
  drawn: number;
}

function scripted(sc: Scripted, real: number): Snapshot {
  const { p, drawn } = sc,
    dt = sc.paused ? 0 : real * sc.slow,
    frame = p.next(dt);
  for (const t of sc.timed)
    if (drawn <= t.at && drawn + dt > t.at)
      p.game.step(STEP, { ...IDLE, ...t.hands });
  if (sc.held > 0 && drawn > sc.fireAt && drawn <= sc.fireAt + sc.held)
    p.game.step(0, { ...IDLE, fire: true });
  for (const e of sc.ends) if (drawn <= e.at && drawn + dt > e.at) e.act();
  if (params().has('race') && Math.floor(drawn + dt) > Math.floor(drawn))
    document.body.dataset.race = JSON.stringify(p.game.status().race);
  sc.drawn += dt;
  return frame;
}

export function sea(setup: Plan['setup']): Plan {
  return {
    kind: 'sea',
    setup,
    async run(at, cover) {
      const s = at.stage;
      const parts = await seaParts(s);
      if (params().has('livery')) parts.state = inLivery(parts.state, asked);
      const others = demoShips(
        s.start.at,
        room() - 1,
        s.world.seed,
        livery(parts.state)
      );
      placeSea(parts, others, s);
      const p = bench(at, parts);
      void s.ready.then(() => cover.show(false));
      safeArea(uiLayer());
      stageSea(p, others, s);
      if (params().has('left')) p.hand(params().get('left') !== '0');
      if (params().has('wingman')) p.wingman(number('wingman', 0) || null);
      const said = params().get('bubble');
      if (said) p.say(said);
      const paused = params().has('pause'),
        slow = number('slow', 1);
      const swing = params().get('swing')?.split(',').map(Number);
      const [slot, use] = (params().get('use') ?? '').split(',').map(Number),
        gusts = params().get('gust')?.split(',').map(Number) ?? [];
      const [hurt, hurtAt, hurtWho] = (params().get('hurt') ?? '')
        .split(',')
        .map(Number);
      const [fireAt, held] = (params().get('fire') ?? '')
        .split(',')
        .map(Number);
      const timed: { at: number; hands: Partial<Thumbs> }[] = [
        ...(slot > 0 ? [{ at: use || 0, hands: { heal: slot - 1 } }] : []),
        ...(params().has('gust')
          ? gusts.map((at) => ({ at: at || 0, hands: { gust: true } }))
          : []),
        ...(params().get('fire')
          ? [{ at: fireAt || 0, hands: { fire: true } }]
          : []),
        ...(swing
          ? [
              {
                at: swing[2] || 0,
                hands: {
                  look: { x: swing[0] || 0, y: swing[1] || 0, held: false },
                },
              },
            ]
          : []),
      ];
      const ends = [
        ...(params().has('sink')
          ? [{ at: number('sink', 0), act: () => sinkPlayerShip(p) }]
          : []),
        ...(params().has('win')
          ? [{ at: number('win', 0), act: () => winPlayerShip(p) }]
          : []),
        ...(params().has('down')
          ? [{ at: number('down', 0), act: () => downOne(p) }]
          : []),
        ...(params().get('kit')
          ? [{ at: number('kit', 0), act: () => kit(p) }]
          : []),
        ...(params().has('paused')
          ? [{ at: number('paused', 0), act: () => p.pause() }]
          : []),
        ...(params().has('forfeit')
          ? [{ at: number('forfeit', 0), act: () => p.game.forfeit() }]
          : []),
        ...(params().get('shot') ?? '').split(';').flatMap((one) => {
          const [damage, at, who] = one.split(',').map(Number);
          return damage > 0
            ? [
                {
                  at: at || 0,
                  act: () => shoot(p.held.match(), who || PLAYER, damage),
                },
              ]
            : [];
        }),
        ...(params().has('mate')
          ? [{ at: number('mate', 0), act: () => sinkMate(p) }]
          : []),
        ...(hurt > 0
          ? [
              {
                at: hurtAt || 0,
                act: () => hurtShip(p.held.match(), hurtWho || PLAYER, hurt),
              },
            ]
          : []),
        ...(damage && number('worn', 0) > 0
          ? [{ at: number('worn', 0), act: () => p.wear(damage) }]
          : []),
      ];
      if (damage && !(number('worn', 0) > 0)) p.wear(damage);
      const sc: Scripted = {
        p,
        timed,
        ends,
        paused,
        slow,
        fireAt,
        held,
        drawn: 0,
      };
      s.draw((real) => scripted(sc, real), p.drawn);
    },
  };
}
