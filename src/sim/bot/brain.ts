import { CHOICE } from './bot.ts';
import { CLAIMER } from './claim.ts';
import { MIND } from './fight.ts';
import { GUNNERY } from './aim.ts';
import { HELM } from './steer.ts';
import { HUNTING } from './hunt.ts';
import { LOGBOOK } from './sightings.ts';
import { SIGHT } from './perceive.ts';
import { PLACING } from './placing.ts';
import { PURSER } from './supplies.ts';
import { ROAMING } from './roam.ts';
import { STORMING } from './storm.ts';
import { RAMMING } from './ram.ts';
import type { Widen } from '../tables.ts';

export interface Brain {
  readonly choice: Widen<typeof CHOICE>;
  readonly sight: Widen<typeof SIGHT>;
  readonly mind: Widen<typeof MIND>;
  readonly roaming: Widen<typeof ROAMING>;
  readonly storming: Widen<typeof STORMING>;
  readonly ramming: Widen<typeof RAMMING>;
  readonly helm: Widen<typeof HELM>;
  readonly purser: Widen<typeof PURSER>;
  readonly claimer: Widen<typeof CLAIMER>;
  readonly hunting: Widen<typeof HUNTING>;
  readonly gunnery: Widen<typeof GUNNERY>;
  readonly placing: Widen<typeof PLACING>;
  readonly logbook: Widen<typeof LOGBOOK>;
}

export const DEFAULT_BRAIN: Brain = {
  choice: CHOICE,
  sight: SIGHT,
  mind: MIND,
  roaming: ROAMING,
  storming: STORMING,
  ramming: RAMMING,
  helm: HELM,
  purser: PURSER,
  claimer: CLAIMER,
  hunting: HUNTING,
  gunnery: GUNNERY,
  placing: PLACING,
  logbook: LOGBOOK,
};
