import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ENV_MATERIALS,
  ALL_LIQUID_SHAPES,
  BUILT_IN_INFINITY_PRESETS,
  DEFAULT_ENV_STATE,
  DEFAULT_INFINITY_STATE,
  DEFAULT_UI_STATE,
  INFINITY_SYSTEMS,
  buildInfinityCssVariables,
  createCustomPreset,
  deleteCustomPreset,
  duplicatePreset,
  exportInfinityPresetJson,
  parseAndValidateInfinityImport,
  renameCustomPreset,
  resolveInfinityPreset,
  sanitizeEnvironmentState,
  sanitizeInfinityState,
  sanitizeInterfaceState,
} from './infinityEngine.ts';

test('INFINITY_SYSTEMS defines all 26 customisation systems mapped to both spheres', () => {
  assert.equal(INFINITY_SYSTEMS.length, 26);
  const envSystems = INFINITY_SYSTEMS.filter((s) => s.sphere === 'environment');
  const uiSystems = INFINITY_SYSTEMS.filter((s) => s.sphere === 'interface');
  assert.equal(envSystems.length, 15);
  assert.equal(uiSystems.length, 11);

  const numbers = new Set(INFINITY_SYSTEMS.map((s) => s.number));
  for (let i = 1; i <= 26; i++) {
    const padded = String(i).padStart(2, '0');
    assert.ok(numbers.has(padded), `Missing system number ${padded}`);
  }
});

test('EnvironmentEngineState key count stays safely below Firestore 96-key map limit', () => {
  assert.ok(
    Object.keys(DEFAULT_ENV_STATE).length <= 96,
    `DEFAULT_ENV_STATE has ${Object.keys(DEFAULT_ENV_STATE).length} keys (Firestore cap is 96)`,
  );
  assert.ok(
    Object.keys(DEFAULT_UI_STATE).length <= 64,
    `DEFAULT_UI_STATE has ${Object.keys(DEFAULT_UI_STATE).length} keys (Firestore cap is 64)`,
  );
});

test('built-in presets include all 14 required presets including Titanium Void and Crystal Horizon', () => {
  assert.equal(BUILT_IN_INFINITY_PRESETS.length, 14);
  const ids = BUILT_IN_INFINITY_PRESETS.map((p) => p.id);
  for (const id of [
    'cosmic-nebula',
    'holo-prism',
    'obsidian-glass',
    'liquid-titanium',
    'deep-space',
    'aurora-crystal',
    'quantum-chrome',
    'quantum-grid',
    'liquid-dimension',
    'deep-space-waves',
    'emerald-atmosphere',
    'holographic-universe',
    'titanium-void',
    'crystal-horizon',
  ]) {
    assert.ok(ids.includes(id), `Expected preset ${id}`);
  }
  const cosmic = BUILT_IN_INFINITY_PRESETS.find((p) => p.id === 'cosmic-nebula')!;
  const holo = BUILT_IN_INFINITY_PRESETS.find((p) => p.id === 'holo-prism')!;
  const qGrid = BUILT_IN_INFINITY_PRESETS.find((p) => p.id === 'quantum-grid')!;
  const dsWaves = BUILT_IN_INFINITY_PRESETS.find((p) => p.id === 'deep-space-waves')!;
  const tiVoid = BUILT_IN_INFINITY_PRESETS.find((p) => p.id === 'titanium-void')!;
  const crHorizon = BUILT_IN_INFINITY_PRESETS.find((p) => p.id === 'crystal-horizon')!;
  assert.equal(cosmic.environment.cosmicTheme, 'cosmic-nebula');
  assert.equal(holo.environment.cosmicTheme, 'holo-prism');
  assert.equal(qGrid.environment.gridVisible, true);
  assert.equal(dsWaves.environment.particleLinks, true);
  assert.equal(tiVoid.environment.liquidShape, 'sculptural');
  assert.equal(crHorizon.environment.liquidShape, 'multi-lobed');
  assert.ok(dsWaves.environment.waveIntensity > 1);
  assert.notEqual(cosmic.interface.panelMaterial, holo.interface.panelMaterial);
  assert.equal(ALL_LIQUID_SHAPES.length, 10);
  assert.equal(ALL_ENV_MATERIALS.length, 11);
});

test('sanitizers clamp out-of-range numbers and reject invalid enums/hex strings', () => {
  const env = sanitizeEnvironmentState({
    ringCount: 99,
    cameraFov: 120,
    primaryColor: 'not-a-hex',
    liquidShape: 'invalid' as never,
    roughness: -3,
    metalness: 9,
    gridDensity: 9,
    gridOpacity: -2,
    waveIntensity: 8,
    waveSpeed: -1,
    parallaxStrength: 5,
    bgAnimIntensity: 10,
    blobScale: 99,
    blobOffsetX: -20,
    lobeCount: 99,
    interactionMode: 'explode' as never,
    fogDensity: 5,
    emissionStrength: -1,
    gridVisible: true,
    particleLinks: true,
  });
  assert.equal(env.ringCount, 6);
  assert.equal(env.cameraFov, 62);
  assert.equal(env.primaryColor, DEFAULT_ENV_STATE.primaryColor);
  assert.equal(env.liquidShape, DEFAULT_ENV_STATE.liquidShape);
  assert.equal(env.roughness, 0);
  assert.equal(env.metalness, 1);
  assert.equal(env.gridDensity, 2);
  assert.equal(env.gridOpacity, 0);
  assert.equal(env.waveIntensity, 1.5);
  assert.equal(env.waveSpeed, 0);
  assert.equal(env.parallaxStrength, 1.5);
  assert.equal(env.bgAnimIntensity, 1.5);
  assert.equal(env.blobScale, 1.8);
  assert.equal(env.blobOffsetX, -2.5);
  assert.equal(env.lobeCount, 8);
  assert.equal(env.interactionMode, DEFAULT_ENV_STATE.interactionMode);
  assert.equal(env.fogDensity, 1);
  assert.equal(env.emissionStrength, 0);
  assert.equal(env.gridVisible, true);
  assert.equal(env.particleLinks, true);

  const ui = sanitizeInterfaceState({
    panelBlurPx: 999,
    panelRadius: 2,
    textScale: 5,
    fontWeight: 999 as never,
    navPosition: 'floating' as never,
  });
  assert.equal(ui.panelBlurPx, 36);
  assert.equal(ui.panelRadius, 4);
  assert.equal(ui.textScale, 1.3);
  assert.equal(ui.fontWeight, DEFAULT_UI_STATE.fontWeight);
  assert.equal(ui.navPosition, DEFAULT_UI_STATE.navPosition);

  const full = sanitizeInfinityState({ activePresetId: '   ' });
  assert.equal(full.activePresetId, 'cosmic-nebula');
});

test('exportInfinityPresetJson & parseAndValidateInfinityImport validate safely and reject unsafe JSON', () => {
  const exported = exportInfinityPresetJson('Lab Test', {
    ...DEFAULT_INFINITY_STATE,
    environment: { ...DEFAULT_ENV_STATE, liquidShape: 'cellular', blobScale: 1.25 },
  });
  const ok = parseAndValidateInfinityImport(exported);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.name, 'Lab Test');
    assert.equal(ok.state.environment.liquidShape, 'cellular');
    assert.equal(ok.state.environment.blobScale, 1.25);
  }

  assert.equal(parseAndValidateInfinityImport('not json').ok, false);
  assert.equal(parseAndValidateInfinityImport('[]').ok, false);
  assert.equal(parseAndValidateInfinityImport('{"__proto__":{"polluted":true},"environment":{}}').ok, false);
  assert.equal(parseAndValidateInfinityImport('{"schema":"bad.v99","environment":{}}').ok, false);
  assert.equal(parseAndValidateInfinityImport('{"foo":"bar"}').ok, false);
  assert.equal(parseAndValidateInfinityImport('x'.repeat(70000)).ok, false);
});

test('buildInfinityCssVariables reflects typography, geometry, workspace width, and reduced motion', () => {
  const custom = {
    ...DEFAULT_INFINITY_STATE,
    interface: {
      ...DEFAULT_UI_STATE,
      buttonGeometry: 'sharp' as const,
      workspaceWidth: 'narrow' as const,
      fontFamily: 'mono' as const,
      fontWeight: 600 as const,
      letterSpacingEm: 0.05,
      reducedMotion: true,
      panelRadius: 24,
    },
  };
  const vars = buildInfinityCssVariables(custom, 'dark');
  assert.equal(vars['--ark-btn-radius'], '4px');
  assert.equal(vars['--ark-workspace-max'], '980px');
  assert.equal(vars['--ark-font-weight'], '600');
  assert.equal(vars['--ark-letter-spacing'], '0.050em');
  assert.equal(vars['--ark-transition-ms'], '0ms');
  assert.equal(vars['--ark-radius'], '24px');
  assert.ok(vars['--ark-font-display'].includes('JetBrains Mono'));
});

test('custom preset CRUD supports save, duplicate, rename, delete, and protects built-ins', () => {
  const saved = createCustomPreset('  Midnight Prism  ', {
    ...DEFAULT_INFINITY_STATE,
    environment: { ...DEFAULT_ENV_STATE, accentColor: '#38bdf8' },
  });
  assert.equal(saved.name, 'Midnight Prism');
  assert.equal(saved.builtIn, false);
  assert.equal(saved.swatchAccent, '#38bdf8');

  const copy = duplicatePreset(BUILT_IN_INFINITY_PRESETS[1]);
  assert.equal(copy.builtIn, false);
  assert.equal(copy.name, 'Holo Prism Copy');
  assert.equal(copy.basePresetId, 'holo-prism');

  let list = [saved, copy];
  list = renameCustomPreset(list, saved.id, 'Renamed Aura');
  assert.equal(list.find((p) => p.id === saved.id)?.name, 'Renamed Aura');

  // Cannot delete a built-in even if passed in array
  const withBuiltIn = [BUILT_IN_INFINITY_PRESETS[0], ...list];
  const afterAttempt = deleteCustomPreset(withBuiltIn, 'cosmic-nebula');
  assert.ok(afterAttempt.some((p) => p.id === 'cosmic-nebula'));

  list = deleteCustomPreset(list, copy.id);
  assert.equal(list.length, 1);
  assert.equal(resolveInfinityPreset(saved.id, list).name, 'Renamed Aura');
  assert.equal(resolveInfinityPreset('missing-id', list).id, 'cosmic-nebula');
});
