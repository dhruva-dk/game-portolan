export type Decl = { prop: string; value: string; important: boolean };

export type Rule = {
  selector: string;
  key: string;
  specificity: number;
  order: number;
  decls: Decl[];
};

export type Sheet = { rules: Rule[]; keyframes: Set<string> };

export function splitTop(text: string, by: string): string[] {
  const out: string[] = [];
  let depth = 0,
    from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (depth === 0 && (by === ' ' ? /\s/.test(c) : c === by)) {
      out.push(text.slice(from, i));
      from = i + 1;
    }
  }
  out.push(text.slice(from));
  return out.map((s) => s.trim()).filter((s) => s !== '');
}

export function declarations(body: string): Decl[] {
  return splitTop(body, ';').flatMap((part) => {
    const at = part.indexOf(':');
    if (at < 0) return [];
    const prop = part.slice(0, at).trim();
    let value = part.slice(at + 1).trim();
    const important = /!\s*important$/.test(value);
    if (important) value = value.replace(/!\s*important$/, '').trim();
    return prop && value ? [{ prop, value, important }] : [];
  });
}

export function specificity(selector: string): number {
  const bare = selector.replace(/:not\(([^)]*)\)/g, ' $1 ');
  const ids = (bare.match(/#[\w-]+/g) ?? []).length,
    classes = (bare.match(/\.[\w-]+|\[[^\]]*\]/g) ?? []).length,
    tags = (
      bare.replace(/\[[^\]]*\]/g, '').match(/(^|[\s>])[a-zA-Z][\w-]*/g) ?? []
    ).length;
  return ids * 10000 + classes * 100 + tags;
}

export function keyOf(selector: string): string {
  const last = splitTop(selector.replace(/>/g, ' '), ' ').at(-1) ?? '*';
  const id = /#([\w-]+)/.exec(last),
    cls = /\.([\w-]+)/.exec(last.replace(/:not\([^)]*\)/g, '')),
    tag = /^([a-zA-Z][\w-]*)/.exec(last);
  if (id) return `#${id[1]}`;
  if (cls) return `.${cls[1]}`;
  if (tag) return tag[1].toLowerCase();
  return '*';
}

export function parseSheet(text: string, first = 0): Sheet {
  const rules: Rule[] = [],
    keyframes = new Set<string>();
  const src = text.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0,
    order = first;
  while (i < src.length) {
    const open = src.indexOf('{', i);
    if (open < 0) break;
    const head = src.slice(i, open).trim();
    let depth = 1,
      j = open + 1;
    while (j < src.length && depth > 0) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') depth--;
      j++;
    }
    const body = src.slice(open + 1, j - 1);
    i = j;
    if (head.startsWith('@keyframes')) {
      keyframes.add(head.slice('@keyframes'.length).trim());
      continue;
    }
    if (head.startsWith('@')) continue;
    const decls = declarations(body);
    for (const selector of splitTop(head, ',')) {
      rules.push({
        selector,
        key: keyOf(selector),
        specificity: specificity(selector),
        order: order++,
        decls,
      });
    }
  }
  return { rules, keyframes };
}

export function substitute(
  value: string,
  custom: (name: string) => string | undefined,
  depth = 0
): string {
  if (depth > 8 || (!value.includes('var(') && !value.includes('env(')))
    return value;
  let out = '',
    i = 0;
  while (i < value.length) {
    const at = value.slice(i).search(/\b(var|env)\(/);
    if (at < 0) {
      out += value.slice(i);
      break;
    }
    const start = i + at,
      open = value.indexOf('(', start);
    out += value.slice(i, start);
    let depthNow = 1,
      j = open + 1;
    while (j < value.length && depthNow > 0) {
      if (value[j] === '(') depthNow++;
      else if (value[j] === ')') depthNow--;
      j++;
    }
    const inner = value.slice(open + 1, j - 1),
      comma = splitTop(inner, ',');
    const name = comma[0],
      fallback = inner.includes(',')
        ? inner.slice(inner.indexOf(',') + 1).trim()
        : '';
    const isEnv = value.startsWith('env', start);
    const found = isEnv ? '0px' : custom(name);
    out += substitute(found ?? fallback, custom, depth + 1);
    i = j;
  }
  return out;
}

export function ms(token: string): number | null {
  const t = token.trim();
  const plain = /^(-?[\d.]+)(ms|s)$/.exec(t);
  if (plain) return Number(plain[1]) * (plain[2] === 's' ? 1000 : 1);
  if (t.startsWith('calc(')) {
    const v = calc(t.slice(5, -1));
    return v !== null && v.unit !== 'number' ? v.value : null;
  }
  return null;
}

type Quantity = { value: number; unit: 'time' | 'number' | 'other' };

function calc(expr: string): Quantity | null {
  const tokens = expr.match(/-?[\d.]+(?:ms|s|px|deg|%)?|[-+*/()]/g);
  if (!tokens) return null;
  let at = 0;
  const atom = (): Quantity | null => {
    const t = tokens[at++];
    if (t === '(') {
      const v = sum();
      at++;
      return v;
    }
    const m = /^(-?[\d.]+)(ms|s|px|deg|%)?$/.exec(t ?? '');
    if (!m) return null;
    const n = Number(m[1]);
    if (m[2] === 'ms') return { value: n, unit: 'time' };
    if (m[2] === 's') return { value: n * 1000, unit: 'time' };
    return { value: n, unit: m[2] ? 'other' : 'number' };
  };
  const product = (): Quantity | null => {
    let left = atom();
    while (left && (tokens[at] === '*' || tokens[at] === '/')) {
      const op = tokens[at++],
        right = atom();
      if (!right) return null;
      left = {
        value: op === '*' ? left.value * right.value : left.value / right.value,
        unit: left.unit === 'number' ? right.unit : left.unit,
      };
    }
    return left;
  };
  const sum = (): Quantity | null => {
    let left = product();
    while (left && (tokens[at] === '+' || tokens[at] === '-')) {
      const op = tokens[at++],
        right = product();
      if (!right) return null;
      left = {
        value: op === '+' ? left.value + right.value : left.value - right.value,
        unit: left.unit === 'number' ? right.unit : left.unit,
      };
    }
    return left;
  };
  return sum();
}

const EASING =
  /^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|cubic-bezier\(.*\)|steps\(.*\)|linear\(.*\))$/;
const FILL = new Set(['none', 'forwards', 'backwards', 'both']);
const DIRECTION = new Set([
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
]);
const STATE = new Set(['running', 'paused']);

export type Motion = {
  name: string;
  duration: number;
  delay: number;
  iterations: number;
};

export function animationItems(
  shorthand: string
): { name: string; duration: string; delay: string; count: string }[] {
  return splitTop(shorthand, ',').map((item) => {
    let name = 'none',
      duration: string | null = null,
      delay: string | null = null,
      count = '1';
    for (const t of splitTop(item, ' ')) {
      if (ms(t) !== null) {
        if (duration === null) duration = t;
        else delay = t;
      } else if (t === 'infinite' || /^[\d.]+$/.test(t)) count = t;
      else if (
        EASING.test(t) ||
        FILL.has(t) ||
        DIRECTION.has(t) ||
        STATE.has(t)
      )
        continue;
      else name = t;
    }
    return { name, duration: duration ?? '0s', delay: delay ?? '0s', count };
  });
}

export function transitionItems(
  shorthand: string
): { property: string; duration: string; delay: string }[] {
  return splitTop(shorthand, ',').map((item) => {
    let property = 'all',
      duration: string | null = null,
      delay: string | null = null;
    for (const t of splitTop(item, ' ')) {
      if (ms(t) !== null) {
        if (duration === null) duration = t;
        else delay = t;
      } else if (EASING.test(t)) continue;
      else property = t;
    }
    return { property, duration: duration ?? '0s', delay: delay ?? '0s' };
  });
}

export function expand(d: Decl): Decl[] {
  const longhand = (prop: string, value: string): Decl => ({
    prop,
    value,
    important: d.important,
  });
  if (d.prop === 'animation') {
    const items = animationItems(d.value);
    return [
      longhand('animation-name', items.map((x) => x.name).join(', ')),
      longhand('animation-duration', items.map((x) => x.duration).join(', ')),
      longhand('animation-delay', items.map((x) => x.delay).join(', ')),
      longhand(
        'animation-iteration-count',
        items.map((x) => x.count).join(', ')
      ),
    ];
  }
  if (d.prop === 'transition') {
    if (d.value === 'none')
      return [
        longhand('transition-property', 'none'),
        longhand('transition-duration', '0s'),
      ];
    const items = transitionItems(d.value);
    return [
      longhand('transition-property', items.map((x) => x.property).join(', ')),
      longhand('transition-duration', items.map((x) => x.duration).join(', ')),
      longhand('transition-delay', items.map((x) => x.delay).join(', ')),
    ];
  }
  if (d.prop === 'padding' || d.prop === 'inset' || d.prop === 'margin') {
    const parts = splitTop(d.value, ' ');
    const [t, r = t, b = t, l = r] = parts;
    const names =
      d.prop === 'inset'
        ? ['top', 'right', 'bottom', 'left']
        : ['top', 'right', 'bottom', 'left'].map((s) => `${d.prop}-${s}`);
    return names.map((n, i) => longhand(n, [t, r, b, l][i]));
  }
  return [d];
}

export const seconds = (token: string): string => {
  const v = ms(token);
  return v === null ? token : `${v / 1000}s`;
};

export function motions(style: (prop: string) => string): Motion[] {
  const list = (p: string, fallback: string) =>
    splitTop(style(p) || fallback, ',');
  const names = list('animation-name', 'none'),
    durations = list('animation-duration', '0s'),
    delays = list('animation-delay', '0s'),
    counts = list('animation-iteration-count', '1');
  return names.flatMap((name, i) => {
    if (name === 'none') return [];
    const count = counts[i % counts.length];
    return [
      {
        name,
        duration: ms(durations[i % durations.length]) ?? 0,
        delay: ms(delays[i % delays.length]) ?? 0,
        iterations: count === 'infinite' ? Infinity : Number(count),
      },
    ];
  });
}

export type Change = { property: string; duration: number; delay: number };

export function transitions(style: (prop: string) => string): Change[] {
  const props = splitTop(style('transition-property') || 'all', ','),
    durations = splitTop(style('transition-duration') || '0s', ','),
    delays = splitTop(style('transition-delay') || '0s', ',');
  return props.flatMap((property, i) =>
    property === 'none'
      ? []
      : [
          {
            property,
            duration: ms(durations[i % durations.length]) ?? 0,
            delay: ms(delays[i % delays.length]) ?? 0,
          },
        ]
  );
}
