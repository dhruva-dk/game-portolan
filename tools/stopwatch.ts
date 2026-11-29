export interface Stopwatch {
  took(): number;
  lap(): number;
}

interface Marks {
  began: number;
  mark: number;
}

function lapOf(m: Marks): number {
  const now = performance.now();
  const since = now - m.mark;
  m.mark = now;
  return since;
}

export function stopwatch(): Stopwatch {
  const began = performance.now();
  const m: Marks = { began, mark: began };
  return { took: () => performance.now() - m.began, lap: () => lapOf(m) };
}
