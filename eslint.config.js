import { dirname, join, normalize, relative } from 'node:path';
import tseslint from 'typescript-eslint';

const ALL = '*';

const BOXES = {
  math: {},
  livery: { math: ['color.ts', 'sphere.ts'] },
  planet: { math: ['noise3.ts', 'random.ts', 'scalar.ts', 'sphere.ts'] },
  sim: {
    math: ['random.ts', 'remembered.ts', 'scalar.ts', 'sphere.ts'],
    planet: ['cells.ts', 'land/planet.ts', 'sea/swell.ts'],
  },
  career: {
    math: ['random.ts', 'scalar.ts'],
    livery: ['livery.ts'],
    planet: ['seeds.ts'],
    sim: ['gun-kinds.ts', 'setup.ts', 'result.ts'],
  },
  render: {
    math: [
      'color.ts',
      'noise3.ts',
      'random.ts',
      'scalar.ts',
      'sphere.ts',
      'turn.ts',
    ],
    livery: ['livery.ts'],
    planet: [
      'cells.ts',
      'land/land.ts',
      'land/planet-terrain.ts',
      'land/planet.ts',
      'land/terrain-scatter.ts',
      'land/terrain.ts',
      'lattice.ts',
      'sea/cascades.ts',
      'sea/spectrum.ts',
      'sky/sun.ts',
      'sky/wind.ts',
      'world.ts',
    ],
    sim: ['gun-kinds.ts', 'pose.ts', 'storm.ts'],
  },
  play: {
    math: ['color.ts', 'random.ts', 'scalar.ts', 'sphere.ts', 'turn.ts'],
    livery: ['livery.ts'],
    planet: [
      'cells.ts',
      'land/coastline.ts',
      'land/land.ts',
      'land/planet.ts',
      'lattice.ts',
      'sea/swell.ts',
      'seeds.ts',
      'world.ts',
    ],
    sim: [
      'battle.ts',
      'bot/bot.ts',
      'collision.ts',
      'controls.ts',
      'crew-orders.ts',
      'depths.ts',
      'engine.ts',
      'fixed-step.ts',
      'gun-kinds.ts',
      'gun.ts',
      'gust.ts',
      'heal-slots.ts',
      'heal-use.ts',
      'health.ts',
      'indexed.ts',
      'loot.ts',
      'match.ts',
      'pose.ts',
      'ride.ts',
      'route.ts',
      'setup.ts',
      'ship.ts',
      'shot.ts',
      'sight.ts',
      'spawn.ts',
      'storm.ts',
      'territory-regain.ts',
      'territory.ts',
      'tuning.ts',
    ],
    render: ['snapshot.ts', 'ship/motion.ts', 'ship/mount.ts'],
  },
  audio: {
    math: ['random.ts', 'scalar.ts', 'sphere.ts'],
    play: ['player.ts'],
    render: ['snapshot.ts'],
  },
  'ui/draw': {
    math: ['color.ts', 'random.ts'],
    livery: ['livery.ts'],
    render: ['snapshot.ts'],
  },
  'ui/base': { 'ui/draw': ['ink.ts'] },
  'ui/widgets': {
    livery: ['livery.ts'],
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
  },
  'ui/guide': {
    'ui/draw': ['ink.ts'],
    'ui/base': ALL,
    'ui/widgets': ['speech-bubble.ts'],
  },
  'ui/globe': {
    math: ['scalar.ts', 'sphere.ts', 'turn.ts'],
    planet: ['land/planet.ts'],
    play: ['player.ts'],
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
  },
  'ui/sea': {
    math: ['color.ts', 'scalar.ts', 'sphere.ts'],
    planet: ['cells.ts'],
    sim: ['gun-kinds.ts'],
    play: ['player.ts'],
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
    'ui/widgets': ['button.ts', 'settings.ts', 'sheet.ts', 'speech-bubble.ts'],
    'ui/guide': ['bubble-host.ts'],
    'ui/globe': ['coasts.ts', 'storm-rings.ts'],
  },
  'ui/lobby': {
    math: ['scalar.ts', 'sphere.ts'],
    planet: ['seeds.ts'],
    play: ['player.ts'],
    render: ['snapshot.ts'],
    career: ['commands.ts', 'views/'],
    'ui/draw': ALL,
    'ui/base': ALL,
    'ui/widgets': ALL,
    'ui/globe': ['globe.ts', 'storm-rings.ts'],
  },
  app: {
    math: ['scalar.ts', 'sphere.ts'],
    planet: [
      'lattice.ts',
      'seeds.ts',
      'sky/sun.ts',
      'sky/weather.ts',
      'world.ts',
    ],
    sim: [
      'gun-kinds.ts',
      'match.ts',
      'result.ts',
      'rules.ts',
      'setup.ts',
      'spawn.ts',
      'storm.ts',
      'tuning.ts',
    ],
    career: [
      'apply.ts',
      'commands.ts',
      'fit.ts',
      'guide.ts',
      'guide/sea.ts',
      'lookup.ts',
      'staged.ts',
      'state.ts',
      'views/',
    ],
    render: ['frame.ts', 'load.ts', 'snapshot.ts'],
    play: [
      'chart-preview.ts',
      'depths-client.ts',
      'game.ts',
      'livery-look.ts',
      'lobby-camera.ts',
      'player.ts',
      'referee.ts',
    ],
    audio: ['audio.ts', 'listen.ts'],
    'ui/base': [
      'beats.ts',
      'clock.ts',
      'page.ts',
      'sequence.ts',
      'tap-gate.ts',
      'timers.ts',
      'tokens.ts',
      'touch.ts',
      'trace.ts',
    ],
    'ui/widgets': ['loading.ts', 'settings.ts', 'sheet.ts', 'veil.ts'],
    'ui/guide': ['bubble-host.ts', 'guide.ts'],
    'ui/globe': ['coasts.ts', 'globe.ts'],
    'ui/sea': [
      'fast-forward.ts',
      'hud.ts',
      'input.ts',
      'pause.ts',
      'stick.ts',
      'sunk-menu.ts',
    ],
    'ui/lobby': [
      'deal.ts',
      'lobby.ts',
      'negotiation.ts',
      'new-career.ts',
      'offseason.ts',
      'opponents.ts',
      'paint.ts',
      'paper.ts',
      'planet.ts',
      'port.ts',
      'result.ts',
      'settings.ts',
      'ship.ts',
      'sponsors.ts',
      'team.ts',
    ],
  },
};

const THREE_IN = ['src/render/', 'src/app/stage.ts', 'src/app/frame-meter.ts'];

const DETERMINISTIC = ['math', 'livery', 'planet', 'sim', 'career'];

const ROOT = import.meta.dirname;

const BUILT_ONCE = {
  'src/app/frames.ts': { createFrames: ['src/app/main.ts'] },
  'src/app/stage.ts': { createStage: ['src/app/main.ts'] },
  'src/app/frame-meter.ts': { createMeter: ['src/app/stage.ts'] },
  'src/app/save.ts': {
    indexedStore: ['src/app/main.ts'],
    saveQueue: ['src/app/main.ts'],
  },
  'src/app/settings-store.ts': {
    deviceStore: ['src/app/main.ts'],
    createSettings: ['src/app/main.ts'],
  },
  'src/app/moored-game.ts': { mooredGame: ['src/app/main.ts'] },
  'src/audio/audio.ts': { createAudio: ['src/app/main.ts'] },
  'src/ui/widgets/loading.ts': { createLoading: ['src/app/main.ts'] },
  'src/play/game.ts': { createGame: ['src/app/moored-game.ts'] },
  'src/ui/sea/input.ts': { createInput: ['src/app/moored-game.ts'] },
  'src/ui/base/clock.ts': { tick: ['src/app/frames.ts'] },
};

const WALL_TIME_IN = [
  'src/app/frames.ts',
  'src/ui/base/trace.ts',
  'src/render/load.ts',
  'src/render/land/bake.ts',
];

const TIMERS = [
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
];

const NO_WALL_TIME = {
  globals: [...TIMERS, 'performance', 'Date'].map((name) => ({
    name,
    message: `Time comes from the one clock (ui/base/clock.ts); wall time is read only in ${WALL_TIME_IN.join(', ')}`,
  })),
  properties: ['window', 'self', 'globalThis'].flatMap((object) =>
    [...TIMERS, 'performance'].map((property) => ({
      object,
      property,
      message: 'Time comes from the one clock (ui/base/clock.ts)',
    }))
  ),
};

const MODULE_STATE_IN = [
  'src/app/main.ts',
  'src/planet/cells.ts',
  'src/planet/land/terrain-grid.ts',
  'src/play/deeds.ts',
  'src/play/depths-worker.ts',
  'src/play/state.ts',
  'src/render/ship/build.ts',
  'src/render/ship/canvas.ts',
  'src/render/water/claimed.ts',
  'src/sim/bot/bot.ts',
  'src/sim/engine.ts',
  'src/ui/base/beats.ts',
  'src/ui/base/clock.ts',
  'src/ui/base/page.ts',
  'src/ui/base/redraw.ts',
  'src/ui/base/still.ts',
  'src/ui/base/tap-gate.ts',
  'src/ui/base/timers.ts',
  'src/ui/base/trace.ts',
  'src/ui/draw/ink.ts',
  'src/ui/draw/word.ts',
];

const OTHER_SOURCES = {
  timeStamp: {
    why: 'Pointer events carry their own time',
    in: [
      'src/ui/base/touch.ts',
      'src/ui/globe/globe.ts',
      'src/ui/widgets/list.ts',
    ],
  },
  currentTime: {
    why: 'The audio context keeps the sample clock',
    in: ['src/audio/audio.ts'],
  },
  random: {
    why: 'Randomness is seeded or handed in by the root',
    in: [
      'src/app/lobby-presenters.ts',
      'src/app/new-career-scene.ts',
      'src/ui/lobby/new-career.ts',
    ],
  },
};

function boxOf(file) {
  const parts = file.split('/');
  if (parts[0] !== 'src') return null;
  const deep = parts[1] === 'ui' ? 3 : 2;
  return {
    box: parts.slice(1, deep).join('/'),
    inside: parts.slice(deep).join('/'),
  };
}

const HOLDERS = ['Map', 'Set', 'WeakMap', 'WeakSet', 'Array'];

const boxes = {
  rules: {
    state: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename);
        if (!file.startsWith('src/') || MODULE_STATE_IN.includes(file))
          return {};
        const check = (node) => {
          if (
            node.parent.type !== 'Program' &&
            node.parent.parent?.type !== 'Program'
          )
            return;
          if (
            node.parent.type !== 'Program' &&
            node.parent.type !== 'ExportNamedDeclaration'
          )
            return;
          const held = node.declarations.some(
            (d) =>
              d.init?.type === 'NewExpression' &&
              d.init.arguments.length === 0 &&
              HOLDERS.includes(d.init.callee.name)
          );
          if (node.kind === 'let' || held)
            context.report({
              node,
              message:
                'A module keeps no state of its own: hold it in a value its maker returns (the listed holders are in MODULE_STATE_IN)',
            });
        };
        return { VariableDeclaration: check };
      },
    },
    sources: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename);
        if (!file.startsWith('src/')) return {};
        return {
          MemberExpression(node) {
            const name = node.property.name,
              source = Object.hasOwn(OTHER_SOURCES, name)
                ? OTHER_SOURCES[name]
                : null;
            if (!source || node.computed) return;
            if (name === 'random' && node.object.name !== 'Math') return;
            if (source.in.some((kept) => file.startsWith(kept))) return;
            context.report({
              node,
              message: `${source.why}: .${name} is read only in ${source.in.join(', ') || 'no file'}`,
            });
          },
        };
      },
    },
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
          const once = BUILT_ONCE[`${target}`];
          if (once)
            for (const spec of node.specifiers ?? []) {
              const name = spec.imported?.name ?? spec.local?.name,
                builders = once[name];
              if (builders && !builders.includes(file))
                context.report({
                  node: spec,
                  message: `${name} is called once, in ${builders.join(', ')}; take what it makes as an argument`,
                });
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
      'boxes/state': 'error',
      'boxes/sources': 'error',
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
    files: ['src/**/*.ts'],
    ignores: WALL_TIME_IN,
    rules: {
      'no-restricted-globals': ['error', ...NO_WALL_TIME.globals],
      'no-restricted-properties': ['error', ...NO_WALL_TIME.properties],
    },
  },
  {
    files: [`src/{${DETERMINISTIC.join(',')}}/**/*.ts`],
    rules: {
      'no-restricted-properties': [
        'error',
        ...NO_WALL_TIME.properties,
        {
          object: 'Math',
          property: 'random',
          message: 'Seeded randomness only (math/random.ts)',
        },
      ],
    },
  },
];
