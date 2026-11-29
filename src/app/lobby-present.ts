import { offseasonPages } from '../career/views/offseason.ts';
import { paperView } from '../career/views/paper.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { fade } from '../ui/base/page.ts';
import { trace } from '../ui/base/trace.ts';
import type { createGuide } from '../ui/guide/guide.ts';
import { rise } from '../ui/widgets/sheet.ts';
import { cameraFor, type Camera } from './framings.ts';
import { drawLobby } from './lobby-draw.ts';
import { startNav, type Flow, type Frame, type World } from './lobby-frames.ts';
import type { lobbyPresenters } from './lobby-presenters.ts';
import type { LobbyScreens } from '../ui/lobby/screens.ts';

export function lobbyPresent(o: {
  screens: LobbyScreens;
  stages: ReturnType<typeof lobbyPresenters>;
  guide: ReturnType<typeof createGuide>;
  world(): World;
  pricing: Parameters<typeof drawLobby>[2];
  stage(camera: Camera): void;
  built(): boolean;
}) {
  const { lobby, result, offseason, paper } = o.screens;
  let shown: World = {
      career: o.world().career,
      nav: startNav({ ...o.world().career, unread: false }),
    },
    leaving = false;

  const find = (stack: readonly Frame[], screen: Frame['screen']) =>
    stack.find((f) => f.screen === screen) ?? null;

  function present() {
    if (leaving || shown === o.world()) return;
    const before = shown,
      after = o.world();
    shown = after;
    const was = before.nav.stack,
      wasTop = was.at(-1) ?? null;
    const slow: Promise<void>[] = [];
    for (const f of [...was].reverse())
      if (!find(after.nav.stack, f.screen)) {
        const going = o.stages[f.screen].leave?.(f, f === wasTop, {
          before,
          after,
        });
        if (going) slow.push(going);
      }
    if (slow.length === 0) {
      arrive(before, after);
      return;
    }
    leaving = true;
    trace('show', 'present waits for screens leaving', {
      leaving: slow.length,
    });
    void Promise.all(slow).then(() => {
      leaving = false;
      arrive(before, after);
      present();
    });
  }

  function arrive(before: World, after: World) {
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
    if (leaving) return;
    const drawn = drawLobby(o.screens, shown, o.pricing);
    o.guide.hear(drawn.screen, drawn.heard, shown.career.seen, drawn.within);
  }

  return { present, redraw };
}
