type Moving = {
  playState: AnimationPlayState;
  effect: { getComputedTiming(): ComputedEffectTiming } | null;
  finished: Promise<unknown>;
};

type Moves = { getAnimations(o?: { subtree?: boolean }): readonly Moving[] };

const ends = (a: Moving) => {
  const end = a.effect?.getComputedTiming().endTime;
  return typeof end === 'number' && Number.isFinite(end);
};

const running = (a: Moving) => a.playState === 'running' && ends(a);

export const still = (el: Element) =>
  !el.ownerDocument.getAnimations().some((a) => {
    const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
    return running(a) && !!target?.contains(el);
  });

const turns = new WeakMap<object, number>();

export function interrupt(el: Moves): void {
  turns.set(el, (turns.get(el) ?? 0) + 1);
}

export function whenStill(
  el: Moves,
  act: () => void,
  o: { subtree?: boolean } = {}
): void {
  interrupt(el);
  const turn = turns.get(el);
  const moving = el.getAnimations({ subtree: o.subtree ?? false });
  const settle = () => {
    if (turns.get(el) === turn) act();
  };
  const ending = moving.filter(running);
  if (ending.length === 0) return settle();
  void Promise.all(ending.map((a) => a.finished.catch(() => undefined))).then(
    settle
  );
}
