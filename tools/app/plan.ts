import type { Services } from '../../src/app/services.ts';
import type { DeviceSettings } from '../../src/app/settings-store.ts';
import type { Stage as Shown } from '../../src/app/stage.ts';
import type { Audio } from '../../src/audio/audio.ts';
import type { Rig } from '../sim/debug.ts';
import type { GunKind } from '../../src/sim/gun-kinds.ts';
import type { Setup } from './params.ts';

export type Stage = Shown & { rig: Rig | null; gun: GunKind };

export type Cover = { show(on: boolean): Promise<void> };

export type Sea = { stage: Stage; audio: Audio; settings: DeviceSettings };

export type Plan =
  | {
      kind: 'scene';
      setup: Setup;
      two: boolean;
      hands: 'kept' | 'right';
      run(services: Services, cover: Cover): void;
    }
  | {
      kind: 'sea';
      setup: Setup;
      run(sea: Sea, cover: Cover): Promise<void> | void;
    };
