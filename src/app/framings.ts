import { PARTS, type Framing, type PartType } from '../play/lobby-camera.ts';
import { framing, type World } from './lobby-frames.ts';

export const LIFTED: Framing = { center: [0, -0.5], size: 0.86 };
export const ASIDE: Framing = { center: [-0.3, 0.02], size: 0.82 };
export const BESIDE: Framing = { center: [0.34, -0.04], size: 0.66 };

type Nav = World['nav'];

export type Camera = { framing: Framing; focus?: PartType | null } | null;

const stopOf = (nav: Nav) => {
  const f = nav.stack.find((frame) => frame.screen === 'ship');
  return f?.screen === 'ship' ? f.stop : 0;
};

export function cameraFor(before: Nav, after: Nav): Camera | undefined {
  const from = framing(before),
    to = framing(after);
  if (to === 'ship') {
    if (from === to && stopOf(before) === stopOf(after)) return undefined;
    return { framing: ASIDE, focus: PARTS[stopOf(after)] ?? null };
  }
  if (from === to) return undefined;
  if (to === 'lifted') return { framing: LIFTED };
  if (to === 'beside') return { framing: BESIDE };
  return null;
}
