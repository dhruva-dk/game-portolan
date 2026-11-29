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
import { opponentsView, teamSheetView } from '../career/views/opponents.ts';
import { paintView, type PaintEdit } from '../career/views/paint.ts';
import { paperView } from '../career/views/paper.ts';
import { planetView } from '../career/views/planet.ts';
import { moneyView, resultView } from '../career/views/result.ts';
import { shipView } from '../career/views/ship.ts';
import { sponsorsView } from '../career/views/sponsors.ts';
import { teamView } from '../career/views/team.ts';
import { trace } from '../ui/base/trace.ts';
import { named, nowhere, type Anchor } from '../ui/guide/bubble-host.ts';
import type { LobbyScreens } from '../ui/lobby/screens.ts';
import type { Flow, Frame, Sheet, World } from './lobby-frames.ts';
import type { CareerState } from '../career/state.ts';

type Said = { heard: Line[]; within: Anchor };

type Drawn = Said & { screen: string };

export type Pricing = (
  person: number
) => (edit: Edit | null) => NegotiationView | null;

const sheetShown = (career: CareerState, sheet: Sheet | null) =>
  sheet && {
    view: teamSheetView(career, sheet.team),
    enlarged: sheet.enlarged,
  };

const spoken = <S extends Spoken>(
  screen: S,
  facts: Facts[S],
  el: ParentNode
): Said => ({ heard: linesOf(screen, facts), within: named(el) });

function flowSaid(
  screens: LobbyScreens,
  career: CareerState,
  flow: Flow | null
): Said | null {
  switch (flow?.screen) {
    case 'result': {
      const race = resultView(career),
        money = moneyView(career);
      return race && money
        ? spoken('result', { race, money }, screens.result.el)
        : null;
    }
    case 'offseason': {
      const pages = offseasonPages(career);
      return pages ? spoken('offseason', pages, screens.offseason.el) : null;
    }
    case 'paper':
      return spoken('paper', paperView(career), screens.paper.el);
    default:
      return null;
  }
}

function drawFrame(
  screens: LobbyScreens,
  career: CareerState,
  pricing: Pricing,
  f: Frame,
  top: boolean
): Said | null {
  switch (f.screen) {
    case 'team': {
      const v = teamView(career);
      screens.team.show(v, f.enlarged);
      return top ? spoken('team', v, screens.team.el) : null;
    }
    case 'deal': {
      const v = dealView(career, f.role);
      screens.deal.show(v, f.enlarged);
      return top ? spoken('deal', v, screens.deal.el) : null;
    }
    case 'negotiation': {
      const v = screens.negotiation.show(pricing(f.person));
      return v && top ? spoken('negotiation', v, screens.negotiation.el) : null;
    }
    case 'ship': {
      const v = screens.ship.show(f.stop, (line) => shipView(career, line));
      return top ? spoken('ship', v, screens.ship.el) : null;
    }
    case 'paint':
      screens.paint.show((edit: PaintEdit | null) => paintView(career, edit));
      return null;
    case 'sponsors': {
      const v = sponsorsView(career);
      screens.sponsors.show(v);
      return top ? spoken('sponsors', v, screens.sponsors.el) : null;
    }
    case 'planet': {
      const v = planetView(career);
      screens.planet.show(v);
      return top ? spoken('planet', v, screens.planet.el) : null;
    }
    case 'opponents': {
      const v = opponentsView(career);
      screens.opponents.show(v, sheetShown(career, f.sheet));
      return top ? spoken('opponents', v, screens.opponents.el) : null;
    }
    default:
      return null;
  }
}

export function drawLobby(
  screens: LobbyScreens,
  { career, nav }: World,
  pricing: Pricing
): Drawn {
  trace('draw', 'redraw', { stack: nav.stack.map((f) => f.screen) });
  const top = nav.stack.at(-1) ?? null;
  const lobby = nav.flow === null ? lobbyView(career) : null;
  if (lobby) screens.lobby.show(lobby);
  if (nav.flow?.screen === 'paper')
    screens.paper.sheet(sheetShown(career, nav.flow.sheet));
  const under =
    top !== null
      ? null
      : lobby
        ? spoken('lobby', lobby, screens.lobby.el)
        : flowSaid(screens, career, nav.flow);
  const framed = nav.stack.map((f) =>
    drawFrame(screens, career, pricing, f, f === top)
  );
  const said = (top === null ? under : framed.at(-1)) ?? {
    heard: [],
    within: nowhere,
  };
  return { screen: top?.screen ?? nav.flow?.screen ?? 'lobby', ...said };
}
