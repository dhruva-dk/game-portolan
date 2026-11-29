import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idleLoop, idled } from '../../src/app/idle-loop.ts';
import type { Services } from '../../src/app/services.ts';
import { beat } from '../../src/ui/base/beats.ts';
import { resetClock, tick } from '../../src/ui/base/clock.ts';

class Pressable {
  readonly press: boolean;
  constructor(press: boolean) {
    this.press = press;
  }
  closest(selector: string) {
    return selector === '.press' && this.press ? this : null;
  }
}

if (!('Element' in globalThis))
  Object.assign(globalThis, { Element: Pressable });

type Heard = { screen: string; eye: string; hull: number; sound: number };

function fixture(o: { sound?: number } = {}) {
  const steps: [number, string][] = [];
  const taps: string[] = [];
  const cues: string[] = [];
  const heard: Heard[] = [];
  const listeners = new Map<string, (e: { target: unknown }) => void>();
  let drawn: ((dt: number) => { eye: string }) | null = null,
    frame = 0;
  const services = {
    stage: {
      draw(next: (dt: number) => { eye: string }) {
        drawn = next;
      },
    },
    play: {
      game: {
        status: () => ({ hull: frame }),
        kit: () => ({ kit: true }),
        snapshot: () => ({ eye: 'ground', frame }),
        step(dt: number, read: string) {
          frame++;
          steps.push([dt, read]);
        },
      },
      input: { read: () => 'thumbs' },
    },
    audio: {
      tap: (screen: string) => taps.push(screen),
      cue: (b: string) => cues.push(b),
      update(
        h: { screen: string; scene: { eye: string }; status: { hull: number } },
        sound: number
      ) {
        heard.push({
          screen: h.screen,
          eye: h.scene.eye,
          hull: h.status.hull,
          sound,
        });
      },
    },
    settings: { get: () => ({ sound: o.sound ?? 0.5 }) },
  } as unknown as Services;
  const layer = {
    addEventListener(type: string, act: (e: { target: unknown }) => void) {
      listeners.set(type, act);
    },
  } as unknown as HTMLElement;
  return {
    services,
    layer,
    steps,
    taps,
    cues,
    heard,
    frame: (dt: number) => drawn?.(dt),
    press: (on: boolean) =>
      listeners.get('pointerdown')?.({ target: new Pressable(on) }),
  };
}

test('each frame steps the game with what the input reads, and the sound hears the scene at the kept level', () => {
  const h = fixture({ sound: 0.25 });
  let screen: 'lobby' | 'settings' = 'lobby';
  idleLoop(h.services, {
    layer: h.layer,
    screen: () => screen,
    tapped: () => true,
    cued: () => true,
  });
  h.frame(0.016);
  screen = 'settings';
  const eye = h.frame(0.02)?.eye;
  assert.deepEqual(h.steps, [
    [0.016, 'thumbs'],
    [0.02, 'thumbs'],
  ]);
  assert.equal(eye, 'ground');
  assert.deepEqual(h.heard, [
    { screen: 'lobby', eye: 'ground', hull: 1, sound: 0.25 },
    { screen: 'settings', eye: 'ground', hull: 2, sound: 0.25 },
  ]);
});

test('a sky, while it has one, takes the eye of the scene that is drawn and heard', () => {
  const h = fixture();
  let aloft = true;
  idleLoop(h.services, {
    layer: h.layer,
    screen: () => 'lobby',
    tapped: () => true,
    cued: () => true,
    sky: () => (aloft ? 'sky' : null) as never,
  });
  assert.equal(h.frame(0.016)?.eye, 'sky');
  aloft = false;
  assert.equal(h.frame(0.016)?.eye, 'ground');
  assert.deepEqual(
    h.heard.map((x) => x.eye),
    ['sky', 'ground']
  );
});

test('a press on something pressable sounds a tap for the screen heard last, only while taps are wanted', () => {
  const h = fixture();
  let wanted = true;
  idleLoop(h.services, {
    layer: h.layer,
    screen: () => 'settings',
    tapped: () => wanted,
    cued: () => true,
  });
  h.press(true);
  h.press(false);
  h.frame(0.016);
  h.press(true);
  wanted = false;
  h.press(true);
  assert.deepEqual(h.taps, ['settings', 'settings']);
});

test('a beat is cued only while cues are wanted', () => {
  resetClock();
  const h = fixture();
  let wanted = false;
  idleLoop(h.services, {
    layer: h.layer,
    screen: () => 'lobby',
    tapped: () => true,
    cued: () => wanted,
  });
  beat('coin');
  wanted = true;
  tick(10_000);
  beat('coin');
  assert.deepEqual(h.cues, ['coin']);
  resetClock();
});

test('a tap sounds for the screen of the last frame, not the screen asked at the press', () => {
  const h = fixture();
  let screen: 'lobby' | 'settings' = 'lobby';
  idleLoop(h.services, {
    layer: h.layer,
    screen: () => screen,
    tapped: () => true,
    cued: () => true,
  });
  screen = 'settings';
  h.press(true);
  h.frame(0.016);
  screen = 'lobby';
  h.press(true);
  h.frame(0.016);
  h.press(true);
  assert.deepEqual(h.taps, ['lobby', 'settings', 'lobby']);
});

test('the idle loop keeps the screen it last heard and moves only when the screen does', () => {
  const lobby = { screen: 'lobby' as const };
  assert.equal(idled(lobby, { type: 'Heard', screen: 'lobby' }), lobby);
  assert.deepEqual(idled(lobby, { type: 'Heard', screen: 'settings' }), {
    screen: 'settings',
  });
  assert.equal(idled(lobby, { type: 'Frame', at: 1 }), lobby);
});
