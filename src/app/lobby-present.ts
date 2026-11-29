import { offseasonPages } from '../career/views/offseason.ts';
import { paperView } from '../career/views/paper.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { hold, type Clocked } from '../ui/base/hold.ts';
import { fade } from '../ui/base/page.ts';
import { trace } from '../ui/base/trace.ts';
import type { Guide } from '../ui/guide/guide.ts';
import { rise } from '../ui/widgets/sheet.ts';
import { cameraFor, type Camera } from './framings.ts';
import { drawLobby } from './lobby-draw.ts';
import { startNav, type Flow, type Frame, type World } from './lobby-frames.ts';
import type { Presenters } from './lobby-presenters.ts';
import type { LobbyScreens } from '../ui/lobby/screens.ts';

export interface Move {
  readonly before: World;
  readonly after: World;
}

export interface Presenting {
  readonly shown: World;
  readonly leaving: boolean;
  readonly moved: Move | null;
  readonly arrived: Move | null;
}

export type PresentEvent =
  | { readonly type: 'Present'; readonly world: World }
  | { readonly type: 'Leaving' }
  | { readonly type: 'Left' };

export const unpresented = (world: World): Presenting => ({
  shown: {
    career: world.career,
    nav: startNav({ ...world.career, unread: false }),
  },
  leaving: false,
  moved: null,
  arrived: null,
});

export function presented(
  s: Presenting,
  e: PresentEvent | Clocked
): Presenting {
  switch (e.type) {
    case 'Present':
      return s.leaving || s.shown === e.world
        ? s
        : { ...s, shown: e.world, moved: { before: s.shown, after: e.world } };
    case 'Leaving':
      return { ...s, leaving: true };
    case 'Left':
      return { ...s, leaving: false, arrived: s.moved };
    default:
      return s;
  }
}

const find = (stack: readonly Frame[], screen: Frame['screen']) =>
  stack.find((f) => f.screen === screen) ?? null;

export interface LobbyPresent {
  present(): void;
  redraw(): void;
}

export function lobbyPresent(o: {
  screens: LobbyScreens;
  stages: Presenters;
  guide: Guide;
  world(): World;
  pricing: Parameters<typeof drawLobby>[2];
  stage(camera: Camera): void;
  built(): boolean;
}): LobbyPresent {
  const { lobby, result, offseason, paper } = o.screens;

  const held = hold<Presenting, PresentEvent>(
    unpresented(o.world()),
    presented,
    (was, s) => {
      if (s.moved !== was.moved && s.moved) leave(s.moved);
      if (s.arrived !== was.arrived && s.arrived) {
        arrive(s.arrived);
        present();
      }
    }
  );

  function present() {
    held.send({ type: 'Present', world: o.world() });
  }

  function leave(move: Move) {
    const { before, after } = move,
      was = before.nav.stack,
      wasTop = was.at(-1) ?? null;
    const slow = [...was]
      .reverse()
      .filter((f) => !find(after.nav.stack, f.screen))
      .map((f) =>
        o.stages[f.screen].leave?.(f, f === wasTop, { before, after })
      )
      .filter((going): going is Promise<void> => going !== undefined);
    if (slow.length === 0) {
      arrive(move);
      return;
    }
    held.send({ type: 'Leaving' });
    trace('show', 'present waits for screens leaving', {
      leaving: slow.length,
    });
    void Promise.all(slow).then(() => held.send({ type: 'Left' }));
  }

  function arrive({ before, after }: Move) {
    const was = before.nav.stack,
      now = after.nav.stack;
    const wasTop = was.at(-1) ?? null,
      nowTop = now.at(-1) ?? null;
    const entered = now.filter((f) => !find(was, f.screen));
    for (const f of entered) o.stages[f.screen].enter?.(f);
    presentFlow(before.nav.flow, after.nav.flow);
    redraw();
    for (const f of entered) {
      const el = o.stages[f.screen].el();
      if (el) rise(el, true);
    }
    for (const f of now) {
      const old = find(was, f.screen);
      if (!old) continue;
      const covered = f !== nowTop,
        wasCovered = old !== wasTop;
      if (covered !== wasCovered) o.stages[f.screen].cover?.(covered);
    }
    const lobbyHidden = (w: World) => find(w.nav.stack, 'newCareer') !== null;
    if (lobbyHidden(before) !== lobbyHidden(after))
      fade(lobby.el, !lobbyHidden(after));
    lobby.cover(now.length > 0);
    const camera = cameraFor(before.nav, after.nav);
    if (camera !== undefined) o.stage(camera);
  }

  function presentFlow(was: Flow | null, now: Flow | null) {
    if (was === now) return;
    const career = o.world().career;
    if (was?.screen === 'result' && now?.screen !== 'result') result.hide();
    if (was?.screen === 'offseason' && now?.screen !== 'offseason')
      offseason.hide();
    if (was?.screen === 'paper' && now?.screen !== 'paper') paper.hide();
    if (now?.screen === 'result') {
      const race = resultView(career),
        money = moneyView(career);
      if (race && money) result.show(race, money, now.step);
    }
    if (now?.screen === 'offseason') {
      const pages = offseasonPages(career);
      if (pages) offseason.show(pages, now.page);
    }
    if (now?.screen === 'paper' && was?.screen !== 'paper') {
      paper.show(paperView(career));
      if (o.built()) paper.ready();
    }
    if (was !== null && now === null) rise(lobby.el, true);
  }

  function redraw() {
    const { leaving, shown } = held.state;
    if (leaving) return;
    const drawn = drawLobby(o.screens, shown, o.pricing);
    o.guide.hear(drawn.screen, drawn.heard, shown.career.seen, drawn.within);
  }

  return { present, redraw };
}
