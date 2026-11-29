import type { RELEASE } from '../../src/app/stage.ts';
import type { DebugDamage } from '../play/debug.ts';
import { checkedLivery } from '../../src/play/livery-look.ts';
import type { Livery } from '../../src/livery/livery.ts';
import { named, seedOf } from '../../src/planet/seeds.ts';
import { KINDS, type GunKind } from '../../src/sim/gun-kinds.ts';
import { probeMeshes } from '../render/probe.ts';

export type Setup = typeof RELEASE & { hold: number | null; gun: GunKind };

export const params = (): URLSearchParams =>
  new URLSearchParams(location.search);

export const number = (name: string, fallback: number) =>
  params().has(name) ? Number(params().get(name)) : fallback;

export const degrees = Math.PI / 180;

export const kindOf = (name: string | null): GunKind =>
  KINDS.find((k) => k === name) ?? 'cannon';

export const asked: Livery = (() => {
  const [dye, pattern] = (params().get('livery') ?? '').split(',').map(Number);
  return checkedLivery({ dye: dye || 0, pattern: pattern || 0 });
})();

export const flying =
  params().has('fly') ||
  ['lat', 'lon', 'alt', 'wall'].some((k) => params().has(k));

const grade = (v: number): DebugDamage['wear'] =>
  v >= 1.5 ? 2 : v >= 0.5 ? 1 : 0;

export const damage: DebugDamage | null = params().has('wear')
  ? { wear: grade(number('wear', 0)) }
  : null;

const MOODS: Record<string, { hours: number; haze: number }> = {
  dawn: { hours: 6.8, haze: 1.6 },
  warm: { hours: 17.4, haze: 1.2 },
  noon: { hours: 12.6, haze: 0.7 },
};

export function setupOf(release: Setup): Setup {
  const mood = MOODS[params().get('mood') ?? ''];
  const mean = { ...release.mean, haze: release.mean.haze * (mood?.haze ?? 1) },
    swing = { ...release.swing };
  for (const k of ['wind', 'cloud', 'haze'] as const)
    if (params().has(k)) [mean[k], swing[k]] = [number(k, 0), 0];
  const sea = params().get('debug'),
    name = named(params().get('seed') ?? '') || release.name;
  return {
    seed: seedOf(name),
    name,
    mean,
    swing,
    hours: number('t', mood?.hours ?? release.hours),
    drawing: {
      sea: sea === 'charts' || sea === 'wake' ? sea : release.drawing.sea,
      fleet: Math.max(release.drawing.fleet, number('ships', 0) + 1),
      lod: params().has('lod') ? number('lod', 0) : release.drawing.lod,
      cloth: params().get('cloth') !== '0' && release.drawing.cloth,
      bolt: params().has('bolt') || release.drawing.bolt,
      extras: params().has('probe')
        ? (light, world) => probeMeshes(light, world.planet.start.at)
        : release.drawing.extras,
    },
    meter: true,
    hold: params().has('storm') ? number('storm', 0) : release.hold,
    gun: params().has('kind') ? kindOf(params().get('kind')) : release.gun,
  };
}

export function safeArea(layer: HTMLElement) {
  const insets = params().get('safe')?.split(',').map(Number);
  if (insets)
    ['top', 'right', 'bottom', 'left'].forEach((side, i) =>
      layer.style.setProperty(`--safe-${side}`, `${insets[i] ?? 0}px`)
    );
}
