import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThemePaletteToken,
  convertUnitValue,
  executeStructuredTool,
  safeEvaluateMath,
} from './tools.ts';

describe('ARK.VOID Structured Tools', () => {
  it('safely evaluates arithmetic and scientific expressions without eval', () => {
    assert.equal(safeEvaluateMath('(245 * 1.18) + sqrt(144)'), 301.1);
    assert.equal(safeEvaluateMath('2 ^ 8 - 6'), 250);
    assert.equal(safeEvaluateMath('round(pi, 0)'), 3);
    assert.throws(() => safeEvaluateMath('10 / 0'), /Division by zero/);
    assert.throws(() => safeEvaluateMath('process.exit(1)'), /Unsupported|Unexpected/);
  });

  it('converts length, mass, temperature, and data units accurately', () => {
    const kmToMi = convertUnitValue(12.5, 'km', 'mi');
    assert.ok(Math.abs(kmToMi.result - 7.767139) < 0.001);

    const cToF = convertUnitValue(100, 'c', 'f');
    assert.equal(cToF.result, 212);

    const gbToMb = convertUnitValue(2, 'gb', 'mb');
    assert.equal(gbToMb.result, 2048);

    assert.throws(() => convertUnitValue(1, 'km', 'kg'), /Unsupported conversion/);
  });

  it('computes WCAG contrast ratios and CSS rgba tokens for hex accents', () => {
    const emerald = buildThemePaletteToken('#10b981');
    assert.equal(emerald.accent, '#10b981');
    assert.ok(emerald.contrastVsObsidian > 7);
    assert.equal(emerald.wcagAA, true);
    assert.equal(emerald.softSurface, 'rgba(16, 185, 129, 0.13)');
  });

  it('validates tool arguments and rejects unknown tools cleanly', async () => {
    const ctx = {
      getProviders: () => [
        { id: 'ark-native' as const, label: 'ARK.VOID Native', configured: true, enabled: true, isDefault: true, kind: 'from-scratch-local' as const, description: 'local' },
      ],
      getModels: () => [],
    };

    const okRes = await executeStructuredTool(
      { id: 't1', name: 'evaluate_math', arguments: { expression: '6 * 7' } },
      ctx,
    );
    assert.equal(okRes.ok, true);
    assert.equal(okRes.result.value, 42);

    const badTool = await executeStructuredTool(
      { id: 't2', name: 'exec_shell', arguments: { cmd: 'ls' } },
      ctx,
    );
    assert.equal(badTool.ok, false);

    const badArgs = await executeStructuredTool(
      { id: 't3', name: 'build_color_palette', arguments: { hex: 'not-a-hex' } },
      ctx,
    );
    assert.equal(badArgs.ok, false);
  });
});
