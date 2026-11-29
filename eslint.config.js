import { dirname, join, normalize, relative } from 'node:path';
import tseslint from 'typescript-eslint';

const ALL = '*';

const BOXES = {
  math: {},
  livery: { math: ALL },
  planet: { math: ALL },
  sim: { math: ALL, planet: ['cells.ts', 'land/planet.ts', 'sea/swell.ts'] },
  career: {
    math: ALL,
    livery: ALL,
    planet: ['seeds.ts'],
    sim: ['gun-kinds.ts', 'setup.ts', 'result.ts'],
  },
  render: {
    math: ALL,
    livery: ALL,
    planet: ALL,
    sim: ['gun-kinds.ts', 'pose.ts', 'storm.ts', 'wake.ts'],
  },
  play: {
    math: ALL,
    livery: ALL,
    planet: ALL,
    sim: ALL,
    render: ['snapshot.ts', 'ship/motion.ts', 'ship/mount.ts'],
  },
  audio: { math: ALL, play: ['player.ts'], render: ['snapshot.ts'] },
  'ui/draw': { math: ALL, livery: ALL, render: ['snapshot.ts'] },
  'ui/base': { 'ui/draw': ALL },
  'ui/widgets': {
    livery: ALL,
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
  },
  'ui/guide': { 'ui/draw': ALL, 'ui/base': ALL, 'ui/widgets': ALL },
  'ui/globe': {
    math: ALL,
    planet: ['land/planet.ts'],
    play: ['player.ts'],
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
  },
  'ui/sea': {
    math: ALL,
    planet: ['cells.ts'],
    sim: ['gun-kinds.ts'],
    play: ['player.ts'],
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
    'ui/widgets': ALL,
    'ui/guide': ALL,
    'ui/globe': ALL,
  },
  'ui/lobby': {
    math: ALL,
    planet: ['seeds.ts'],
    play: ['player.ts'],
    render: ['snapshot.ts'],
    career: ['commands.ts', 'views/'],
    'ui/draw': ALL,
    'ui/base': ALL,
    'ui/widgets': ALL,
    'ui/globe': ALL,
  },
  app: {
    math: ALL,
    livery: ALL,
    planet: ALL,
    sim: ALL,
    career: ALL,
    render: ['frame.ts', 'load.ts', 'snapshot.ts'],
    play: ALL,
    audio: ['audio.ts', 'listen.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
    'ui/widgets': ALL,
    'ui/guide': ALL,
    'ui/globe': ALL,
    'ui/sea': ALL,
    'ui/lobby': ALL,
  },
};

const THREE_IN = ['src/render/', 'src/app/stage.ts', 'src/app/frame-meter.ts'];

const DETERMINISTIC = ['math', 'livery', 'planet', 'sim', 'career'];

const ROOT = import.meta.dirname;

function boxOf(file) {
  const parts = file.split('/');
  if (parts[0] !== 'src') return null;
  const deep = parts[1] === 'ui' ? 3 : 2;
  return {
    box: parts.slice(1, deep).join('/'),
    inside: parts.slice(deep).join('/'),
  };
}

const boxes = {
  rules: {
    imports: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename),
          from = boxOf(file);
        if (!from) return {};
        const check = (node) => {
          const source = node.source?.value;
          if (typeof source !== 'string') return;
          if (!source.startsWith('.')) {
            if (
              /^three(\/|$)/.test(source) &&
              !THREE_IN.some((kept) => file.startsWith(kept))
            )
              context.report({
                node,
                message: `three.js is imported only in ${THREE_IN.join(', ')}`,
              });
            return;
          }
          const target = normalize(join(dirname(file), source.split('?')[0])),
            to = boxOf(target);
          if (!to) {
            context.report({
              node,
              message: `src/ imports nothing outside src/: ${target} is tooling`,
            });
            return;
          }
          if (to.box === from.box) return;
          const allowed = BOXES[from.box]?.[to.box];
          if (allowed === ALL) return;
          if (allowed === undefined) {
            context.report({
              node,
              message: `${from.box}/ may not import ${to.box}/`,
            });
            return;
          }
          if (
            !allowed.some((kept) =>
              kept.endsWith('/')
                ? to.inside.startsWith(kept)
                : to.inside === kept
            )
          )
            context.report({
              node,
              message: `${from.box}/ enters ${to.box}/ only through ${allowed.join(', ')}`,
            });
        };
        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
          ImportExpression: check,
        };
      },
    },
  },
};

const EXTENSIONS = [
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportAllDeclaration',
  'ImportExpression',
].map((node) => ({
  selector: `${node}[source.value=/^\\.(?!.*\\.ts(\\?.*)?$)/]`,
  message: 'Name a relative import with its .ts',
}));

const THREE = [
  {
    selector: 'Identifier[name=/^on(Before|After)(Compile|Render|Shadow)$/]',
    message: "No three.js render hooks: use three's node system",
  },
  {
    selector: 'MemberExpression[property.name=/^_[A-Za-z]/]',
    message: 'No private members',
  },
  {
    selector: "MemberExpression[property.name='prototype']",
    message: 'No patching classes',
  },
];

const LAYOUT = [
  {
    selector:
      "CallExpression[callee.property.name='getBoundingClientRect']:not(UnaryExpression[operator='void'] *)",
    message:
      'Draw from your own numbers: layout read while drawing is caught mid-animation',
  },
  {
    selector: "CallExpression[callee.name='boxOf']",
    message:
      'Draw from your own numbers: layout read while drawing is caught mid-animation',
  },
  {
    selector:
      "MemberExpression[property.name=/^(offset(Width|Height|Top|Left)|client(Width|Height))$/]:not(UnaryExpression[operator='void'] *)",
    message:
      'Draw from your own numbers: layout read while drawing is caught mid-animation',
  },
];

const THREE_SOURCE = {
  group: ['three/src/*'],
  message: "three's public entry points only",
};

export default [
  { ignores: ['dist/**', 'ios/**', 'node_modules/**'] },
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    linterOptions: { noInlineConfig: true },
    plugins: { '@typescript-eslint': tseslint.plugin, boxes },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true },
      ],
      'no-restricted-imports': ['error', { patterns: [THREE_SOURCE] }],
      'no-restricted-syntax': ['error', ...EXTENSIONS],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'boxes/imports': 'error',
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'never' },
      ],
      'no-restricted-syntax': ['error', ...EXTENSIONS, ...THREE],
    },
  },
  {
    files: ['src/ui/**/*.ts'],
    ignores: [
      'src/ui/base/trace.ts',
      'src/ui/base/page.ts',
      'src/ui/widgets/slider.ts',
      'src/ui/guide/bubble-host.ts',
      'src/ui/sea/feedback.ts',
    ],
    rules: {
      'no-restricted-syntax': ['error', ...EXTENSIONS, ...THREE, ...LAYOUT],
    },
  },
  {
    files: [`src/{${DETERMINISTIC.join(',')}}/**/*.ts`],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['Date', 'performance'].map((name) => ({
          name,
          message: `${DETERMINISTIC.join('/, ')}/ are deterministic: no clocks`,
        })),
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Seeded randomness only (math/random.ts)',
        },
      ],
    },
  },
];
