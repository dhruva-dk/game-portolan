export function loaded(stage: string, now: () => number) {
  console.info(`load ${stage} ${now().toFixed(0)} ms`);
}
