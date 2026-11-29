export function loaded(stage: string) {
  console.info(`load ${stage} ${performance.now().toFixed(0)} ms`);
}
