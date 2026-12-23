import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  BUILT_IN_INFINITY_PRESETS,
  DEFAULT_ENV_STATE,
  DEFAULT_UI_STATE,
  INFINITY_SYSTEMS,
  exportInfinityPresetJson,
  parseAndValidateInfinityImport,
  type EnvMaterialId,
  type EnvironmentEngineState,
  type InfinityEngineState,
  type InfinityPreset,
  type InterfaceEngineState,
  type SphereId,
} from '../theme/infinityEngine';
import { playUiSound } from '../utils/soundEngine';
import { SphereEngine3D } from './SphereEngine3D';
import type { ThemeMode, WorkspacePreferences } from '../types/arkvoid';

interface PersonalisationScreenProps {
  prefs: WorkspacePreferences;
  onChange: (next: WorkspacePreferences) => void;
  infinityState: InfinityEngineState;
  onInfinityChange: (next: InfinityEngineState) => void;
  customPresets: InfinityPreset[];
  onSaveCustomPreset: (name: string) => void;
  onDuplicatePreset: (preset: InfinityPreset) => void;
  onRenamePreset: (presetId: string, name: string) => void;
  onDeletePreset: (presetId: string) => void;
  onResetInfinity: () => void;
  isLightTheme: boolean;
}

function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="text-[var(--ark-text-secondary)]">
          {label}
        </label>
        <span className="font-mono-data text-[11px] text-[var(--ark-text)]">
          {format ? format(value) : value.toFixed(2)}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="ark-range w-full cursor-pointer accent-[var(--ark-accent)]"
      />
    </div>
  );
}

function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="text-xs text-[var(--ark-text-secondary)]">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={String(opt.id)}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`ark-btn px-3 py-1.5 text-xs transition-all ${
                active
                  ? 'border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)]'
                  : 'border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_45%,transparent)] text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ToggleControl({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_38%,transparent)] px-3.5 py-2.5" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-xs font-medium text-[var(--ark-text)]">
          {label}
        </label>
        {description && (
          <p className="mt-0.5 text-[11px] text-[var(--ark-text-muted)]">{description}</p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${
          checked
            ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent)]'
            : 'border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-text)_10%,transparent)]'
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
            checked ? 'left-[18px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}

function ColorSwatchInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_42%,transparent)] px-3 py-2" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
      <label htmlFor={id} className="text-xs text-[var(--ark-text-secondary)]">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <span className="font-mono-data text-[11px] uppercase text-[var(--ark-text)]">{value}</span>
        <input
          id={id}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-6 w-8 cursor-pointer rounded border border-[var(--ark-border-strong)] bg-transparent p-0"
        />
      </div>
    </div>
  );
}

export function PersonalisationScreen({
  prefs,
  onChange,
  infinityState,
  onInfinityChange,
  customPresets,
  onSaveCustomPreset,
  onDuplicatePreset,
  onRenamePreset,
  onDeletePreset,
  onResetInfinity,
  isLightTheme,
}: PersonalisationScreenProps) {
  const [activeSphere, setActiveSphere] = useState<SphereId>('environment');
  const [activeSystemId, setActiveSystemId] = useState<string>('liquid-geometry');
  const [previewOnly, setPreviewOnly] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [pastStack, setPastStack] = useState<InfinityEngineState[]>([]);
  const [futureStack, setFutureStack] = useState<InfinityEngineState[]>([]);
  const [previewOrigin, setPreviewOrigin] = useState<{ state: InfinityEngineState; presetName: string } | null>(null);
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allPresets = useMemo(
    () => [...BUILT_IN_INFINITY_PRESETS, ...customPresets],
    [customPresets],
  );

  const envSystems = useMemo(
    () => INFINITY_SYSTEMS.filter((s) => s.sphere === 'environment'),
    [],
  );
  const uiSystems = useMemo(
    () => INFINITY_SYSTEMS.filter((s) => s.sphere === 'interface'),
    [],
  );

  const activeSystem =
    INFINITY_SYSTEMS.find((s) => s.id === activeSystemId) ?? INFINITY_SYSTEMS[0];

  const env = infinityState.environment;
  const ui = infinityState.interface;

  const commitInfinity = (next: InfinityEngineState) => {
    setPastStack((prev) => [...prev.slice(-29), infinityState]);
    setFutureStack([]);
    setPreviewOrigin(null);
    onInfinityChange(next);
  };

  const handleUndo = () => {
    if (pastStack.length === 0) return;
    const previous = pastStack[pastStack.length - 1];
    setPastStack((prev) => prev.slice(0, -1));
    setFutureStack((prev) => [infinityState, ...prev.slice(0, 29)]);
    setPreviewOrigin(null);
    onInfinityChange(previous);
    playUiSound('click', ui);
  };

  const handleRedo = () => {
    if (futureStack.length === 0) return;
    const next = futureStack[0];
    setFutureStack((prev) => prev.slice(1));
    setPastStack((prev) => [...prev.slice(-29), infinityState]);
    setPreviewOrigin(null);
    onInfinityChange(next);
    playUiSound('click', ui);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          if (futureStack.length > 0) {
            e.preventDefault();
            handleRedo();
          }
        } else if (pastStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const updateEnv = (patch: Partial<EnvironmentEngineState>) => {
    commitInfinity({
      ...infinityState,
      activePresetId: 'custom-unsaved',
      environment: { ...env, ...patch },
    });
  };

  const updateUi = (patch: Partial<InterfaceEngineState>) => {
    commitInfinity({
      ...infinityState,
      activePresetId: 'custom-unsaved',
      interface: { ...ui, ...patch },
    });
  };

  const resetEnvironmentOnly = () => {
    commitInfinity({
      ...infinityState,
      activePresetId: 'custom-unsaved',
      environment: { ...DEFAULT_ENV_STATE },
    });
    playUiSound('reset', ui);
  };

  const resetInterfaceOnly = () => {
    commitInfinity({
      ...infinityState,
      activePresetId: 'custom-unsaved',
      interface: { ...DEFAULT_UI_STATE },
    });
    playUiSound('reset', ui);
  };

  const selectPreset = (preset: InfinityPreset) => {
    commitInfinity({
      activePresetId: preset.id,
      environment: { ...preset.environment },
      interface: { ...preset.interface },
    });
    playUiSound('switch', ui);
  };

  const previewPreset = (preset: InfinityPreset) => {
    if (!previewOrigin) {
      setPreviewOrigin({ state: infinityState, presetName: preset.name });
    } else {
      setPreviewOrigin({ state: previewOrigin.state, presetName: preset.name });
    }
    onInfinityChange({
      activePresetId: preset.id,
      environment: { ...preset.environment },
      interface: { ...preset.interface },
    });
    playUiSound('click', ui);
  };

  const applyPreview = () => {
    if (!previewOrigin) return;
    setPastStack((prev) => [...prev.slice(-29), previewOrigin.state]);
    setFutureStack([]);
    setPreviewOrigin(null);
    playUiSound('save', ui);
  };

  const revertPreview = () => {
    if (!previewOrigin) return;
    onInfinityChange(previewOrigin.state);
    setPreviewOrigin(null);
    playUiSound('reset', ui);
  };

  const handleExportJson = () => {
    const label = activePresetMeta?.name ?? 'ARK.VOID Custom';
    const json = exportInfinityPresetJson(label, infinityState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ark-void-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setImportFeedback({ kind: 'ok', message: 'Exported current configuration as JSON.' });
    playUiSound('save', ui);
  };

  const applyImportedJson = (rawText: string) => {
    const result = parseAndValidateInfinityImport(rawText);
    if (!result.ok) {
      setImportFeedback({ kind: 'error', message: result.error });
      return;
    }
    commitInfinity(result.state);
    setImportText('');
    setImportFeedback({ kind: 'ok', message: `Applied validated settings from "${result.name}".` });
    playUiSound('save', ui);
  };

  const selectSphere = (sphere: SphereId) => {
    setActiveSphere(sphere);
    const current = INFINITY_SYSTEMS.find((s) => s.id === activeSystemId);
    if (!current || current.sphere !== sphere) {
      setActiveSystemId(sphere === 'environment' ? 'liquid-geometry' : 'panel-studio');
    }
    playUiSound('click', ui);
  };

  const selectSystem = (sphere: SphereId, id: string) => {
    setActiveSphere(sphere);
    setActiveSystemId(id);
    playUiSound('click', ui);
    window.requestAnimationFrame(() => {
      inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleSaveNewPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newPresetName.trim();
    if (!label) return;
    onSaveCustomPreset(label);
    setNewPresetName('');
    playUiSound('save', ui);
  };

  const setThemeMode = (mode: ThemeMode) => {
    onChange({ ...prefs, themeMode: mode });
    playUiSound('click', ui);
  };

  const activePresetMeta = allPresets.find((p) => p.id === infinityState.activePresetId);

  return (
    <div className="mx-auto w-full max-w-[var(--ark-workspace-max)] pb-16">
      {/* Minimal top header & actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--ark-border)] pb-5">
        <div>
          <p className="ark-eyebrow">Infinity Visual Engine</p>
          <h1 className="mt-1 font-display text-2xl font-medium tracking-tight text-[var(--ark-text)] sm:text-3xl">
            Dual-Sphere Customisation
          </h1>
          <p className="mt-1 text-xs text-[var(--ark-text-secondary)]">
            {activePresetMeta ? `Active preset: ${activePresetMeta.name}` : 'Custom live tuning'} · Changes apply instantly across ARK.VOID.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)] p-0.5" style={{ borderRadius: 'var(--ark-btn-radius)' }}>
            {([
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'auto', label: 'Auto', icon: Monitor },
            ] as const).map((m) => {
              const Icon = m.icon;
              const active = prefs.themeMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setThemeMode(m.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] transition-colors ${
                    active
                      ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)]'
                      : 'text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]'
                  }`}
                  style={{ borderRadius: 'var(--ark-btn-radius)' }}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={pastStack.length === 0}
            aria-label="Undo last customisation change"
            title="Undo (Ctrl/Cmd+Z)"
            className="ark-btn flex items-center gap-1 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)] px-2.5 py-1.5 text-xs text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={futureStack.length === 0}
            aria-label="Redo customisation change"
            title="Redo (Ctrl/Cmd+Shift+Z)"
            className="ark-btn flex items-center gap-1 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)] px-2.5 py-1.5 text-xs text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Redo</span>
          </button>

          <button
            type="button"
            onClick={() => setPreviewOnly((v) => !v)}
            className={`ark-btn flex items-center gap-1.5 border px-3 py-1.5 text-xs transition-colors ${
              previewOnly
                ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)] text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{previewOnly ? 'Show Controls' : 'Preview'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPastStack((prev) => [...prev.slice(-29), infinityState]);
              setFutureStack([]);
              setPreviewOrigin(null);
              onResetInfinity();
              playUiSound('reset', ui);
            }}
            className="ark-btn flex items-center gap-1.5 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)] px-3 py-1.5 text-xs text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset All</span>
          </button>
        </div>
      </div>

      {/* Live Preset Preview Banner */}
      {previewOrigin && (
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] px-4 py-2.5 text-xs text-[var(--ark-text)]"
          style={{ borderRadius: 'var(--ark-radius-sm)' }}
        >
          <span>
            Previewing <strong>{previewOrigin.presetName}</strong> — changes are live until you apply or revert.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={applyPreview}
              className="ark-btn inline-flex items-center gap-1 bg-[var(--ark-accent)] px-3 py-1 text-[11px] font-semibold text-[var(--ark-accent-contrast)]"
            >
              <Check className="h-3 w-3" />
              <span>Apply</span>
            </button>
            <button
              type="button"
              onClick={revertPreview}
              className="ark-btn inline-flex items-center gap-1 border border-[var(--ark-border-strong)] px-3 py-1 text-[11px] text-[var(--ark-text)]"
            >
              <X className="h-3 w-3" />
              <span>Revert</span>
            </button>
          </div>
        </div>
      )}

      {/* Preset strip: 14 built-in presets + personal presets */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-2" role="region" aria-label="Theme presets">
        {allPresets.map((preset) => {
          const active = infinityState.activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => selectPreset(preset)}
              className={`ark-btn flex shrink-0 items-center gap-2.5 border px-3 py-2 text-left transition-all ${
                active
                  ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                  : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_48%,transparent)] text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                style={{
                  background: `radial-gradient(circle at 30% 30%, ${preset.swatchAccent}, ${preset.swatchB} 60%, ${preset.swatchA} 100%)`,
                }}
              />
              <span className="whitespace-nowrap text-xs font-medium">{preset.name}</span>
              {active && <Check className="h-3 w-3 text-[var(--ark-accent)]" />}
            </button>
          );
        })}
      </div>

      {/* HERO DUAL 3D SPHERE STAGE */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* SPHERE 01 — ENVIRONMENT ENGINE */}
        <section
          aria-label="Sphere 01 Environment Engine"
          className={`ark-surface relative flex flex-col items-center p-5 transition-all sm:p-6 ${
            activeSphere === 'environment'
              ? 'border-[var(--ark-accent-border)]'
              : 'opacity-92 hover:opacity-100'
          }`}
        >
          <div className="flex w-full items-start justify-between gap-3">
            <div>
              <span className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
                Sphere 01
              </span>
              <h2 className="font-display text-lg font-medium text-[var(--ark-text)]">
                Environment Engine
              </h2>
              <p className="text-[11px] text-[var(--ark-text-muted)]">
                Drag to orbit · Cosmic backdrop, liquid geometry, optics & camera
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={resetEnvironmentOnly}
                title="Reset Environment Sphere only"
                aria-label="Reset Environment"
                className="ark-btn border border-[var(--ark-border)] px-2 py-1 text-[10px] text-[var(--ark-text-muted)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => selectSphere('environment')}
                className={`ark-btn border px-2.5 py-1 text-[10px] tracking-[0.12em] uppercase ${
                  activeSphere === 'environment'
                    ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                    : 'border-[var(--ark-border)] text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]'
                }`}
              >
                {activeSphere === 'environment' ? 'Active' : 'Inspect'}
              </button>
            </div>
          </div>

          <div className="relative my-2 h-[220px] w-full max-w-[320px] sm:h-[250px]">
            <SphereEngine3D
              kind="environment"
              envConfig={env}
              uiConfig={ui}
              active={activeSphere === 'environment'}
              reducedMotion={ui.reducedMotion || prefs.animationIntensity === 'reduced'}
              isLightTheme={isLightTheme}
              onSelect={() => selectSphere('environment')}
            />
          </div>

          {!previewOnly && (
            <div className="mt-1 flex w-full flex-wrap justify-center gap-1.5">
              {envSystems.map((sys) => {
                const selected = activeSystemId === sys.id && activeSphere === 'environment';
                return (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => selectSystem('environment', sys.id)}
                    className={`ark-btn flex items-center gap-1.5 border px-2.5 py-1 text-[11px] transition-colors ${
                      selected
                        ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)]'
                        : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_35%,transparent)] text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]'
                    }`}
                  >
                    <span className="font-mono-data text-[9px] text-[var(--ark-accent)] opacity-85">
                      {sys.number}
                    </span>
                    <span>{sys.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* SPHERE 02 — INTERFACE ENGINE */}
        <section
          aria-label="Sphere 02 Interface Engine"
          className={`ark-surface relative flex flex-col items-center p-5 transition-all sm:p-6 ${
            activeSphere === 'interface'
              ? 'border-[var(--ark-accent-border)]'
              : 'opacity-92 hover:opacity-100'
          }`}
        >
          <div className="flex w-full items-start justify-between gap-3">
            <div>
              <span className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
                Sphere 02
              </span>
              <h2 className="font-display text-lg font-medium text-[var(--ark-text)]">
                Interface Engine
              </h2>
              <p className="text-[11px] text-[var(--ark-text-muted)]">
                Drag to orbit · Glass panels, controls, motion, audio & presets
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={resetInterfaceOnly}
                title="Reset Interface Sphere only"
                aria-label="Reset Interface"
                className="ark-btn border border-[var(--ark-border)] px-2 py-1 text-[10px] text-[var(--ark-text-muted)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => selectSphere('interface')}
                className={`ark-btn border px-2.5 py-1 text-[10px] tracking-[0.12em] uppercase ${
                  activeSphere === 'interface'
                    ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                    : 'border-[var(--ark-border)] text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]'
                }`}
              >
                {activeSphere === 'interface' ? 'Active' : 'Inspect'}
              </button>
            </div>
          </div>

          <div className="relative my-2 h-[220px] w-full max-w-[320px] sm:h-[250px]">
            <SphereEngine3D
              kind="interface"
              envConfig={env}
              uiConfig={ui}
              active={activeSphere === 'interface'}
              reducedMotion={ui.reducedMotion || prefs.animationIntensity === 'reduced'}
              isLightTheme={isLightTheme}
              onSelect={() => selectSphere('interface')}
            />
          </div>

          {!previewOnly && (
            <div className="mt-1 flex w-full flex-wrap justify-center gap-1.5">
              {uiSystems.map((sys) => {
                const selected = activeSystemId === sys.id && activeSphere === 'interface';
                return (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => selectSystem('interface', sys.id)}
                    className={`ark-btn flex items-center gap-1.5 border px-2.5 py-1 text-[11px] transition-colors ${
                      selected
                        ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)]'
                        : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_35%,transparent)] text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]'
                    }`}
                  >
                    <span className="font-mono-data text-[9px] text-[var(--ark-accent)] opacity-85">
                      {sys.number}
                    </span>
                    <span>{sys.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* SPATIAL INSPECTOR PANEL FOR THE SELECTED SYSTEM (ALL 24 SYSTEMS) */}
      {!previewOnly && (
        <section
          ref={inspectorRef}
          aria-label={`${activeSystem.label} controls`}
          className="ark-float mt-6 p-5 sm:p-7"
        >
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-[var(--ark-border)] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono-data text-[10px] tracking-[0.2em] text-[var(--ark-accent)] uppercase">
                  System {activeSystem.number}
                </span>
                <span className="text-[10px] tracking-[0.16em] text-[var(--ark-text-muted)] uppercase">
                  {activeSystem.sphere === 'environment' ? 'Environment Engine' : 'Interface Engine'}
                </span>
              </div>
              <h3 className="mt-1 font-display text-xl font-medium text-[var(--ark-text)]">
                {activeSystem.label}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ark-text-secondary)]">
                {activeSystem.summary}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {/* 01 Shape Laboratory (10 real 3D shape families) */}
            {activeSystem.id === 'liquid-geometry' && (
              <>
                <div className="md:col-span-2 lg:col-span-3">
                  <SegmentedControl
                    label="3D Shape Family"
                    value={env.liquidShape}
                    options={[
                      { id: 'blob', label: 'Organic Liquid' },
                      { id: 'sphere', label: 'Smooth Spherical' },
                      { id: 'multi-lobed', label: 'Multi-Lobed' },
                      { id: 'sculptural', label: 'Sculptural' },
                      { id: 'facet', label: 'Crystal Facet' },
                      { id: 'cellular', label: 'Soft Cellular' },
                      { id: 'nebula', label: 'Nebula Plume' },
                      { id: 'toroid', label: 'Fluid Toroidal' },
                      { id: 'asymmetric', label: 'Asymmetric Flow' },
                      { id: 'procedural', label: 'Procedural' },
                    ]}
                    onChange={(v) => updateEnv({ liquidShape: v })}
                  />
                </div>
                <SliderControl id="env-deform" label="Deformation Strength" min={0} max={2} step={0.05} value={env.liquidDeformation} onChange={(v) => updateEnv({ liquidDeformation: v })} />
                <SliderControl id="env-morph-int" label="Morphing Intensity" min={0} max={2} step={0.05} value={env.morphIntensity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ morphIntensity: v })} />
                <SliderControl id="env-fluid-speed" label="Fluid Speed" min={0.2} max={2.5} step={0.05} value={env.fluidSpeed} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ fluidSpeed: v })} />
                <SliderControl id="env-smooth" label="Surface Smoothness" min={0.2} max={1} step={0.02} value={env.liquidSmoothness} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ liquidSmoothness: v })} />
                <SliderControl id="env-lobe-count" label="Lobe Count" min={2} max={8} step={1} value={env.lobeCount} format={(v) => `${Math.round(v)} lobes`} onChange={(v) => updateEnv({ lobeCount: Math.round(v) })} />
                <SliderControl id="env-lobe-int" label="Lobe Intensity" min={0} max={1.5} step={0.05} value={env.lobeIntensity} format={(v) => `${Math.round((v / 1.5) * 100)}%`} onChange={(v) => updateEnv({ lobeIntensity: v })} />
                <SliderControl id="env-irreg" label="Surface Irregularity" min={0} max={1} step={0.02} value={env.surfaceIrregularity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ surfaceIrregularity: v })} />
                <SliderControl id="env-sym" label="Symmetry" min={0} max={1} step={0.02} value={env.symmetry} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ symmetry: v })} />
              </>
            )}

            {/* 25 Size & Position Lab */}
            {activeSystem.id === 'size-position' && (
              <>
                <SliderControl id="env-blob-scale" label="Overall Scale" min={0.4} max={1.8} step={0.02} value={env.blobScale} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ blobScale: v })} />
                <SliderControl id="env-blob-w" label="Width Ratio" min={0.6} max={1.6} step={0.02} value={env.blobWidth} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ blobWidth: v })} />
                <SliderControl id="env-blob-h" label="Height Ratio" min={0.6} max={1.6} step={0.02} value={env.blobHeight} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ blobHeight: v })} />
                <SliderControl id="env-blob-d" label="Depth Ratio" min={0.6} max={1.6} step={0.02} value={env.blobDepth} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ blobDepth: v })} />
                <SliderControl id="env-blob-ox" label="Horizontal Offset (X)" min={-2.5} max={2.5} step={0.05} value={env.blobOffsetX} format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`} onChange={(v) => updateEnv({ blobOffsetX: v })} />
                <SliderControl id="env-blob-oy" label="Vertical Offset (Y)" min={-1.8} max={1.8} step={0.05} value={env.blobOffsetY} format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`} onChange={(v) => updateEnv({ blobOffsetY: v })} />
                <SliderControl id="env-blob-rot" label="Rotation Speed" min={0} max={2.2} step={0.05} value={env.blobRotationSpeed} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ blobRotationSpeed: v })} />
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() =>
                      updateEnv({
                        blobScale: 1,
                        blobWidth: 1,
                        blobHeight: 1,
                        blobDepth: 1,
                        blobOffsetX: 0,
                        blobOffsetY: 0,
                        blobRotationSpeed: 1,
                      })
                    }
                    className="ark-btn inline-flex items-center gap-1.5 border border-[var(--ark-border-strong)] px-3 py-2 text-xs text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
                    <span>Reset Size & Position</span>
                  </button>
                </div>
              </>
            )}

            {/* 26 Interaction Lab */}
            {activeSystem.id === 'interaction-lab' && (
              <>
                <div className="md:col-span-2 lg:col-span-3">
                  <SegmentedControl
                    label="Pointer Response Mode"
                    value={env.interactionMode}
                    options={[
                      { id: 'attract', label: 'Attract' },
                      { id: 'repel', label: 'Repel' },
                      { id: 'ripple', label: 'Surface Ripple' },
                      { id: 'elastic', label: 'Elastic Breathing' },
                      { id: 'off', label: 'Disabled' },
                    ]}
                    onChange={(v) => updateEnv({ interactionMode: v })}
                  />
                </div>
                <SliderControl id="env-int-str" label="Interaction Intensity" min={0} max={1.5} step={0.05} value={env.interactionIntensity} format={(v) => `${Math.round((v / 1.5) * 100)}%`} onChange={(v) => updateEnv({ interactionIntensity: v })} />
                <ToggleControl
                  id="env-drag-orbit"
                  label="Drag-to-Orbit"
                  description="Rotate the living 3D core freely by dragging empty space."
                  checked={env.dragOrbitEnabled}
                  onChange={(v) => updateEnv({ dragOrbitEnabled: v })}
                />
                <ToggleControl
                  id="env-scroll-react"
                  label="Scroll Reactivity"
                  description="Gently shifts camera depth and swirl momentum on wheel scroll."
                  checked={env.scrollReactive}
                  onChange={(v) => updateEnv({ scrollReactive: v })}
                />
              </>
            )}

            {/* 02 Cosmic Atmosphere */}
            {activeSystem.id === 'cosmic-atmosphere' && (
              <>
                <SegmentedControl
                  label="Cosmic Theme"
                  value={env.cosmicTheme}
                  options={[
                    { id: 'cosmic-nebula', label: 'Cosmic Nebula' },
                    { id: 'holo-prism', label: 'Holo Prism' },
                    { id: 'aurora-field', label: 'Aurora Field' },
                    { id: 'deep-void', label: 'Deep Void' },
                  ]}
                  onChange={(v) => updateEnv({ cosmicTheme: v })}
                />
                <SliderControl id="env-nebula" label="Nebula Density" min={0} max={1} step={0.02} value={env.nebulaDensity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ nebulaDensity: v })} />
                <SliderControl id="env-stars" label="Star Distribution" min={0} max={1} step={0.02} value={env.starDistribution} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ starDistribution: v })} />
                <SliderControl id="env-cosmic-depth" label="Cosmic Depth" min={0.3} max={1.5} step={0.05} value={env.cosmicDepth} onChange={(v) => updateEnv({ cosmicDepth: v })} />
              </>
            )}

            {/* 03 Holographic Prism */}
            {activeSystem.id === 'holographic-prism' && (
              <>
                <SliderControl id="env-spectrum" label="Spectral Dispersion" min={0} max={1} step={0.02} value={env.spectrumIntensity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ spectrumIntensity: v })} />
                <SliderControl id="env-refraction" label="Refraction Intensity" min={0} max={1} step={0.02} value={env.refractionIntensity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ refractionIntensity: v })} />
                <SliderControl id="env-irid" label="Iridescent Thin-Film" min={0} max={1} step={0.02} value={env.iridescence} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ iridescence: v })} />
              </>
            )}

            {/* 04 Glass Laboratory */}
            {activeSystem.id === 'glass-lab' && (
              <>
                <SliderControl id="env-glass-trans" label="Optical Transparency" min={0} max={1} step={0.02} value={env.glassTransparency} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ glassTransparency: v })} />
                <SliderControl id="env-frosted" label="Frosted Diffusion" min={0} max={1} step={0.02} value={env.frostedIntensity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ frostedIntensity: v })} />
                <SliderControl id="env-refl-str" label="Specular Reflection" min={0} max={1.5} step={0.05} value={env.reflectionStrength} onChange={(v) => updateEnv({ reflectionStrength: v })} />
              </>
            )}

            {/* 05 Material Studio (11 PBR Materials) */}
            {activeSystem.id === 'material-studio' && (
              <>
                <div className="md:col-span-2 lg:col-span-3">
                  <SegmentedControl
                    label="Core Physical Material"
                    value={env.materialPreset}
                    options={[
                      { id: 'smoked-glass', label: 'Smoked Crystal' },
                      { id: 'liquid-glass', label: 'Liquid Glass' },
                      { id: 'frosted-glass', label: 'Frosted Glass' },
                      { id: 'crystal', label: 'Crystal' },
                      { id: 'acrylic', label: 'Acrylic' },
                      { id: 'titanium', label: 'Titanium' },
                      { id: 'chrome', label: 'Chrome' },
                      { id: 'ceramic', label: 'Ceramic' },
                      { id: 'holographic', label: 'Holographic' },
                      { id: 'iridescent', label: 'Iridescent' },
                      { id: 'organic', label: 'Organic' },
                    ]}
                    onChange={(v) => {
                      const presets: Record<EnvMaterialId, Partial<EnvironmentEngineState>> = {
                        'smoked-glass': { roughness: 0.12, metalness: 0.36, glassTransparency: 0.68, iridescence: 0.15 },
                        'liquid-glass': { roughness: 0.05, metalness: 0.18, glassTransparency: 0.86, iridescence: 0.42 },
                        'frosted-glass': { roughness: 0.46, metalness: 0.05, glassTransparency: 0.56, frostedIntensity: 0.68 },
                        crystal: { roughness: 0.04, metalness: 0.22, glassTransparency: 0.9, iridescence: 0.78 },
                        acrylic: { roughness: 0.24, metalness: 0.04, glassTransparency: 0.72, frostedIntensity: 0.22 },
                        titanium: { roughness: 0.28, metalness: 0.95, glassTransparency: 0.14, iridescence: 0.05 },
                        chrome: { roughness: 0.04, metalness: 1.0, glassTransparency: 0.1, iridescence: 0.1 },
                        ceramic: { roughness: 0.58, metalness: 0.02, glassTransparency: 0.06, frostedIntensity: 0.15 },
                        holographic: { roughness: 0.1, metalness: 0.62, glassTransparency: 0.48, iridescence: 1.0, spectrumIntensity: 0.95 },
                        iridescent: { roughness: 0.14, metalness: 0.86, glassTransparency: 0.18, iridescence: 1.0 },
                        organic: { roughness: 0.68, metalness: 0.12, glassTransparency: 0.16, frostedIntensity: 0.25 },
                      };
                      updateEnv({ materialPreset: v, ...presets[v] });
                    }}
                  />
                </div>
                <SliderControl id="env-rough" label="Surface Roughness" min={0} max={1} step={0.02} value={env.roughness} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ roughness: v })} />
                <SliderControl id="env-metal" label="Metalness" min={0} max={1} step={0.02} value={env.metalness} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ metalness: v })} />
                <SliderControl id="env-emission" label="Internal Emission" min={0} max={2} step={0.05} value={env.emissionStrength} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ emissionStrength: v })} />
              </>
            )}

            {/* 06 Lighting Studio */}
            {activeSystem.id === 'lighting-studio' && (
              <>
                <SliderControl id="env-azimuth" label="Key Light Angle" min={-180} max={180} step={2} value={env.lightAzimuth} format={(v) => `${Math.round(v)}°`} onChange={(v) => updateEnv({ lightAzimuth: v })} />
                <SliderControl id="env-light-int" label="Key Light Intensity" min={0.3} max={2} step={0.05} value={env.lightIntensity} onChange={(v) => updateEnv({ lightIntensity: v })} />
                <SliderControl id="env-ambient" label="Ambient Illumination" min={0.2} max={1.8} step={0.05} value={env.ambientIllumination} onChange={(v) => updateEnv({ ambientIllumination: v })} />
              </>
            )}

            {/* 07 Particle Universe */}
            {activeSystem.id === 'particle-universe' && (
              <>
                <SliderControl id="env-pt-qty" label="Particle Density" min={0} max={1} step={0.02} value={env.particleQuantity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ particleQuantity: v })} />
                <SliderControl id="env-pt-speed" label="Drift Speed" min={0} max={2} step={0.05} value={env.particleSpeed} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ particleSpeed: v })} />
                <SliderControl id="env-pt-size" label="Particle Scale" min={0.4} max={2.2} step={0.05} value={env.particleSize} onChange={(v) => updateEnv({ particleSize: v })} />
                <ToggleControl
                  id="env-pt-links"
                  label="Spatial Particle Connections"
                  description="Weaves delicate constellation filaments between nearby floating nodes."
                  checked={env.particleLinks}
                  onChange={(v) => updateEnv({ particleLinks: v })}
                />
              </>
            )}

            {/* 08 Orbital Designer */}
            {activeSystem.id === 'orbital-designer' && (
              <>
                <SliderControl id="env-ring-count" label="Orbital Ring Count" min={1} max={6} step={1} value={env.ringCount} format={(v) => `${Math.round(v)} rings`} onChange={(v) => updateEnv({ ringCount: Math.round(v) })} />
                <SliderControl id="env-orb-speed" label="Orbital Velocity" min={0} max={2.5} step={0.05} value={env.orbitalSpeed} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ orbitalSpeed: v })} />
                <SegmentedControl
                  label="Orbital Geometry"
                  value={env.orbitalGeometry}
                  options={[
                    { id: 'classic', label: 'Classic' },
                    { id: 'hyperbolic', label: 'Hyperbolic' },
                    { id: 'crystalline', label: 'Crystalline' },
                    { id: 'minimal', label: 'Minimal' },
                  ]}
                  onChange={(v) => updateEnv({ orbitalGeometry: v })}
                />
              </>
            )}

            {/* 09 Spatial Depth & Perspective Grid */}
            {activeSystem.id === 'spatial-depth' && (
              <>
                <SliderControl id="env-bg-depth" label="Background Depth" min={0.3} max={1.8} step={0.05} value={env.backgroundDepth} onChange={(v) => updateEnv({ backgroundDepth: v })} />
                <SliderControl id="env-perspective" label="Perspective Intensity" min={0.5} max={1.6} step={0.05} value={env.perspectiveIntensity} onChange={(v) => updateEnv({ perspectiveIntensity: v })} />
                <SliderControl id="env-parallax" label="Parallax Strength" min={0} max={1.5} step={0.05} value={env.parallaxStrength} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ parallaxStrength: v })} />
                <ToggleControl
                  id="env-grid-visible"
                  label="Perspective Grid Universe"
                  description="Shows drifting architectural coordinate planes across the background void."
                  checked={env.gridVisible}
                  onChange={(v) => updateEnv({ gridVisible: v })}
                />
                <SliderControl id="env-fog" label="Atmospheric Fog Density" min={0} max={1} step={0.02} value={env.fogDensity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ fogDensity: v })} />
                <SliderControl id="env-grid-density" label="Grid Density" min={0.2} max={2} step={0.05} value={env.gridDensity} onChange={(v) => updateEnv({ gridDensity: v })} />
                <SliderControl id="env-grid-opacity" label="Grid Opacity" min={0} max={1} step={0.02} value={env.gridOpacity} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ gridOpacity: v })} />
              </>
            )}

            {/* 10 Colour Universe */}
            {activeSystem.id === 'colour-universe' && (
              <>
                <ColorSwatchInput id="env-col-primary" label="Primary Field" value={env.primaryColor} onChange={(hex) => updateEnv({ primaryColor: hex })} />
                <ColorSwatchInput id="env-col-secondary" label="Secondary Nebula" value={env.secondaryColor} onChange={(hex) => updateEnv({ secondaryColor: hex })} />
                <ColorSwatchInput id="env-col-accent" label="Accent Energy" value={env.accentColor} onChange={(hex) => updateEnv({ accentColor: hex })} />
              </>
            )}

            {/* 18 Ambient Effects & Flowing Waves */}
            {activeSystem.id === 'ambient-effects' && (
              <>
                <SliderControl id="env-rays" label="Volumetric Light Rays" min={0} max={1} step={0.02} value={env.lightRays} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ lightRays: v })} />
                <SliderControl id="env-dust" label="Floating Cosmic Dust" min={0} max={1} step={0.02} value={env.floatingDust} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ floatingDust: v })} />
                <SliderControl id="env-glow" label="Atmospheric Glow" min={0} max={1} step={0.02} value={env.atmosphericGlow} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ atmosphericGlow: v })} />
                <SliderControl id="env-wave-int" label="Flowing Wave Intensity" min={0} max={1.5} step={0.05} value={env.waveIntensity} format={(v) => `${Math.round((v / 1.5) * 100)}%`} onChange={(v) => updateEnv({ waveIntensity: v })} />
                <SliderControl id="env-wave-speed" label="Wave Motion Speed" min={0} max={2.5} step={0.05} value={env.waveSpeed} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ waveSpeed: v })} />
                <SliderControl id="env-bg-anim" label="Background Animation" min={0} max={1.5} step={0.05} value={env.bgAnimIntensity} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateEnv({ bgAnimIntensity: v })} />
              </>
            )}

            {/* 19 Camera Studio */}
            {activeSystem.id === 'camera-studio' && (
              <>
                <SliderControl id="env-fov" label="Field of View" min={28} max={62} step={1} value={env.cameraFov} format={(v) => `${Math.round(v)}°`} onChange={(v) => updateEnv({ cameraFov: v })} />
                <SliderControl id="env-cam-move" label="Motion Choreography" min={0} max={1.5} step={0.05} value={env.cameraMovement} onChange={(v) => updateEnv({ cameraMovement: v })} />
                <SliderControl id="env-cam-elev" label="Viewing Elevation" min={-0.6} max={1.2} step={0.04} value={env.cameraElevation} onChange={(v) => updateEnv({ cameraElevation: v })} />
              </>
            )}

            {/* 20 Reflection Laboratory */}
            {activeSystem.id === 'reflection-lab' && (
              <>
                <SliderControl id="env-ref-int" label="Reflection Intensity" min={0} max={2} step={0.05} value={env.reflectionIntensity} onChange={(v) => updateEnv({ reflectionIntensity: v })} />
                <SliderControl id="env-ref-sharp" label="Specular Sharpness" min={0} max={1} step={0.02} value={env.reflectionSharpness} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateEnv({ reflectionSharpness: v })} />
                <SliderControl id="env-ref-boost" label="Studio IBL Boost" min={0.3} max={2} step={0.05} value={env.envReflectionBoost} onChange={(v) => updateEnv({ envReflectionBoost: v })} />
              </>
            )}

            {/* 11 Navigation Designer */}
            {activeSystem.id === 'navigation-designer' && (
              <>
                <SegmentedControl
                  label="Navigation Position"
                  value={ui.navPosition}
                  options={[
                    { id: 'bottom', label: 'Bottom Dock' },
                    { id: 'top', label: 'Top Bar' },
                    { id: 'left', label: 'Left Rail' },
                  ]}
                  onChange={(v) => updateUi({ navPosition: v })}
                />
                <SegmentedControl
                  label="Dock Surface Style"
                  value={ui.navStyle}
                  options={[
                    { id: 'floating-pill', label: 'Floating Capsule' },
                    { id: 'translucent-bar', label: 'Translucent Bar' },
                    { id: 'minimal-rail', label: 'Minimal Hairline' },
                  ]}
                  onChange={(v) => updateUi({ navStyle: v })}
                />
                <SegmentedControl
                  label="Switch Animation"
                  value={ui.navAnimation}
                  options={[
                    { id: 'glide', label: 'Glide' },
                    { id: 'spring', label: 'Spring' },
                    { id: 'instant', label: 'Instant' },
                  ]}
                  onChange={(v) => updateUi({ navAnimation: v })}
                />
              </>
            )}

            {/* 12 Typography Studio */}
            {activeSystem.id === 'typography-studio' && (
              <>
                <SegmentedControl
                  label="Font Family"
                  value={ui.fontFamily}
                  options={[
                    { id: 'outfit', label: 'Outfit' },
                    { id: 'jakarta', label: 'Plus Jakarta' },
                    { id: 'mono', label: 'JetBrains Mono' },
                  ]}
                  onChange={(v) => updateUi({ fontFamily: v })}
                />
                <SegmentedControl
                  label="Display Weight"
                  value={ui.fontWeight}
                  options={[
                    { id: 400, label: 'Light 400' },
                    { id: 500, label: 'Medium 500' },
                    { id: 600, label: 'Bold 600' },
                  ]}
                  onChange={(v) => updateUi({ fontWeight: v })}
                />
                <SliderControl id="ui-tracking" label="Letter Spacing" min={-0.04} max={0.12} step={0.005} value={ui.letterSpacingEm} format={(v) => `${v.toFixed(3)}em`} onChange={(v) => updateUi({ letterSpacingEm: v })} />
              </>
            )}

            {/* 13 Button Laboratory */}
            {activeSystem.id === 'button-lab' && (
              <>
                <SegmentedControl
                  label="Button Geometry"
                  value={ui.buttonGeometry}
                  options={[
                    { id: 'pill', label: 'Capsule' },
                    { id: 'rounded', label: 'Rounded' },
                    { id: 'sharp', label: 'Sharp' },
                  ]}
                  onChange={(v) => updateUi({ buttonGeometry: v })}
                />
                <SegmentedControl
                  label="Button Material"
                  value={ui.buttonMaterial}
                  options={[
                    { id: 'glass', label: 'Glass' },
                    { id: 'holographic', label: 'Holographic' },
                    { id: 'solid', label: 'Solid' },
                    { id: 'outline', label: 'Outline' },
                  ]}
                  onChange={(v) => updateUi({ buttonMaterial: v })}
                />
                <SegmentedControl
                  label="Hover Physics"
                  value={ui.buttonHoverEffect}
                  options={[
                    { id: 'glow', label: 'Glow' },
                    { id: 'lift', label: 'Lift' },
                    { id: 'press', label: 'Press' },
                  ]}
                  onChange={(v) => updateUi({ buttonHoverEffect: v })}
                />
              </>
            )}

            {/* 14 Input Designer */}
            {activeSystem.id === 'input-designer' && (
              <>
                <SegmentedControl
                  label="Composer Style"
                  value={ui.composerStyle}
                  options={[
                    { id: 'floating-glass', label: 'Floating Glass' },
                    { id: 'translucent-well', label: 'Translucent Well' },
                    { id: 'hairline', label: 'Hairline' },
                  ]}
                  onChange={(v) => updateUi({ composerStyle: v })}
                />
                <SliderControl id="ui-comp-opacity" label="Composer Opacity" min={0.4} max={1} step={0.02} value={ui.composerTransparency} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateUi({ composerTransparency: v })} />
                <SegmentedControl
                  label="Focus Animation"
                  value={ui.composerFocusAnimation}
                  options={[
                    { id: 'glow', label: 'Aura Glow' },
                    { id: 'ring', label: 'Crisp Ring' },
                    { id: 'expand', label: 'Lift Expand' },
                  ]}
                  onChange={(v) => updateUi({ composerFocusAnimation: v })}
                />
              </>
            )}

            {/* 15 Panel Studio */}
            {activeSystem.id === 'panel-studio' && (
              <>
                <SegmentedControl
                  label="Panel Material"
                  value={ui.panelMaterial}
                  options={[
                    { id: 'liquid-glass', label: 'Liquid Glass' },
                    { id: 'holographic', label: 'Holographic' },
                    { id: 'crystal', label: 'Crystal' },
                    { id: 'frosted', label: 'Frosted' },
                    { id: 'glass', label: 'Glass' },
                    { id: 'chrome', label: 'Chrome' },
                    { id: 'titanium', label: 'Titanium' },
                    { id: 'ceramic', label: 'Ceramic' },
                    { id: 'flat', label: 'Flat' },
                  ]}
                  onChange={(v) => updateUi({ panelMaterial: v })}
                />
                <SliderControl id="ui-opacity" label="Surface Opacity" min={0.35} max={0.98} step={0.02} value={ui.panelTransparency} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateUi({ panelTransparency: v })} />
                <SliderControl id="ui-blur" label="Backdrop Blur (GPU)" min={0} max={36} step={1} value={ui.panelBlurPx} format={(v) => `${Math.round(v)}px`} onChange={(v) => updateUi({ panelBlurPx: v })} />
                <SliderControl id="ui-depth" label="Shadow Depth" min={0} max={1.5} step={0.05} value={ui.panelDepth} onChange={(v) => updateUi({ panelDepth: v })} />
                <SliderControl id="ui-radius" label="Corner Radius" min={4} max={28} step={1} value={ui.panelRadius} format={(v) => `${Math.round(v)}px`} onChange={(v) => updateUi({ panelRadius: v })} />
                <SliderControl id="ui-refl" label="Specular Edge Sheen" min={0} max={1} step={0.02} value={ui.panelReflection} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateUi({ panelReflection: v })} />
              </>
            )}

            {/* 16 Animation Laboratory */}
            {activeSystem.id === 'animation-lab' && (
              <>
                <SliderControl id="ui-trans-speed" label="Transition Speed" min={0.4} max={2} step={0.05} value={ui.transitionSpeed} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => updateUi({ transitionSpeed: v })} />
                <SegmentedControl
                  label="Motion Intensity"
                  value={ui.motionIntensity}
                  options={[
                    { id: 'full', label: 'Full' },
                    { id: 'subtle', label: 'Subtle' },
                    { id: 'reduced', label: 'Reduced' },
                  ]}
                  onChange={(v) => updateUi({ motionIntensity: v })}
                />
                <SegmentedControl
                  label="Animation Signature"
                  value={ui.animationStyle}
                  options={[
                    { id: 'fluid', label: 'Fluid' },
                    { id: 'crisp', label: 'Crisp' },
                    { id: 'magnetic', label: 'Magnetic' },
                  ]}
                  onChange={(v) => updateUi({ animationStyle: v })}
                />
              </>
            )}

            {/* 17 Cursor Universe */}
            {activeSystem.id === 'cursor-universe' && (
              <>
                <SegmentedControl
                  label="Cursor Reticle"
                  value={ui.cursorStyle}
                  options={[
                    { id: 'default', label: 'System' },
                    { id: 'orb', label: 'Glow Orb' },
                    { id: 'crosshair', label: 'Crosshair' },
                  ]}
                  onChange={(v) => updateUi({ cursorStyle: v })}
                />
                <SliderControl id="ui-cursor-hover" label="Hover Scale Response" min={0} max={1} step={0.05} value={ui.cursorHoverResponse} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateUi({ cursorHoverResponse: v })} />
                <ToggleControl
                  id="ui-cursor-trail"
                  label="Particle Trail"
                  description="Fading energy trail on desktop pointer movement"
                  checked={ui.cursorTrailEnabled}
                  onChange={(next) => updateUi({ cursorTrailEnabled: next })}
                />
              </>
            )}

            {/* 21 Workspace Designer */}
            {activeSystem.id === 'workspace-designer' && (
              <>
                <SegmentedControl
                  label="Workspace Width"
                  value={ui.workspaceWidth}
                  options={[
                    { id: 'narrow', label: 'Narrow' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'wide', label: 'Wide' },
                    { id: 'full', label: 'Full' },
                  ]}
                  onChange={(v) => updateUi({ workspaceWidth: v })}
                />
                <SegmentedControl
                  label="Content Alignment"
                  value={ui.contentAlign}
                  options={[
                    { id: 'center', label: 'Centered' },
                    { id: 'left', label: 'Left Aligned' },
                  ]}
                  onChange={(v) => updateUi({ contentAlign: v })}
                />
                <SegmentedControl
                  label="Sidebar Behaviour"
                  value={ui.sidebarBehavior}
                  options={[
                    { id: 'auto', label: 'Auto' },
                    { id: 'compact', label: 'Compact' },
                    { id: 'expanded', label: 'Expanded' },
                  ]}
                  onChange={(v) => updateUi({ sidebarBehavior: v })}
                />
              </>
            )}

            {/* 22 Sound Environment */}
            {activeSystem.id === 'sound-environment' && (
              <>
                <ToggleControl
                  id="ui-sound-enabled"
                  label="Interaction Sound Effects"
                  description="Synthesized locally with Web Audio API"
                  checked={ui.soundEnabled}
                  onChange={(next) => updateUi({ soundEnabled: next })}
                />
                <SliderControl id="ui-sound-vol" label="Output Volume" min={0} max={1} step={0.05} value={ui.soundVolume} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateUi({ soundVolume: v })} />
                <div className="space-y-2">
                  <SegmentedControl
                    label="Acoustic Profile"
                    value={ui.soundProfile}
                    options={[
                      { id: 'crystalline', label: 'Crystalline' },
                      { id: 'minimal', label: 'Minimal' },
                      { id: 'warm', label: 'Warm' },
                    ]}
                    onChange={(v) => updateUi({ soundProfile: v })}
                  />
                  <button
                    type="button"
                    onClick={() => playUiSound('save', { ...ui, soundEnabled: true })}
                    className="ark-btn inline-flex items-center gap-1.5 border border-[var(--ark-border-strong)] px-3 py-1.5 text-xs text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
                    <span>Preview sound</span>
                  </button>
                </div>
              </>
            )}

            {/* 23 Accessibility Studio */}
            {activeSystem.id === 'accessibility-studio' && (
              <>
                <SliderControl id="ui-text-scale" label="Text Scale" min={0.85} max={1.3} step={0.05} value={ui.textScale} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => updateUi({ textScale: v })} />
                <ToggleControl
                  id="ui-high-contrast"
                  label="High Contrast Borders"
                  description="Strengthen surface borders and ink legibility"
                  checked={ui.highContrast}
                  onChange={(next) => updateUi({ highContrast: next })}
                />
                <ToggleControl
                  id="ui-reduced-motion"
                  label="Reduced Motion"
                  description="Calm 3D rotation and disable transitions"
                  checked={ui.reducedMotion}
                  onChange={(next) => updateUi({ reducedMotion: next })}
                />
              </>
            )}

            {/* 24 Personal Preset Laboratory */}
            {activeSystem.id === 'preset-lab' && (
              <div className="space-y-5 md:col-span-2 lg:col-span-3">
                <form onSubmit={handleSaveNewPreset} className="flex flex-wrap items-center gap-2">
                  <label htmlFor="new-preset-name" className="sr-only">
                    New preset name
                  </label>
                  <input
                    id="new-preset-name"
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Name current configuration…"
                    maxLength={48}
                    className="ark-composer min-w-[200px] flex-1 border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg)_60%,transparent)] px-3.5 py-2 text-xs text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                    style={{ borderRadius: 'var(--ark-btn-radius)' }}
                  />
                  <button
                    type="submit"
                    disabled={!newPresetName.trim()}
                    className="ark-btn inline-flex items-center gap-1.5 bg-[var(--ark-accent)] px-4 py-2 text-xs font-semibold text-[var(--ark-accent-contrast)] transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Save Preset</span>
                  </button>
                </form>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {allPresets.map((preset) => {
                    const active = infinityState.activePresetId === preset.id;
                    const editing = editingPresetId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`flex items-center justify-between gap-2 border px-3.5 py-2.5 ${
                          active
                            ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)]'
                            : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_42%,transparent)]'
                        }`}
                        style={{ borderRadius: 'var(--ark-radius-sm)' }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                            style={{
                              background: `radial-gradient(circle at 30% 30%, ${preset.swatchAccent}, ${preset.swatchB} 60%, ${preset.swatchA} 100%)`,
                            }}
                          />
                          {editing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                onRenamePreset(preset.id, editingName);
                                setEditingPresetId(null);
                              }}
                              className="flex min-w-0 flex-1 items-center gap-1"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                className="min-w-0 flex-1 border border-[var(--ark-accent-border)] bg-transparent px-1.5 py-0.5 text-xs text-[var(--ark-text)] focus:outline-none"
                              />
                              <button type="submit" aria-label="Save rename" className="text-[var(--ark-accent)]">
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => selectPreset(preset)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="truncate text-xs font-medium text-[var(--ark-text)]">
                                {preset.name}
                              </div>
                              <div className="truncate text-[10px] text-[var(--ark-text-muted)]">
                                {preset.builtIn ? preset.tagline : 'Personal preset'}
                              </div>
                            </button>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => previewPreset(preset)}
                            aria-label={`Preview ${preset.name}`}
                            title="Preview before applying"
                            className="p-1 text-[var(--ark-text-muted)] hover:text-[var(--ark-accent)]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDuplicatePreset(preset);
                              playUiSound('save', ui);
                            }}
                            aria-label={`Duplicate ${preset.name}`}
                            title="Duplicate"
                            className="p-1 text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {!preset.builtIn && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPresetId(preset.id);
                                  setEditingName(preset.name);
                                }}
                                aria-label={`Rename ${preset.name}`}
                                title="Rename"
                                className="p-1 text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePreset(preset.id);
                                  playUiSound('reset', ui);
                                }}
                                aria-label={`Delete ${preset.name}`}
                                title="Delete"
                                className="p-1 text-[var(--ark-text-muted)] hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Validated JSON Export & Import */}
                <div className="space-y-3 border-t border-[var(--ark-border)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-medium text-[var(--ark-text)]">Import &amp; Export Configuration (JSON)</h4>
                      <p className="text-[11px] text-[var(--ark-text-muted)]">
                        Imported JSON is strictly validated and clamped before applying. Max 64 KB.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportJson}
                        className="ark-btn inline-flex items-center gap-1.5 border border-[var(--ark-border-strong)] px-3 py-1.5 text-xs text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
                      >
                        <Download className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
                        <span>Export JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="ark-btn inline-flex items-center gap-1.5 border border-[var(--ark-border-strong)] px-3 py-1.5 text-xs text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
                      >
                        <Upload className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
                        <span>Import File</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 65536) {
                            setImportFeedback({ kind: 'error', message: 'Selected file exceeds the 64 KB safety limit.' });
                            e.target.value = '';
                            return;
                          }
                          void file.text().then((txt) => applyImportedJson(txt));
                          e.target.value = '';
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-start gap-2">
                    <textarea
                      value={importText}
                      onChange={(e) => {
                        setImportText(e.target.value);
                        if (importFeedback) setImportFeedback(null);
                      }}
                      rows={2}
                      placeholder='Paste exported JSON configuration here (e.g. {"schema":"ark.void.infinity.v1",...})'
                      aria-label="Paste JSON preset configuration"
                      className="min-w-[240px] flex-1 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg)_55%,transparent)] px-3 py-2 font-mono-data text-[11px] text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                      style={{ borderRadius: 'var(--ark-radius-sm)' }}
                    />
                    <button
                      type="button"
                      disabled={!importText.trim()}
                      onClick={() => applyImportedJson(importText)}
                      className="ark-btn border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--ark-text)] disabled:opacity-40"
                    >
                      Validate &amp; Apply
                    </button>
                  </div>
                  {importFeedback && (
                    <p
                      role="status"
                      className={`text-[11px] ${
                        importFeedback.kind === 'error' ? 'text-rose-400' : 'text-[var(--ark-accent)]'
                      }`}
                    >
                      {importFeedback.message}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
