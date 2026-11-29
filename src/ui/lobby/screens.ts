import { uiLayer } from '../base/page.ts';
import { createDeal, type Deal } from './deal.ts';
import { createLobby, type Lobby } from './lobby.ts';
import { createNegotiation, type Negotiation } from './negotiation.ts';
import { createOffseason, type Offseason } from './offseason.ts';
import { createOpponents, type Opponents } from './opponents.ts';
import { createPaint, type Paint } from './paint.ts';
import { createPaper, type Paper } from './paper.ts';
import { createPlanet, type Planet } from './planet.ts';
import type { LobbyCalls } from './calls.ts';
import { createResult, type Result } from './result.ts';
import { createSettingsScreen, type SettingsScreen } from './settings.ts';
import { createShip, type Ship } from './ship.ts';
import { createSponsors, type Sponsors } from './sponsors.ts';
import { createTeam, type Team } from './team.ts';
import type { LobbyRows, SettingsCalls } from '../widgets/settings.ts';

export interface LobbyScreens {
  readonly lobby: Lobby;
  readonly team: Team;
  readonly deal: Deal;
  readonly negotiation: Negotiation;
  readonly ship: Ship;
  readonly paint: Paint;
  readonly sponsors: Sponsors;
  readonly planet: Planet;
  readonly opponents: Opponents;
  readonly settings: SettingsScreen;
  readonly result: Result;
  readonly offseason: Offseason;
  readonly paper: Paper;
  readonly said: HTMLDivElement;
}

export function createLobbyScreens(
  calls: LobbyCalls,
  settings: SettingsCalls,
  rows: LobbyRows
): LobbyScreens {
  const lobby = createLobby(calls);
  const team = createTeam(calls);
  const deal = createDeal(calls);
  const negotiation = createNegotiation(calls);
  const ship = createShip(calls);
  const paint = createPaint(calls);
  const sponsors = createSponsors(calls);
  const planet = createPlanet(calls);
  const opponents = createOpponents(calls);
  const settingsScreen = createSettingsScreen(settings, rows);
  const said = document.createElement('div');
  said.className = 'said-host';
  said.style.cssText =
    'position:absolute;inset:0;pointer-events:none;z-index:3';
  uiLayer().append(said);
  const result = createResult(calls);
  const offseason = createOffseason(calls);
  const paper = createPaper(calls);
  const screens = {
    lobby,
    team,
    deal,
    negotiation,
    ship,
    paint,
    sponsors,
    planet,
    opponents,
    settings: settingsScreen,
    result,
    offseason,
    paper,
  };
  for (const [name, { el }] of Object.entries(screens)) el.dataset.ui = name;
  return { ...screens, said };
}
