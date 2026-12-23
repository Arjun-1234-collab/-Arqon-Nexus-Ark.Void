import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Cpu,
  Eye,
  KeyRound,
  Lock,
  Radio,
  Search,
  Sparkles,
  Star,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { ServerModelEntry } from '../types/arkvoid';

const FAVS_KEY = 'arkvoid.model.favorites.v1';
const RECENTS_KEY = 'arkvoid.model.recents.v1';

function readStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStringArray(key: string, items: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(0, 24)));
  } catch {
    // ignore storage quota errors
  }
}

function formatContextWindow(tokens?: number | string): string | null {
  if (typeof tokens === 'string') return tokens.trim() || null;
  if (!tokens || tokens <= 0) return null;
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 === 0 ? 0 : 1)}M ctx`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K ctx`;
  return `${tokens} ctx`;
}

function getProviderCategory(provider?: string): string {
  switch (provider) {
    case 'gemini':
      return 'Gemini';
    case 'openai':
      return 'OpenAI';
    case 'anthropic':
      return 'Anthropic';
    case 'deepseek':
      return 'DeepSeek';
    case 'ark-native':
    case 'custom-http':
      return 'Local';
    default:
      return provider ? provider : 'Other';
  }
}

export interface ModelSelectorPopoverProps {
  models: ServerModelEntry[];
  selectedModel: string;
  autoRoute: boolean;
  onSelect: (modelId: string, autoRoute: boolean) => void;
  disabled?: boolean;
}

export function ModelSelectorPopover({
  models,
  selectedModel,
  autoRoute,
  onSelect,
  disabled,
}: ModelSelectorPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<string>('All');
  const [favorites, setFavorites] = useState<string[]>(() => readStringArray(FAVS_KEY));
  const [recents, setRecents] = useState<string[]>(() => readStringArray(RECENTS_KEY));
  const [activeIndex, setActiveIndex] = useState(0);
  const [desktopCoords, setDesktopCoords] = useState<{ left: number; bottom: number } | null>(null);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeEntry = useMemo(
    () => models.find((m) => m.id === selectedModel) ?? models[0],
    [models, selectedModel],
  );

  const providerTabs = useMemo(() => {
    const present = new Set<string>();
    for (const m of models) present.add(getProviderCategory(m.provider));
    return ['All', 'Gemini', 'OpenAI', 'Anthropic', 'DeepSeek', 'Local'].filter(
      (tab) => tab === 'All' || present.has(tab),
    );
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (providerFilter !== 'All' && getProviderCategory(m.provider) !== providerFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        m.id,
        m.name,
        m.providerLabel || '',
        m.provider || '',
        m.capability || '',
        m.description || '',
        ...(m.recommendedFor || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [models, providerFilter, query]);

  const flatSelectable = useMemo(() => {
    const favSet = new Set(favorites);
    const favs = filteredModels.filter((m) => favSet.has(m.id));
    const rest = filteredModels.filter((m) => !favSet.has(m.id));
    return [...favs, ...rest];
  }, [filteredModels, favorites]);

  const groupedSections = useMemo(() => {
    const favSet = new Set(favorites);
    const sections: Array<{ label: string; items: ServerModelEntry[] }> = [];

    if (!query.trim() && providerFilter === 'All') {
      const favItems = filteredModels.filter((m) => favSet.has(m.id));
      if (favItems.length > 0) {
        sections.push({ label: 'Favourites', items: favItems });
      }
      const recentItems = recents
        .map((id) => filteredModels.find((m) => m.id === id))
        .filter((m): m is ServerModelEntry => Boolean(m) && !favSet.has(m!.id))
        .slice(0, 3);
      if (recentItems.length > 0) {
        sections.push({ label: 'Recently Used', items: recentItems });
      }
    }

    const byProvider = new Map<string, ServerModelEntry[]>();
    for (const m of filteredModels) {
      const key = m.providerLabel || getProviderCategory(m.provider);
      const bucket = byProvider.get(key) ?? [];
      bucket.push(m);
      byProvider.set(key, bucket);
    }
    for (const [label, items] of byProvider.entries()) {
      sections.push({ label, items });
    }
    return sections;
  }, [filteredModels, favorites, recents, query, providerFilter]);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const computePos = () => {
      if (!buttonRef.current) return;
      if (window.innerWidth < 640) {
        setDesktopCoords(null);
        return;
      }
      const rect = buttonRef.current.getBoundingClientRect();
      const panelWidth = 430;
      const clampedLeft = Math.max(16, Math.min(rect.left, window.innerWidth - panelWidth - 16));
      const bottom = Math.max(16, window.innerHeight - rect.top + 10);
      setDesktopCoords({ left: clampedLeft, bottom });
    };
    computePos();
    window.addEventListener('resize', computePos);
    window.addEventListener('scroll', computePos, true);
    return () => {
      window.removeEventListener('resize', computePos);
      window.removeEventListener('scroll', computePos, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 30);
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const commitSelection = (modelId: string, useAuto: boolean) => {
    onSelect(modelId, useAuto);
    if (!useAuto) {
      const next = [modelId, ...recents.filter((id) => id !== modelId)].slice(0, 8);
      setRecents(next);
      writeStringArray(RECENTS_KEY, next);
    }
    setOpen(false);
    setQuery('');
  };

  const toggleFavorite = (e: React.MouseEvent, modelId: string) => {
    e.stopPropagation();
    const next = favorites.includes(modelId)
      ? favorites.filter((id) => id !== modelId)
      : [modelId, ...favorites];
    setFavorites(next);
    writeStringArray(FAVS_KEY, next);
  };

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(flatSelectable.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter' && flatSelectable[activeIndex]) {
      e.preventDefault();
      commitSelection(flatSelectable[activeIndex].id, false);
    }
  };

  const triggerLabel = autoRoute ? 'Auto Router' : activeEntry?.name || selectedModel;
  const triggerSub = autoRoute
    ? 'Smart'
    : activeEntry?.providerLabel || getProviderCategory(activeEntry?.provider);

  const popoverContent = open ? (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-[2px] sm:bg-black/25 sm:backdrop-blur-none"
        onClick={() => setOpen(false)}
      />

      {/* Portal Floating Liquid-Glass Popover (Desktop) / Bottom Sheet (Mobile) */}
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Choose AI model"
        onKeyDown={handleListKeyDown}
        className="ark-float fixed z-[100] flex flex-col overflow-hidden border border-[var(--ark-border-strong)] p-3.5 shadow-2xl"
        style={
          desktopCoords
            ? {
                position: 'fixed',
                left: `${desktopCoords.left}px`,
                bottom: `${desktopCoords.bottom}px`,
                width: '430px',
                maxHeight: 'min(560px, calc(100vh - 110px))',
                background:
                  'linear-gradient(155deg, color-mix(in srgb, var(--ark-surface-solid) 90%, transparent) 0%, color-mix(in srgb, var(--ark-bg) 95%, transparent) 100%)',
                backdropFilter: 'blur(28px) saturate(1.4)',
                borderRadius: 'var(--ark-radius-lg)',
              }
            : {
                position: 'fixed',
                left: '12px',
                right: '12px',
                bottom: '12px',
                maxHeight: '82vh',
                background:
                  'linear-gradient(155deg, color-mix(in srgb, var(--ark-surface-solid) 92%, transparent) 0%, color-mix(in srgb, var(--ark-bg) 96%, transparent) 100%)',
                backdropFilter: 'blur(28px) saturate(1.4)',
                borderRadius: 'var(--ark-radius-lg)',
              }
        }
      >
        {/* Header & Close (shrink-0 so it never collapses) */}
        <div className="flex shrink-0 items-center justify-between gap-2 pb-2.5">
          <div>
            <p className="font-mono-data text-[9px] tracking-[0.2em] text-[var(--ark-accent)] uppercase">
              Intelligence Router
            </p>
            <p className="text-sm font-medium text-[var(--ark-text)]">Select Engine</p>
          </div>
          <button
            type="button"
            aria-label="Close model selector"
            onClick={() => setOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--ark-border)] text-[var(--ark-text-muted)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Search Input */}
        <div className="relative mb-2.5 shrink-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ark-text-muted)]" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search models, providers, vision, reasoning..."
            aria-label="Search models"
            className="w-full border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg)_65%,transparent)] py-2 pr-8 pl-9 text-xs text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            style={{ borderRadius: 'var(--ark-btn-radius)' }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Provider Filter Chips (shrink-0 prevents vertical clipping!) */}
        <div className="mb-2.5 flex shrink-0 items-center gap-1.5 overflow-x-auto pb-1">
          {providerTabs.map((tab) => {
            const active = providerFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setProviderFilter(tab);
                  setActiveIndex(0);
                }}
                className={`h-7 shrink-0 border px-3 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                    : 'border-[var(--ark-border)] text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]'
                }`}
                style={{ borderRadius: 'var(--ark-btn-radius)' }}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Auto Router Option */}
        <button
          type="button"
          onClick={() => commitSelection(selectedModel, true)}
          className={`mb-2.5 flex w-full shrink-0 items-start gap-3 border p-2.5 text-left transition-all ${
            autoRoute
              ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)]'
              : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_38%,transparent)] hover:border-[var(--ark-border-strong)]'
          }`}
          style={{ borderRadius: 'var(--ark-radius-sm)' }}
        >
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ark-text)]">Auto Router</span>
              <span className="font-mono-data text-[9px] tracking-wider text-[var(--ark-accent)] uppercase">
                Recommended
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[var(--ark-text-secondary)]">
              Chooses the best configured model for coding, vision, reasoning, or chat. Picking a model below locks it.
            </p>
          </div>
          {autoRoute && <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--ark-accent)]" />}
        </button>

        {/* Scrollable Grouped Model List */}
        <div
          className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1"
          role="listbox"
          aria-label="Available models"
        >
          {groupedSections.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--ark-text-muted)]">
              No models match "{query}".
            </div>
          ) : (
            groupedSections.map((section) => (
              <div key={section.label}>
                <p className="mb-1.5 px-1 font-mono-data text-[9px] tracking-[0.18em] text-[var(--ark-text-muted)] uppercase">
                  {section.label}
                </p>
                <div className="space-y-1.5">
                  {section.items.map((model) => {
                    const isSelected = !autoRoute && selectedModel === model.id;
                    const isFav = favorites.includes(model.id);
                    const ctx = formatContextWindow(model.contextWindow);
                    const isUnconfigured = model.status === 'unconfigured';
                    const isPaid = model.status === 'requires-paid-tier';
                    const isFocused = flatSelectable[activeIndex]?.id === model.id;

                    return (
                      <div
                        key={`${section.label}-${model.id}`}
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => commitSelection(model.id, false)}
                        className={`group flex cursor-pointer items-start gap-2.5 border p-2.5 transition-all ${
                          isSelected
                            ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)]'
                            : isFocused
                              ? 'border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)]'
                              : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_30%,transparent)] hover:border-[var(--ark-border-strong)]'
                        }`}
                        style={{ borderRadius: 'var(--ark-radius-sm)' }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-medium text-[var(--ark-text)]">
                              {model.name}
                            </span>
                            {isSelected && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-medium text-[var(--ark-accent)]">
                                <Lock className="h-2.5 w-2.5" /> Locked
                              </span>
                            )}
                            {ctx && (
                              <span className="font-mono-data text-[9px] text-[var(--ark-text-muted)]">
                                {ctx}
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--ark-text-secondary)]">
                            {model.description || model.capability}
                          </p>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px]">
                            {model.status === 'ready' && (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                Ready
                              </span>
                            )}
                            {isUnconfigured && (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <KeyRound className="h-2.5 w-2.5" />
                                {model.requiredEnvVar ? `Needs ${model.requiredEnvVar}` : 'Key needed'}
                              </span>
                            )}
                            {isPaid && (
                              <span className="inline-flex items-center gap-1 text-sky-300">
                                <Zap className="h-2.5 w-2.5" />
                                Paid / Extended tier
                              </span>
                            )}
                            {model.supportsVision && (
                              <span className="inline-flex items-center gap-0.5 text-[var(--ark-text-muted)]">
                                <Eye className="h-2.5 w-2.5" /> Vision
                              </span>
                            )}
                            {model.supportsTools && (
                              <span className="inline-flex items-center gap-0.5 text-[var(--ark-text-muted)]">
                                <Wrench className="h-2.5 w-2.5" /> Tools
                              </span>
                            )}
                            {model.isLiveMultimodal && (
                              <span className="inline-flex items-center gap-0.5 text-sky-300">
                                <Radio className="h-2.5 w-2.5" /> Live
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <button
                            type="button"
                            aria-label={isFav ? `Unstar ${model.name}` : `Star ${model.name}`}
                            onClick={(e) => toggleFavorite(e, model.id)}
                            className={`p-1 transition-colors ${
                              isFav
                                ? 'text-amber-400'
                                : 'text-[var(--ark-text-muted)] opacity-60 hover:opacity-100'
                            }`}
                          >
                            <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                          {isSelected && <Check className="h-3.5 w-3.5 text-[var(--ark-accent)]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  ) : null;

  return (
    <>
      <button
        ref={buttonRef}
        id="chat-model-selector-btn"
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Select AI model"
        onClick={() => setOpen((v) => !v)}
        className="ark-btn inline-flex h-9 min-w-0 max-w-full items-center gap-1.5 overflow-hidden border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_68%,transparent)] px-2.5 text-xs text-[var(--ark-text)] backdrop-blur-md transition-all hover:border-[var(--ark-accent-border)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ark-accent)] disabled:opacity-50 sm:max-w-[320px] sm:gap-2 sm:px-3"
      >
        {autoRoute ? (
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--ark-accent)]" />
        ) : (
          <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--ark-accent)]" />
        )}
        <span className="truncate font-medium">{triggerLabel}</span>
        <span className="hidden shrink-0 font-mono-data text-[9px] tracking-wider text-[var(--ark-text-muted)] uppercase sm:inline">
          {triggerSub}
        </span>
        {!autoRoute && activeEntry?.status === 'unconfigured' && (
          <KeyRound className="h-3 w-3 shrink-0 text-amber-400" />
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--ark-text-muted)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' && popoverContent
        ? createPortal(popoverContent, document.body)
        : null}
    </>
  );
}
