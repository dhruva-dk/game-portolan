import { sizedPx } from '../base/style.ts';
import { rise } from '../widgets/sheet.ts';
import {
  createSettingsSheet,
  type LobbyRows,
  type SettingsCalls,
} from '../widgets/settings.ts';
import { SIZE } from '../base/tokens.ts';
import { piece, screen } from '../base/page.ts';

export interface SettingsScreen {
  readonly el: HTMLDivElement;
  open(): void;
  close(): void;
}

export function createSettingsScreen(
  calls: SettingsCalls,
  lobby: LobbyRows
): SettingsScreen {
  const el = screen();
  const body = piece(el, 'center', false, true);
  body.style.top = `calc(50% + ${sizedPx(SIZE.disc)})`;
  body.style.translate = '-50% -50%';
  const sheet = createSettingsSheet(calls, lobby);
  body.style.width = `${sheet.w}px`;
  body.style.height = `${sheet.h}px`;
  body.append(sheet.el);
  return {
    el,
    open() {
      sheet.show();
      rise(el, true);
    },
    close() {
      rise(el, false);
    },
  };
}
