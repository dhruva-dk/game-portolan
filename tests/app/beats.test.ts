import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS } from '../../src/audio/bank.ts';
import { CUES, CUE_NAMES, soundOf, type Cue } from '../../src/audio/cues.ts';
import { BEATS } from '../../src/ui/base/beats.ts';

test('every beat the interface asks for is a cue on the interface bus, and the sound it plays is short', () => {
  for (const b of BEATS) {
    assert.ok(
      CUE_NAMES.some((c) => c === b),
      b
    );
    const cue = CUES[b as Cue];
    assert.equal(cue.bus, 'ui', b);
    const x = SOUNDS[soundOf(cue, null)].make(48000, 1);
    assert.ok(
      x.length / 48000 <= (b === 'slam' ? 0.9 : 0.45),
      `${b} ${x.length / 48000} s`
    );
  }
});
