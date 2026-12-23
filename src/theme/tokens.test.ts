import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateAccentRamp, isValidHexColor, wcagContrastRatio } from './tokens.ts';
import {
  getMorphismDefinition,
  isEffectCompatible,
  MORPHISM_DEFINITIONS,
  sanitizeSecondaryEffect,
} from './morphisms.ts';

describe('ARK.VOID Modular Theme Engine', () => {
  it('validates 6-digit hex color strings', () => {
    assert.equal(isValidHexColor('#10b981'), true);
    assert.equal(isValidHexColor('#050506'), true);
    assert.equal(isValidHexColor('#fff'), false);
    assert.equal(isValidHexColor('emerald'), false);
  });

  it('auto-lifts obsidian black accent in dark mode to preserve contrast', () => {
    const obsidianDark = generateAccentRamp('#050506', 'dark');
    assert.equal(obsidianDark.hex, '#e4e4e7');
    assert.ok(obsidianDark.contrastVsDark > 12);
    assert.equal(obsidianDark.wcagAA, true);

    const obsidianLight = generateAccentRamp('#18181b', 'light');
    assert.equal(obsidianLight.hex, '#18181b');
    assert.ok(obsidianLight.contrastVsLight > 15);
  });

  it('generates readable emerald green ramp for both dark and light modes', () => {
    const darkRamp = generateAccentRamp('#10b981', 'dark');
    const lightRamp = generateAccentRamp('#10b981', 'light');
    assert.equal(darkRamp.hex, '#10b981');
    assert.equal(lightRamp.hex, '#10b981');
    assert.ok(wcagContrastRatio('#10b981', '#070809') > 7);
    assert.notEqual(darkRamp.hover, lightRamp.hover);
  });

  it('includes featured glassmorphism, aurora, and minimal-flat morphisms plus new industrial materials', () => {
    const featuredIds = MORPHISM_DEFINITIONS.filter((m) => m.featured).map((m) => m.id);
    assert.deepEqual(featuredIds, ['glassmorphism', 'aurora', 'minimal-flat']);
    assert.equal(getMorphismDefinition('minimal-flat').defaultBlurPx, 0);
    assert.equal(getMorphismDefinition('aurora').usesAmbientGradient, true);
    assert.ok(MORPHISM_DEFINITIONS.some((m) => m.id === 'crystal-glass'));
    assert.ok(MORPHISM_DEFINITIONS.some((m) => m.id === 'chrome'));
    assert.ok(MORPHISM_DEFINITIONS.some((m) => m.id === 'ceramic'));
  });

  it('enforces compatible secondary effects per primary material', () => {
    assert.equal(isEffectCompatible('minimal-flat', 'ambient-glow'), false);
    assert.equal(isEffectCompatible('minimal-flat', 'fine-grain'), true);
    assert.equal(sanitizeSecondaryEffect('minimal-flat', 'ambient-glow'), 'none');
    assert.equal(isEffectCompatible('crystal-glass', 'specular-rim'), true);
    assert.equal(sanitizeSecondaryEffect('liquid-glass', 'specular-rim'), 'specular-rim');
  });
});
