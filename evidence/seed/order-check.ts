import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const people = Array.from({ length: 8 }, (_, i) => i);

type Draw = (order: readonly number[]) => Map<number, number>;

async function drawer(): Promise<{ name: string; draw: Draw }> {
  if (existsSync(`${root}/src/career/dice.ts`)) {
    const { dice } = await import(`${root}/src/career/dice.ts`);
    return {
      name: 'named streams (src/career/dice.ts)',
      draw: (order) => {
        const d = dice(12345, {});
        return new Map(order.map((id) => [id, d.roll('growth')()]));
      },
    };
  }
  const { draw } = await import(`${root}/src/career/draw.ts`);
  return {
    name: 'keyed draws (src/career/draw.ts)',
    draw: (order) =>
      new Map(order.map((id) => [id, draw('12345', 'person', id, 'growth')])),
  };
}

const { name, draw } = await drawer();
const forward = draw(people),
  backward = draw([...people].reverse()),
  skipped = draw(people.filter((id) => id !== 3));
const same = (a: Map<number, number>, b: Map<number, number>) =>
  [...b.keys()].every((id) => a.get(id) === b.get(id));
console.log(`randomness: ${name}`);
console.log(
  'person   forward   backward  without 3\n' +
    people
      .map((id) =>
        [id, forward.get(id), backward.get(id), skipped.get(id)]
          .map((v, k) =>
            k === 0 ? String(v).padEnd(6) : v === undefined ? '    -   ' : (v as number).toFixed(6)
          )
          .join('  ')
      )
      .join('\n')
);
const ok = same(forward, backward) && same(forward, skipped);
console.log(
  `a person's growth draw ${ok ? 'does not depend' : 'DEPENDS'} on the order people are drawn in, or on who else is: ${ok ? 'PASS' : 'FAIL'}`
);
process.exitCode = ok ? 0 : 1;
