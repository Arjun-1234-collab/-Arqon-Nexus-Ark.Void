import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIVERSE_MATERIAL_FAMILIES,
  UNIVERSE_MATERIAL_PRESETS,
  resolveUniverseMaterial,
} from './materialPresets.ts';

describe('ARK.VOID 3D Material Physics Engine', () => {
  it('covers all four material families with multiple distinct physical presets', () => {
    for (const family of UNIVERSE_MATERIAL_FAMILIES) {
      const members = UNIVERSE_MATERIAL_PRESETS.filter((p) => p.family === family.id);
      assert.ok(members.length >= 4, `Expected >=4 presets for family ${family.id}, got ${members.length}`);
    }
  });

  it('gives presets genuinely distinct physical properties rather than color-only swaps', () => {
    const chrome = resolveUniverseMaterial('polished-chrome');
    const clay = resolveUniverseMaterial('soft-clay');
    const crystal = resolveUniverseMaterial('clear-crystal');
    const hologram = resolveUniverseMaterial('holographic');
    const emissive = resolveUniverseMaterial('controlled-emissive');

    assert.ok(chrome.heartMetalness >= 0.95 && chrome.heartRoughness <= 0.1);
    assert.ok(clay.heartMetalness === 0 && clay.heartRoughness >= 0.8 && clay.heartSheen > 0.4);
    assert.ok(crystal.heartTransmission >= 0.8 && crystal.heartIor >= 1.6);
    assert.ok(hologram.heartIridescence >= 0.9 && hologram.textureKind === 'holographic-grid');
    assert.ok(emissive.heartEmissiveBoost > 0.7);
  });

  it('resolves unique ids and falls back cleanly from UI morphisms', () => {
    const ids = new Set(UNIVERSE_MATERIAL_PRESETS.map((p) => p.id));
    assert.equal(ids.size, UNIVERSE_MATERIAL_PRESETS.length);
    assert.equal(resolveUniverseMaterial(undefined, 'chrome').id, 'polished-chrome');
    assert.equal(resolveUniverseMaterial(undefined, 'ceramic').id, 'smooth-ceramic');
    assert.equal(resolveUniverseMaterial('unknown-id', 'metallic').id, 'brushed-titanium');
  });
});
