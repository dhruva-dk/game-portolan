export interface Stopwatch {
  took(): number;
  lap(): number;
}

export function stopwatch(): Stopwatch {
  const began = performance.now();
  let mark = began;
  return {
    took: () => performance.now() - began,
    lap() {
      const now = performance.now();
      const since = now - mark;
      mark = now;
      return since;
    },
  };
}
