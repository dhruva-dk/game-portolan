import { YOURS } from '../career/state.ts';
import type { Edit, NegotiationView } from '../career/views/negotiation.ts';
import { newCareerView } from '../career/views/new-career.ts';
import { planetView } from '../career/views/planet.ts';
import { rolled } from '../planet/seeds.ts';
import { PLAIN, lookOf, teamLivery } from '../play/livery-look.ts';
import type { Look } from '../render/snapshot.ts';
import { fade } from '../ui/base/page.ts';
import { play } from '../ui/base/sequence.ts';
import { block } from '../ui/base/tap-gate.ts';
import { MOTION } from '../ui/base/tokens.ts';
import { createNewCareer } from '../ui/lobby/new-career.ts';
import type { NewCareerPort } from '../ui/lobby/port.ts';
import { rise } from '../ui/widgets/sheet.ts';
import { begun, type Founded } from './launch.ts';
import { signed, type Frame, type World } from './lobby-nav.ts';
import type { LobbyScreens } from './lobby-screens.ts';

type Change = { before: World; after: World };

type Presenter = {
  el: () => HTMLElement | null;
  enter?(f: Frame): void;
  leave?(f: Frame, seen: boolean, change: Change): Promise<void> | void;
  cover?(on: boolean): void;
};

const dress = (w: World) => JSON.stringify(teamLivery(w.career.teams[YOURS]));

const sheetStage = (el: HTMLElement, reset?: () => void): Presenter => ({
  el: () => el,
  leave(_f, seen) {
    rise(el, false, !seen);
    reset?.();
  },
  cover: (on) => fade(el, !on),
});

export function lobbyPresenters(
  screens: LobbyScreens,
  o: {
    world(): World;
    pricing(person: number): (edit: Edit | null) => NegotiationView | null;
    repaint(look: Look, again?: boolean): void;
    close(): void;
    founded?(founded: Founded): void;
  }
): Record<Frame['screen'], Presenter> {
  const { team, deal, negotiation, ship, paint, sponsors, opponents, planet } =
    screens;
  const worn = () => lookOf(teamLivery(o.world().career.teams[YOURS]));
  let founding: HTMLElement | null = null;

  function foundingScreen(): HTMLElement {
    const port: NewCareerPort = {
      start(options) {
        o.founded?.(begun(options));
      },
      close: o.close,
      scene: {
        wear(livery, emblem) {
          o.repaint(
            livery === null
              ? { ...PLAIN, emblem: emblem ?? PLAIN.emblem }
              : lookOf({ ...livery, emblem: emblem ?? undefined })
          );
        },
      },
    };
    const screen = createNewCareer(port),
      seed = rolled(Math.random);
    screen.el.dataset.ui = 'new-career';
    screen.show((form) =>
      newCareerView(form, { rolled: seed, existing: true })
    );
    return screen.el;
  }

  return {
    team: sheetStage(team.el, () => team.reset()),
    deal: { ...sheetStage(deal.el), enter: () => deal.open() },
    negotiation: {
      ...sheetStage(negotiation.el),
      leave(f, seen, { before, after }) {
        const off = () => {
          rise(negotiation.el, false, !seen);
          negotiation.reset();
        };
        const person = f.screen === 'negotiation' ? f.person : -1;
        const sealing =
          seen && !signed(before.career, person) && signed(after.career, person)
            ? negotiation.seal(o.pricing(person))
            : null;
        if (!sealing) return off();
        return sealing.then(off);
      },
    },
    ship: {
      ...sheetStage(ship.el, () => ship.reset()),
      enter: (f) => ship.open(f.screen === 'ship' ? f.stop : 0),
    },
    paint: {
      ...sheetStage(paint.el),
      enter: () => paint.open(),
      leave(_f, seen, { before, after }) {
        const off = () => {
          rise(paint.el, false, !seen);
          o.repaint(lookOf(teamLivery(after.career.teams[YOURS])));
        };
        if (!seen || dress(before) === dress(after)) return off();
        return play('paint hold', [{ ms: MOTION.painted.hold }]).then(off);
      },
    },
    sponsors: {
      ...sheetStage(sponsors.el, () => sponsors.reset()),
      enter: () => sponsors.open(),
    },
    opponents: {
      ...sheetStage(opponents.el, () => opponents.reset()),
      enter: () => opponents.open(),
    },
    planet: {
      el: () => null,
      enter() {
        planet.show(planetView(o.world().career));
        planet.open();
      },
      leave: () =>
        new Promise<void>((done) => {
          const release = block(() => planet.finish());
          planet.close(() => {
            release();
            done();
          });
        }),
    },
    settings: {
      el: () => null,
      enter: () => screens.settings.open(),
      leave: () => screens.settings.close(),
      cover: (on) => (on ? screens.settings.close() : screens.settings.open()),
    },
    newCareer: {
      el: () => founding,
      enter() {
        founding = foundingScreen();
      },
      leave() {
        const leaving = founding;
        founding = null;
        if (!leaving) return;
        rise(leaving, false, false, () => leaving.remove());
        o.repaint(worn());
      },
    },
  };
}
