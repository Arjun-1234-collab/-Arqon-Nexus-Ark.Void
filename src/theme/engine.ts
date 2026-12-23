import { COLOR_SYSTEMS } from '../data/catalog';
import type { WorkspacePreferences } from '../types/arkvoid';
import {
  getMorphismDefinition,
  sanitizeSecondaryEffect,
  type MorphismDefinition,
} from './morphisms';
import { generateAccentRamp, isValidHexColor, type AccentRamp } from './tokens';

export interface ThemeSnapshot {
  mode: 'dark' | 'light';
  colorSystemId: WorkspacePreferences['colorSystem'];
  morphism: MorphismDefinition;
  secondaryEffect: NonNullable<WorkspacePreferences['secondaryEffect']>;
  environment: NonNullable<WorkspacePreferences['environment']>;
  depthLevel: NonNullable<WorkspacePreferences['depthLevel']>;
  accentRamp: AccentRamp;
  variables: Record<string, string>;
}

export function resolveEffectiveMode(
  prefs: WorkspacePreferences,
  systemPrefersDark: boolean,
): 'dark' | 'light' {
  if (prefs.themeMode === 'dark') return 'dark';
  if (prefs.themeMode === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function createThemeSnapshot(
  prefs: WorkspacePreferences,
  systemPrefersDark: boolean,
): ThemeSnapshot {
  const mode = resolveEffectiveMode(prefs, systemPrefersDark);
  const spec = COLOR_SYSTEMS.find((c) => c.id === prefs.colorSystem) ?? COLOR_SYSTEMS[0];
  const morphism = getMorphismDefinition(prefs.morphism);
  const secondaryEffect = sanitizeSecondaryEffect(prefs.morphism, prefs.secondaryEffect);
  const environment = prefs.environment ?? 'void-monolith';
  const depthLevel = prefs.depthLevel ?? 'spatial';

  const rawAccent =
    prefs.colorSystem === 'custom' && isValidHexColor(prefs.customAccent)
      ? prefs.customAccent.trim()
      : spec.vars.accent;

  const accentRamp = generateAccentRamp(rawAccent, mode);

  const baseAlpha = Math.min(1, Math.max(0.45, prefs.panelTransparency));
  const surfaceAlpha = Math.min(0.98, Math.max(0.38, baseAlpha + morphism.surfaceAlphaBoost));
  const radius = Math.min(26, Math.max(4, Math.round(prefs.cornerRadius)));

  const fontDisplay =
    prefs.typography === 'mono'
      ? "'JetBrains Mono', ui-monospace, monospace"
      : prefs.typography === 'jakarta'
        ? "'Plus Jakarta Sans', system-ui, sans-serif"
        : "'Outfit', system-ui, sans-serif";

  const fontBody =
    prefs.typography === 'mono'
      ? "'JetBrains Mono', ui-monospace, monospace"
      : "'Plus Jakarta Sans', system-ui, sans-serif";

  const useLightBase = mode === 'light';

  const depthShadowScale =
    depthLevel === 'flat' ? 0 : depthLevel === 'balanced' ? 0.65 : 1;

  const variables: Record<string, string> = useLightBase
    ? {
        '--ark-bg': spec.defaultMode === 'light' ? spec.vars.bg : '#f2f4f7',
        '--ark-bg-elevated': spec.defaultMode === 'light' ? spec.vars.bgElevated : '#fafbfc',
        '--ark-surface': `rgba(255, 255, 255, ${Math.max(0.58, surfaceAlpha)})`,
        '--ark-surface-solid': '#ffffff',
        '--ark-surface-hover': 'rgba(241, 245, 249, 0.92)',
        '--ark-border': `rgba(15, 23, 42, ${Math.max(0.05, morphism.borderOpacity * 0.68)})`,
        '--ark-border-strong': 'rgba(15, 23, 42, 0.16)',
        '--ark-border-specular': 'rgba(255, 255, 255, 0.85)',
        '--ark-text': '#090d11',
        '--ark-text-secondary': '#43505c',
        '--ark-text-muted': '#677482',
        '--ark-accent': accentRamp.hex,
        '--ark-accent-hover': accentRamp.hover,
        '--ark-accent-soft': accentRamp.soft,
        '--ark-accent-border': accentRamp.border,
        '--ark-accent-contrast': accentRamp.contrastInk,
        '--ark-ambient-a': accentRamp.ambient,
        '--ark-ambient-b': morphism.usesAmbientGradient
          ? 'rgba(56, 189, 248, 0.10)'
          : 'rgba(15, 23, 42, 0.04)',
        '--ark-shadow':
          depthShadowScale === 0
            ? 'none'
            : `0 ${Math.round(24 * depthShadowScale)}px ${Math.round(56 * depthShadowScale)}px -${Math.round(26 * depthShadowScale)}px rgba(15, 23, 42, ${(0.18 * depthShadowScale).toFixed(2)})`,
        '--ark-shadow-float':
          depthShadowScale === 0
            ? 'none'
            : `0 ${Math.round(36 * depthShadowScale)}px ${Math.round(78 * depthShadowScale)}px -${Math.round(32 * depthShadowScale)}px rgba(15, 23, 42, ${(0.24 * depthShadowScale).toFixed(2)})`,
      }
    : {
        '--ark-bg': spec.defaultMode === 'dark' ? spec.vars.bg : '#060708',
        '--ark-bg-elevated': spec.defaultMode === 'dark' ? spec.vars.bgElevated : '#0c0e11',
        '--ark-surface':
          spec.defaultMode === 'dark'
            ? `rgba(${spec.vars.surfaceRgb}, ${surfaceAlpha})`
            : `rgba(14, 17, 21, ${surfaceAlpha})`,
        '--ark-surface-solid': spec.defaultMode === 'dark' ? spec.vars.surfaceSolid : '#101317',
        '--ark-surface-hover': spec.defaultMode === 'dark' ? spec.vars.surfaceHover : '#181c22',
        '--ark-border':
          spec.defaultMode === 'dark'
            ? spec.vars.border
            : `rgba(255,255,255,${morphism.borderOpacity})`,
        '--ark-border-strong':
          spec.defaultMode === 'dark' ? spec.vars.borderStrong : 'rgba(255,255,255,0.18)',
        '--ark-border-specular': 'rgba(255, 255, 255, 0.16)',
        '--ark-text': spec.defaultMode === 'dark' ? spec.vars.text : '#f1f4f6',
        '--ark-text-secondary':
          spec.defaultMode === 'dark' ? spec.vars.textSecondary : '#9eaab4',
        '--ark-text-muted': spec.defaultMode === 'dark' ? spec.vars.textMuted : '#6d7985',
        '--ark-accent': accentRamp.hex,
        '--ark-accent-hover': accentRamp.hover,
        '--ark-accent-soft': accentRamp.soft,
        '--ark-accent-border': accentRamp.border,
        '--ark-accent-contrast': accentRamp.contrastInk,
        '--ark-ambient-a': accentRamp.ambient,
        '--ark-ambient-b': morphism.usesAmbientGradient
          ? 'rgba(56, 189, 248, 0.14)'
          : spec.defaultMode === 'dark'
            ? spec.vars.ambientB
            : 'rgba(15,118,110,0.08)',
        '--ark-shadow':
          depthShadowScale === 0
            ? 'none'
            : `0 ${Math.round(28 * depthShadowScale)}px ${Math.round(64 * depthShadowScale)}px -${Math.round(28 * depthShadowScale)}px rgba(0, 0, 0, ${(0.76 * depthShadowScale).toFixed(2)})`,
        '--ark-shadow-float':
          depthShadowScale === 0
            ? 'none'
            : `0 ${Math.round(44 * depthShadowScale)}px ${Math.round(92 * depthShadowScale)}px -${Math.round(34 * depthShadowScale)}px rgba(0, 0, 0, ${(0.88 * depthShadowScale).toFixed(2)})`,
      };

  variables['--ark-radius'] = `${radius}px`;
  variables['--ark-radius-sm'] = `${Math.max(4, radius - 4)}px`;
  variables['--ark-radius-lg'] = `${Math.min(32, radius + 6)}px`;
  variables['--ark-font-display'] = fontDisplay;
  variables['--ark-font-body'] = fontBody;
  variables['--ark-panel-opacity'] = String(surfaceAlpha);
  variables['--ark-panel-blur'] = `${morphism.defaultBlurPx}px`;

  return {
    mode,
    colorSystemId: prefs.colorSystem,
    morphism,
    secondaryEffect,
    environment,
    depthLevel,
    accentRamp,
    variables,
  };
}

export function buildThemeVariables(
  prefs: WorkspacePreferences,
  systemPrefersDark: boolean,
): { mode: 'dark' | 'light'; variables: Record<string, string> } {
  const snapshot = createThemeSnapshot(prefs, systemPrefersDark);
  return { mode: snapshot.mode, variables: snapshot.variables };
}

export function applyThemeToDocument(prefs: WorkspacePreferences): ThemeSnapshot {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const snapshot = createThemeSnapshot(prefs, prefersDark);
  const root = document.documentElement;
  root.classList.toggle('dark', snapshot.mode === 'dark');
  root.setAttribute('data-theme', snapshot.mode);
  root.setAttribute('data-morphism', prefs.morphism);
  root.setAttribute('data-effect', snapshot.secondaryEffect);
  root.setAttribute('data-environment', snapshot.environment);
  root.setAttribute('data-depth', snapshot.depthLevel);
  root.setAttribute('data-motion', prefs.animationIntensity);
  root.setAttribute('data-density', prefs.density);
  for (const [key, val] of Object.entries(snapshot.variables)) {
    root.style.setProperty(key, val);
  }
  return snapshot;
}

export function subscribeSystemTheme(onChange: (prefersDark: boolean) => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = (event: MediaQueryListEvent) => onChange(event.matches);
  mq.addEventListener('change', listener);
  return () => mq.removeEventListener('change', listener);
}
