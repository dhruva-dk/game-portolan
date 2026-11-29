import type { Chart } from './chart.ts';

export function previewChart(name: string): Promise<Chart | null> {
  const w = new Worker(new URL('./chart-worker.ts', import.meta.url), {
    type: 'module',
  });
  return new Promise((resolve) => {
    w.onmessage = (e: MessageEvent<Chart>) => resolve(e.data);
    w.onerror = () => resolve(null);
    w.postMessage({ name });
  });
}
