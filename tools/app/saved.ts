import { BACKUP_KEY, CAREER_KEY, indexedStore } from '../../src/app/save.ts';
import { apply } from '../../src/career/apply.ts';
import { owing, recorded, rehearsed } from '../../src/career/staged.ts';
import type { CareerState } from '../../src/career/state.ts';
import { sailOrders } from '../../src/career/views/lobby.ts';
import { number, params } from './params.ts';

const SAVED = ['none', 'racing', 'unread', 'lobby'] as const;

function savedState(kind: (typeof SAVED)[number]): CareerState | null {
  const seed = params.get('seed') ?? undefined,
    races = Math.max(0, Math.floor(number('races', 0)));
  if (kind === 'none') return null;
  if (kind === 'unread')
    return recorded(rehearsed(seed, Math.max(1, races) - 1));
  const sailed = rehearsed(seed, races),
    lobby = params.has('balance')
      ? owing(sailed, number('balance', 0))
      : sailed;
  if (kind === 'lobby') return lobby;
  return sailOrders(lobby).reduce((now, order) => {
    const applied = apply(now, order);
    if (!applied.ok)
      throw new Error(`${order.type} refused (${applied.reason})`);
    return applied.state;
  }, lobby);
}

export async function keep(name: string) {
  const kind = SAVED.find((k) => k === name) ?? 'none',
    state = JSON.stringify(savedState(kind));
  await indexedStore().write({ [CAREER_KEY]: state, [BACKUP_KEY]: state });
  location.replace('/');
}
