import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ORBITAL_ANCHORS,
  UNIVERSE_MODES,
  screenToUniverseMode,
} from './universeModes.ts';

describe('ARK.VOID 3D Universe Modes', () => {
  it('maps every workspace screen to a valid 3D universe mode', () => {
    const screens = [
      'welcome',
      'auth',
      'dashboard',
      'chat',
      'creative',
      'video',
      'audio',
      'dev',
      'research',
      'agents',
      'projects',
      'knowledge',
      'personalisation',
      'settings',
      'help',
    ] as const;

    for (const s of screens) {
      const modeId = screenToUniverseMode(s);
      assert.ok(UNIVERSE_MODES[modeId], `Missing universe mode for screen "${s}"`);
    }
  });

  it('gives each primary capability a distinct dominant geometric signature', () => {
    assert.equal(UNIVERSE_MODES.chat.streamIntensity, 1.0);
    assert.equal(UNIVERSE_MODES.video.orbitSweep, 1.0);
    assert.equal(UNIVERSE_MODES.audio.waveAmplitude, 1.0);
    assert.equal(UNIVERSE_MODES.dev.precisionLock, 1.0);
    assert.equal(UNIVERSE_MODES.research.nodeSpread, 1.0);
    assert.equal(UNIVERSE_MODES.agents.pathwayActivity, 1.0);
    assert.equal(UNIVERSE_MODES.knowledge.memoryRings, 1.0);
    assert.equal(UNIVERSE_MODES.creative.crystalOpen, 1.0);
  });

  it('keeps orbital anchors unique and balanced on left and right hemispheres', () => {
    assert.equal(ORBITAL_ANCHORS.length, 8);
    const ids = new Set(ORBITAL_ANCHORS.map((a) => a.id));
    assert.equal(ids.size, 8);
    const leftCount = ORBITAL_ANCHORS.filter((a) => a.position.align === 'left').length;
    const rightCount = ORBITAL_ANCHORS.filter((a) => a.position.align === 'right').length;
    assert.equal(leftCount, 4);
    assert.equal(rightCount, 4);
  });
});
