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

type Turn = { readonly dropped?: () => void };

const turns = new WeakMap<object, Turn>();

export function interrupt(el: Moves): void {
  const was = turns.get(el);
  turns.set(el, {});
  was?.dropped?.();
}

export function whenStill(
  el: Moves,
  act: () => void,
  o: { subtree?: boolean; dropped?: () => void } = {}
): void {
  interrupt(el);
  const turn: Turn = { dropped: o.dropped };
  turns.set(el, turn);
  const moving = el.getAnimations({ subtree: o.subtree ?? false });
  const settle = () => {
    if (turns.get(el) !== turn) return;
    turns.set(el, {});
    act();
  };
  const ending = moving.filter(running);
  if (ending.length === 0) return settle();
  void Promise.all(ending.map((a) => a.finished.catch(() => undefined))).then(
    settle
  );
}
