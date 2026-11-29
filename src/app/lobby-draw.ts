import {
  linesOf,
  type Facts,
  type Line,
  type Spoken,
} from '../career/guide.ts';
import { dealView } from '../career/views/deal.ts';
import { lobbyView } from '../career/views/lobby.ts';
import type { Edit, NegotiationView } from '../career/views/negotiation.ts';
import { offseasonPages } from '../career/views/offseason.ts';
import {
  opponentsView,
  type TeamSheetView,
} from '../career/views/opponents.ts';
import { paintView, type PaintEdit } from '../career/views/paint.ts';
import { paperView } from '../career/views/paper.ts';
import { planetView } from '../career/views/planet.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { shipView } from '../career/views/ship.ts';
import { sponsorsView } from '../career/views/sponsors.ts';
import { teamView } from '../career/views/team.ts';
import { trace } from '../ui/base/trace.ts';
import { named, nowhere, type Anchor } from '../ui/guide/bubble-host.ts';
import type { LobbyScreens } from './lobby-screens.ts';
import type { World } from './lobby-nav.ts';

type Drawn = { screen: string; heard: Line[]; within: Anchor };

export function drawLobby(
  screens: LobbyScreens,
  { career, nav }: World,
  views: {
    pricing(person: number): (edit: Edit | null) => NegotiationView | null;
    sheetOf(team: number): TeamSheetView;
  }
): Drawn {
  const { pricing, sheetOf } = views;
  trace('draw', 'redraw', { stack: nav.stack.map((f) => f.screen) });
  const top = nav.stack.at(-1) ?? null;
  let heard: Line[] = [],
    within: Anchor = nowhere;
  const hear = <S extends Spoken>(
    screen: S,
    facts: Facts[S],
    el: ParentNode
  ) => {
    heard = linesOf(screen, facts);
    within = named(el);
  };
  if (nav.flow === null) {
    const v = lobbyView(career);
    screens.lobby.show(v);
    if (top === null) hear('lobby', v, screens.lobby.el);
  }
  if (nav.flow?.screen === 'paper') screens.paper.update(sheetOf);
  if (top === null)
    switch (nav.flow?.screen) {
      case 'result': {
        const race = resultView(career),
          money = moneyView(career);
        if (race && money) hear('result', { race, money }, screens.result.el);
        break;
      }
      case 'offseason': {
        const pages = offseasonPages(career);
        if (pages) hear('offseason', pages, screens.offseason.el);
        break;
      }
      case 'paper':
        hear('paper', paperView(career), screens.paper.el);
        break;
    }
  for (const f of nav.stack)
    switch (f.screen) {
      case 'team': {
        const v = teamView(career);
        screens.team.show(v, f.enlarged);
        if (f === top) hear('team', v, screens.team.el);
        break;
      }
      case 'deal': {
        const v = dealView(career, f.role);
        screens.deal.show(v, f.enlarged);
        if (f === top) hear('deal', v, screens.deal.el);
        break;
      }
      case 'negotiation': {
        const v = screens.negotiation.show(pricing(f.person));
        if (v && f === top) hear('negotiation', v, screens.negotiation.el);
        break;
      }
      case 'ship': {
        const v = screens.ship.show((line) => shipView(career, line));
        if (f === top) hear('ship', v, screens.ship.el);
        break;
      }
      case 'paint':
        screens.paint.show((edit: PaintEdit | null) => paintView(career, edit));
        break;
      case 'sponsors': {
        const v = sponsorsView(career);
        screens.sponsors.show(v);
        if (f === top) hear('sponsors', v, screens.sponsors.el);
        break;
      }
      case 'planet': {
        const v = planetView(career);
        screens.planet.show(v);
        if (f === top) hear('planet', v, screens.planet.el);
        break;
      }
      case 'opponents': {
        const v = opponentsView(career);
        screens.opponents.show(v, sheetOf);
        if (f === top) hear('opponents', v, screens.opponents.el);
        break;
      }
    }
  return { screen: top?.screen ?? nav.flow?.screen ?? 'lobby', heard, within };
}
