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
      'lattice.ts',
      'sea/cascades.ts',
      'sea/spectrum.ts',
      'sky/sun.ts',
      'sky/wind.ts',
      'world.ts',
    ],
    sim: ['gun-kinds.ts', 'pose.ts', 'read.ts'],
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
      'depths.ts',
      'engine.ts',
      'gun-kinds.ts',
      'match.ts',
      'pose.ts',
      'read.ts',
      'setup.ts',
      'tuning.ts',
    ],
    render: ['snapshot.ts'],
  },
  audio: {
    math: ['random.ts', 'scalar.ts', 'sphere.ts'],
    sim: ['gun-kinds.ts'],
    play: ['deed.ts', 'status.ts'],
    render: ['snapshot.ts'],
  },
  'ui/draw': {
    math: ['color.ts', 'random.ts'],
    livery: ['livery.ts'],
    render: ['snapshot.ts'],
  },
  'ui/base': { 'ui/draw': ['ink.ts'] },
  'ui/widgets': { livery: ['livery.ts'], 'ui/draw': ALL, 'ui/base': ALL },
  'ui/guide': {
    'ui/draw': ['ink.ts'],
    'ui/base': ALL,
    'ui/widgets': ['speech-bubble.ts'],
  },
  'ui/globe': {
    math: ['scalar.ts', 'sphere.ts', 'turn.ts'],
    planet: ['land/planet.ts'],
    play: ['status.ts'],
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
  },
  'ui/sea': {
    math: ['color.ts', 'scalar.ts', 'sphere.ts'],
    planet: ['cells.ts'],
    sim: ['gun-kinds.ts'],
    play: ['deed.ts', 'status.ts', 'thumbs.ts'],
    render: ['snapshot.ts'],
    'ui/draw': ALL,
    'ui/base': ALL,
    'ui/widgets': ['button.ts', 'settings.ts', 'sheet.ts', 'speech-bubble.ts'],
    'ui/guide': ['bubble-host.ts'],
    'ui/globe': ['coasts.ts', 'storm-rings.ts'],
  },
  'ui/lobby': {
    math: ['scalar.ts', 'sphere.ts'],
    livery: ['livery.ts'],
    play: ['chart.ts'],
    render: ['snapshot.ts'],
    career: ['commands.ts', 'views/'],
    'ui/draw': ALL,
    'ui/base': ALL,
    'ui/widgets': [
      'button.ts',
      'card.ts',
      'field.ts',
      'list.ts',
      'picker.ts',
      'settings.ts',
      'sheet.ts',
      'speech-bubble.ts',
      'stepper.ts',
    ],
    'ui/globe': ['globe.ts', 'sight.ts', 'storm-rings.ts'],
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
      'people.ts',
      'raced.ts',
      'state.ts',
      'views/',
    ],
    render: ['frame.ts', 'load.ts', 'snapshot.ts'],
    play: [
      'chart.ts',
      'chart-preview.ts',
      'depths-client.ts',
      'game.ts',
      'livery-look.ts',
      'lobby-camera.ts',
      'referee.ts',
      'status.ts',
      'thumbs.ts',
    ],
    audio: ['audio.ts', 'listen.ts'],
    'ui/base': ALL,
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
    'ui/lobby': ['calls.ts', 'new-career.ts', 'screens.ts'],
  },
};

const THREE_IN = {
  'src/render/': 'the box that draws: it alone builds a scene',
  'src/app/stage.ts': 'makes the one renderer and the canvas it draws to',
  'src/app/frame-meter.ts':
    'asks the renderer how long the GPU took over a frame',
  'tools/render/':
    'the render tools build the same meshes to measure and picture them',
};

const THREE_PLACES = Object.keys(THREE_IN);

const DETERMINISTIC = ['math', 'livery', 'planet', 'sim', 'career'];

const ROOT = import.meta.dirname;

const BUILT_ONCE = {
  'src/ui/base/frames.ts': { createFrames: ['src/app/main.ts'] },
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
  'src/app/play-service.ts': { createPlayService: ['src/app/main.ts'] },
  'src/audio/audio.ts': { createAudio: ['src/app/main.ts'] },
  'src/ui/widgets/loading.ts': { createLoading: ['src/app/main.ts'] },
  'src/app/new-career-service.ts': {
    createNewCareerService: ['src/app/main.ts'],
  },
  'src/ui/lobby/new-career.ts': {
    createNewCareer: ['src/app/new-career-service.ts'],
  },
  'src/play/game.ts': { createGame: ['src/app/play-service.ts'] },
  'src/ui/sea/input.ts': { createInput: ['src/app/play-service.ts'] },
  'src/ui/guide/guide.ts': {
    createGuide: ['src/app/lobby-scene.ts', 'src/app/race-scene.ts'],
  },
  'src/ui/base/clock.ts': {
    tick: ['src/ui/base/frames.ts'],
    timeFrom: ['src/ui/base/frames.ts'],
  },
};

const WALL_TIME_IN = {
  'src/ui/base/frames.ts':
    "drives the one clock from the platform's frames and timers",
  'src/ui/base/trace.ts':
    'stamps the debug trace with real time, which no other file in src reads',
};

const TIMERS = [
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'MessageChannel',
  'scheduler',
];

const FRAME_CALLBACKS = [
  'requestVideoFrameCallback',
  'cancelVideoFrameCallback',
];

const noWallTime = (places) => ({
  globals: [...TIMERS, 'performance', 'Date'].map((name) => ({
    name,
    message: `Time comes from the one clock (ui/base/clock.ts); wall time is read only in ${places.join(', ')}`,
  })),
  properties: [
    ...['window', 'self', 'globalThis'].flatMap((object) =>
      [...TIMERS, 'performance', 'Date'].map((property) => ({
        object,
        property,
        message: 'Time comes from the one clock (ui/base/clock.ts)',
      }))
    ),
    ...FRAME_CALLBACKS.map((property) => ({
      property,
      message: 'Time comes from the one clock (ui/base/clock.ts)',
    })),
    {
      object: 'AbortSignal',
      property: 'timeout',
      message: 'Time comes from the one clock (ui/base/clock.ts)',
    },
  ],
});

const NO_WALL_TIME = noWallTime(Object.keys(WALL_TIME_IN));

const MODULE_STATE_IN = {
  'src/ui/base/beats.ts':
    'one page has one set of beats: when each last fired, who hears them and which elements are hooked',
  'src/ui/base/clock.ts':
    'the one clock: its time and whether it runs, ticked only by frames.ts',
  'src/ui/base/page.ts':
    'the one page: its viewport, its overlay layer and who is told of a resize',
  'src/ui/base/still.ts':
    'remembers per element, weakly, which effect never ends and which move was interrupted',
  'src/ui/base/tap-gate.ts':
    'the one tap gate: the press in hand and the act each element answers with',
  'src/ui/base/timers.ts': 'the names of the waits pending on the one clock',
  'src/ui/base/trace.ts':
    'the debug trace: its lines, watchers and counters, which no game value reads',
  'src/ui/draw/ink.ts':
    'a counter that gives each gradient and clip an id no other on the page has',
};

const CHECKED = ['src/', 'tools/'];

const TOOL_STATE_IN = {
  'tools/sim/world.ts':
    'keeps the last few planets it made, so a run of matches on one planet makes it once',
};

const TOOL_SOURCES_IN = {
  'tools/app/main.ts': {
    why: 'the debug page is a root, as src/app/main.ts is, and rolls a new career name',
    names: ['random'],
  },
};

const TOOL_WALL_TIME_IN = {
  'tools/stopwatch.ts':
    'times a run for what a tool reports; the time never reaches a match',
  'tools/out.ts': 'names each capture folder by the hour it was made',
  'tools/app/pool.ts': 'ends a worker whose match runs past its time',
};

const NO_TOOL_WALL_TIME = noWallTime(Object.keys(TOOL_WALL_TIME_IN));

const OTHER_SOURCES = {
  timeStamp: {
    why: 'Pointer events carry their own time',
    in: ['src/ui/base/touch.ts'],
  },
  currentTime: {
    why: 'The audio context keeps the sample clock',
    in: ['src/audio/audio.ts'],
  },
  random: {
    why: 'Randomness is seeded or handed in by the root',
    from: 'Math',
    in: ['src/app/main.ts'],
  },
  getRandomValues: {
    why: 'Randomness is seeded or handed in by the root',
    in: [],
  },
  randomUUID: { why: 'Randomness is seeded or handed in by the root', in: [] },
};

const keyOf = (key, computed) =>
  !computed && key.type === 'Identifier'
    ? key.name
    : key.type === 'Literal' && typeof key.value === 'string'
      ? key.value
      : key.type === 'TemplateLiteral' && key.expressions.length === 0
        ? key.quasis[0].value.cooked
        : null;

const nameOf = (node) =>
  node?.type === 'Identifier'
    ? node.name
    : node?.type === 'MemberExpression'
      ? keyOf(node.property, node.computed)
      : null;

function boxOf(file) {
  const parts = file.split('/');
  if (parts[0] !== 'src' && parts[0] !== 'tools') return null;
  const deep = parts[1] === 'ui' ? 3 : 2;
  if (parts.length <= deep) return null;
  return {
    root: parts[0],
    box: parts.slice(1, deep).join('/'),
    inside: parts.slice(deep).join('/'),
  };
}

function beneath(box, seen = new Set()) {
  for (const to of Object.keys(BOXES[box] ?? {}))
    if (!seen.has(to)) beneath(to, seen.add(to));
  return seen;
}

const TOOLS_AT_ROOT = {
  'tools/out.ts': {
    why: 'writes what a tool reports and reaches no box',
    reaches: [],
  },
  'tools/stopwatch.ts': {
    why: 'times what a tool reports and reaches no box',
    reaches: [],
  },
  'tools/cli.ts': {
    why: 'the command line runs the tools of every box',
    reaches: ALL,
  },
};

const PROJECT_PATH = /^(\/|(src|tools|tests)\/)/;

const whole = (node) =>
  node.type === 'ImportDeclaration' ? 'ImportSpecifier' : 'ExportSpecifier';

const LOOKUPS = ['Map', 'Set'];

const VALUES = ['RegExp', 'TextEncoder', 'TextDecoder'];

const calleeName = (callee) =>
  callee.type === 'Identifier'
    ? callee.name
    : callee.type === 'MemberExpression' && !callee.computed
      ? `${calleeName(callee.object)}.${callee.property.name}`
      : '';

const TYPED = [
  'Int8Array',
  'Uint8Array',
  'Uint8ClampedArray',
  'Int16Array',
  'Uint16Array',
  'Int32Array',
  'Uint32Array',
  'Float32Array',
  'Float64Array',
  'BigInt64Array',
  'BigUint64Array',
];

const lookup = (made) => {
  const name = calleeName(made.callee),
    [first] = made.arguments;
  return (
    VALUES.includes(name) ||
    name.startsWith('Intl.') ||
    (LOOKUPS.includes(name) && first !== undefined) ||
    (TYPED.includes(name) && first?.type === 'ArrayExpression')
  );
};

const FUNCTIONS = [
  'ArrowFunctionExpression',
  'FunctionExpression',
  'FunctionDeclaration',
  'ClassBody',
];

function madeIn(node) {
  if (!node || typeof node.type !== 'string' || FUNCTIONS.includes(node.type))
    return [];
  const inner = Object.entries(node)
    .filter(([key]) => key !== 'parent')
    .flatMap(([, value]) =>
      Array.isArray(value) ? value.flatMap(madeIn) : madeIn(value)
    );
  return node.type === 'NewExpression' ? [node, ...inner] : inner;
}

const ENGINE = [
  'math',
  'livery',
  'planet',
  'sim',
  'career',
  'render',
  'play',
  'audio',
].map((box) => `src/${box}/`);

const NAMED_TYPES_IN = ['src/'];

const TUNING_IN = ENGINE;

const STRUCTURAL = [0, 1, 2, 0.5];

const SOUND_RECIPE =
  'a sound recipe: its partials, filter corners and envelope times are the sound itself, pinned by the sounds hash';

const SHIP_FORM =
  "the galleon's drawn form: each number places a plank, a spar, a sail's curve or a gun's profile, and the bytes they make are pinned by the ship buffers' hash";

const RECIPES_IN = {
  'src/render/ship/gun-shape.ts': SHIP_FORM,
  'src/render/ship/hull.ts': SHIP_FORM,
  'src/render/ship/lines.ts': SHIP_FORM,
  'src/render/ship/rig.ts': SHIP_FORM,
  'src/render/ship/sails.ts': SHIP_FORM,
  'src/audio/sounds/blows.ts': SOUND_RECIPE,
  'src/audio/sounds/guns.ts': SOUND_RECIPE,
  'src/audio/sounds/sea.ts': SOUND_RECIPE,
  'src/audio/sounds/ui.ts': SOUND_RECIPE,
};

const INDEX_MATH = ['BinaryExpression', 'UnaryExpression'];

const indexes = (node) => {
  for (let at = node; at.parent; at = at.parent) {
    const { parent } = at;
    if (parent.type === 'MemberExpression' && parent.computed)
      return parent.property === at;
    if (!INDEX_MATH.includes(parent.type)) return false;
  }
  return false;
};

const namedAtTop = (node) => {
  for (let at = node.parent; at; at = at.parent) {
    if (FUNCTIONS.includes(at.type)) return false;
    if (at.type === 'VariableDeclaration')
      return (
        at.kind === 'const' &&
        (at.parent.type === 'Program' ||
          at.parent.type === 'ExportNamedDeclaration')
      );
  }
  return false;
};

const DERIVED = [
  'ReturnType',
  'Parameters',
  'InstanceType',
  'ConstructorParameters',
];

const HOLDERS_IN = {
  'src/ui/base/hold.ts':
    'holds one value per view, moved only by the reducer it is handed',
  'src/ui/base/timers.ts':
    'keeps the handle of a frame loop between the frames it runs',
  'src/ui/base/frames.ts':
    "drives the clock from the platform's frame and timer handles",
  'src/play/game.ts':
    'keeps the one playing record every call on the game reads and replaces',
  'src/play/depths-worker.ts':
    "keeps the charted waters between the worker's messages, which arrive one at a time on the worker's own thread",
  'src/math/random.ts':
    'keeps the state of a seeded generator between draws, so a seed gives one sequence',
};

const HELD_IN = ['src/'];

const MUTATORS = [
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
  'set',
  'add',
  'delete',
  'clear',
];

const MADE_FOR_STATE = ['ObjectExpression', 'ArrayExpression'];

const madeForState = (init) =>
  init !== null &&
  (MADE_FOR_STATE.includes(init.type) ||
    (init.type === 'NewExpression' &&
      ['Map', 'Set', 'WeakMap', 'WeakSet', 'Array', 'Object'].includes(
        calleeName(init.callee)
      )));

function writesThrough(id) {
  let node = id;
  while (node.parent.type === 'MemberExpression' && node.parent.object === node)
    node = node.parent;
  if (node === id) {
    const call = id.parent;
    return (
      call.type === 'CallExpression' &&
      call.arguments[0] === id &&
      call.callee.type === 'MemberExpression' &&
      nameOf(call.callee.object) === 'Object' &&
      keyOf(call.callee.property, call.callee.computed) === 'assign'
    );
  }
  const up = node.parent;
  if (up.type === 'AssignmentExpression' && up.left === node) return true;
  if (up.type === 'UpdateExpression') return true;
  if (up.type === 'UnaryExpression' && up.operator === 'delete') return true;
  if (
    up.type === 'CallExpression' &&
    up.callee === node &&
    node.type === 'MemberExpression' &&
    MUTATORS.includes(keyOf(node.property, node.computed))
  )
    return true;
  return false;
}

const boxes = {
  rules: {
    named: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename);
        if (!NAMED_TYPES_IN.some((kept) => file.startsWith(kept))) return {};
        return {
          TSTypeReference(node) {
            if (
              DERIVED.includes(nameOf(node.typeName)) &&
              (node.typeArguments?.params ?? []).some(
                (param) => param.type === 'TSTypeQuery'
              )
            )
              context.report({
                node,
                message: `Name the type: write its interface where it is made, not ${nameOf(node.typeName)}<typeof …>`,
              });
          },
        };
      },
    },
    tuning: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename);
        if (
          !TUNING_IN.some((kept) => file.startsWith(kept)) ||
          file.endsWith('/tuning.ts') ||
          Object.hasOwn(RECIPES_IN, file)
        )
          return {};
        return {
          Literal(node) {
            if (
              typeof node.value !== 'number' ||
              STRUCTURAL.includes(node.value) ||
              node.parent.type === 'TSLiteralType' ||
              (node.parent.type === 'Property' && node.parent.key === node) ||
              indexes(node) ||
              namedAtTop(node)
            )
              return;
            context.report({
              node,
              message: `Name ${node.raw}: a tuned value sits in a module-level const or a tuning.ts (recipes are in RECIPES_IN)`,
            });
          },
        };
      },
    },
    state: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename);
        if (
          !CHECKED.some((root) => file.startsWith(root)) ||
          Object.hasOwn(MODULE_STATE_IN, file) ||
          Object.hasOwn(TOOL_STATE_IN, file)
        )
          return {};
        const report = (node) =>
          context.report({
            node,
            message:
              'A module keeps no state of its own: hold it in a value its maker returns (the listed holders are in MODULE_STATE_IN)',
          });
        const check = (node) => {
          if (
            node.parent.type !== 'Program' &&
            node.parent.type !== 'ExportNamedDeclaration'
          )
            return;
          if (node.kind !== 'const') return report(node);
          for (const d of node.declarations)
            for (const made of madeIn(d.init)) if (!lookup(made)) report(made);
        };
        return { VariableDeclaration: check };
      },
    },
    sources: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename);
        if (!CHECKED.some((root) => file.startsWith(root))) return {};
        const read = (node, name, from) => {
          const source = Object.hasOwn(OTHER_SOURCES, name)
            ? OTHER_SOURCES[name]
            : null;
          if (!source) return;
          if (source.from && nameOf(from) !== source.from) return;
          if (source.in.some((kept) => file.startsWith(kept))) return;
          if (TOOL_SOURCES_IN[file]?.names.includes(name)) return;
          context.report({
            node,
            message: `${source.why}: .${name} is read only in ${source.in.join(', ') || 'no file'}`,
          });
        };
        return {
          MemberExpression(node) {
            read(node, keyOf(node.property, node.computed), node.object);
          },
          ObjectPattern(node) {
            const from =
              node.parent.type === 'VariableDeclarator'
                ? node.parent.init
                : node.parent.type === 'AssignmentExpression'
                  ? node.parent.right
                  : null;
            for (const p of node.properties)
              if (p.type === 'Property')
                read(p, keyOf(p.key, p.computed), from);
          },
        };
      },
    },
    captured: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename);
        if (
          !HELD_IN.some((root) => file.startsWith(root)) ||
          Object.hasOwn(HOLDERS_IN, file)
        )
          return {};
        const inner = (scope) => scope.variableScope.type === 'function';
        return {
          'Program:exit'(program) {
            const scopes = context.sourceCode.scopeManager.scopes;
            for (const scope of scopes) {
              if (!inner(scope)) continue;
              for (const v of scope.variables) {
                const def = v.defs[0];
                if (def?.type !== 'Variable') continue;
                const kind = def.parent.kind,
                  home = v.scope.variableScope;
                const away = v.references.filter(
                  (r) => r.from.variableScope !== home
                );
                if (kind === 'let' && away.length > 0)
                  context.report({
                    node: def.name,
                    message: `${v.name} is a let a nested function keeps: hold the value in hold() and move it by its reducer (holders are in HOLDERS_IN)`,
                  });
                else if (
                  kind === 'const' &&
                  def.node.init !== undefined &&
                  madeForState(def.node.init)
                )
                  for (const r of away)
                    if (writesThrough(r.identifier))
                      context.report({
                        node: r.identifier,
                        message: `${v.name} is state written from a nested function: hold it in hold() and move it by its reducer`,
                      });
              }
            }
            void program;
          },
        };
      },
    },
    imports: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const file = relative(ROOT, context.filename),
          from = boxOf(file),
          top = TOOLS_AT_ROOT[file];
        if (!from && !top) return {};
        const fromTool = (node, target) => {
          const to = boxOf(target),
            root = TOOLS_AT_ROOT[target];
          if (target.startsWith('tests/'))
            return context.report({
              node,
              message: `A tool takes nothing from tests/: ${target}`,
            });
          if (!to && !root) {
            if (target.startsWith('tools/') || target.startsWith('src/'))
              context.report({
                node,
                message: `${target} is no box's: name it in TOOLS_AT_ROOT`,
              });
            return;
          }
          const reaches = from
            ? new Set([from.box, ...beneath(from.box)])
            : top.reaches;
          if (root && root.reaches.length === 0) return;
          if (reaches === ALL || (to && reaches.has(to.box))) return;
          context.report({
            node,
            message: `A tool of ${from ? `${from.box}/` : file} reaches only its box and those beneath it, not ${target}`,
          });
        };
        const check = (node) => {
          const source = node.source?.value;
          if (typeof source !== 'string') return;
          if (PROJECT_PATH.test(source)) {
            context.report({
              node,
              message: `Name a project file by its relative path: ${source}`,
            });
            return;
          }
          if (!source.startsWith('.')) {
            if (
              /^three(\/|$)/.test(source) &&
              !THREE_PLACES.some((kept) => file.startsWith(kept))
            )
              context.report({
                node,
                message: `three.js is imported only in ${THREE_PLACES.join(', ')}`,
              });
            return;
          }
          const target = normalize(join(dirname(file), source.split('?')[0])),
            to = boxOf(target);
          if (!file.startsWith('src/')) return fromTool(node, target);
          if (!to || to.root !== 'src') {
            context.report({
              node,
              message: `src/ imports nothing outside src/: ${target} is tooling`,
            });
            return;
          }
          const once = BUILT_ONCE[`${target}`];
          if (
            once &&
            (node.type === 'ExportAllDeclaration' ||
              node.type === 'ImportExpression' ||
              node.specifiers.length === 0 ||
              node.specifiers.some((spec) => spec.type !== whole(node)))
          )
            context.report({
              node,
              message: `${target} builds what is made once: take it by named imports only`,
            });
          else if (once)
            for (const spec of node.specifiers) {
              const name = spec.imported?.name ?? spec.local.name,
                builders = once[name];
              if (builders && node.type === 'ExportNamedDeclaration')
                context.report({
                  node: spec,
                  message: `${name} is called once, in ${builders.join(', ')}; it is not handed on`,
                });
              else if (builders && !builders.includes(file))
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

const DRAWN_FROM_OWN =
  'Draw from your own numbers: layout read while drawing is caught mid-animation';

const LAYOUT = {
  box: [
    "CallExpression[callee.property.name='getBoundingClientRect']",
    "CallExpression[callee.name='boxOf']",
    'MemberExpression[property.name=/^(offset(Width|Height|Top|Left)|client(Width|Height))$/]',
  ],
  style: [
    "CallExpression[callee.name='getComputedStyle']",
    "CallExpression[callee.property.name='getComputedStyle']",
  ],
  window: ['Identifier[name=/^inner(Width|Height)$/]'],
  scroll: ['MemberExpression[property.name=/^scroll(Width|Height)$/]'],
  ruler: ["CallExpression[callee.property.name='measureText']"],
};

const LAYOUT_EXEMPT = {
  'src/ui/base/trace-audit.ts':
    'the debug audit measures what lies under a finger to report a tap that missed',
  'src/ui/base/page.ts':
    'the one place the viewport and an element box are read from the page',
  'src/ui/widgets/slider.ts':
    "a drag becomes a value by the track's box at the moment of the press",
  'src/ui/guide/bubble-host.ts':
    'places the guide bubble beside its anchor, wherever the page laid the anchor out',
  'src/ui/sea/feedback.ts':
    'flies a mark from where it was won to the box of the slot that keeps it',
};

const LAYOUT_READ_IN = {
  'src/ui/draw/word.ts': {
    reads: ['ruler'],
    why: 'measures a word on a canvas ruler, off the page, to fit it to a width',
  },
  'src/ui/base/trace-book.ts': {
    reads: ['scroll'],
    why: 'keeps the debug log scrolled to its last line',
  },
  'src/ui/base/beats.ts': {
    reads: ['style'],
    why: 'reads how long a CSS animation lasts to lay its beats along it',
  },
  'src/ui/sea/input.ts': {
    reads: ['style'],
    why: "writes the canvas's touch-action into the trace of a press",
  },
};

const layoutBut = (kept = []) =>
  Object.entries(LAYOUT)
    .filter(([kind]) => !kept.includes(kind))
    .flatMap(([, selectors]) =>
      selectors.map((selector) => ({ selector, message: DRAWN_FROM_OWN }))
    );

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
    files: ['tools/**/*.ts'],
    rules: {
      'boxes/imports': 'error',
      'boxes/state': 'error',
      'boxes/sources': 'error',
    },
  },
  {
    files: ['tools/**/*.ts'],
    ignores: Object.keys(TOOL_WALL_TIME_IN),
    rules: {
      'no-restricted-globals': ['error', ...NO_TOOL_WALL_TIME.globals],
      'no-restricted-properties': ['error', ...NO_TOOL_WALL_TIME.properties],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'boxes/imports': 'error',
      'boxes/named': 'error',
      'boxes/tuning': 'error',
      'boxes/state': 'error',
      'boxes/sources': 'error',
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'never' },
      ],
      'no-restricted-syntax': ['error', ...EXTENSIONS, ...THREE],
    },
  },
  { files: ['src/**/*.ts'], rules: { 'boxes/captured': 'error' } },
  {
    files: ['src/ui/**/*.ts'],
    ignores: [...Object.keys(LAYOUT_EXEMPT), ...Object.keys(LAYOUT_READ_IN)],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...EXTENSIONS,
        ...THREE,
        ...layoutBut(),
      ],
    },
  },
  ...Object.entries(LAYOUT_READ_IN).map(([file, { reads: kept }]) => ({
    files: [file],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...EXTENSIONS,
        ...THREE,
        ...layoutBut(kept),
      ],
    },
  })),
  {
    files: ['src/**/*.ts'],
    ignores: Object.keys(WALL_TIME_IN),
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
