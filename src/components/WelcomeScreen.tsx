import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ORBITAL_ANCHORS, type UniverseModeId } from '../three/universeModes';
import type { ScreenId } from '../types/arkvoid';

interface WelcomeScreenProps {
  onEnterWorkspace: () => void;
  onNavigate: (screen: ScreenId) => void;
  onPreviewMode?: (mode: UniverseModeId | null) => void;
}

/**
 * Full-bleed living universe entry experience.
 * Sits transparently directly over the persistent ArkUniverse3D sculpture
 * with generous negative space and zero SaaS cards or clutter.
 */
export function WelcomeScreen({
  onEnterWorkspace,
  onNavigate,
  onPreviewMode,
}: WelcomeScreenProps) {
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  return (
    <div className="pointer-events-none relative flex min-h-screen flex-col justify-between text-[var(--ark-text)]">
      {/* Ultra-minimal 3-zone top bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-8 px-6 py-6 sm:px-12">
        <button
          type="button"
          onClick={onEnterWorkspace}
          className="font-display text-[13px] font-semibold tracking-[0.26em] text-[var(--ark-text)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ark-accent)]"
        >
          ARK.VOID
        </button>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-8 text-[13px] text-[var(--ark-text-secondary)]"
        >
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            onMouseEnter={() => onPreviewMode?.('chat')}
            onMouseLeave={() => onPreviewMode?.(null)}
            className="whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => onNavigate('creative')}
            onMouseEnter={() => onPreviewMode?.('creative')}
            onMouseLeave={() => onPreviewMode?.(null)}
            className="whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dev')}
            onMouseEnter={() => onPreviewMode?.('dev')}
            onMouseLeave={() => onPreviewMode?.(null)}
            className="whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
          >
            Code
          </button>
          <button
            type="button"
            onClick={() => onNavigate('research')}
            onMouseEnter={() => onPreviewMode?.('research')}
            onMouseLeave={() => onPreviewMode?.(null)}
            className="whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
          >
            Research
          </button>
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
          >
            Sign in
          </button>
        </nav>

        <button
          type="button"
          onClick={onEnterWorkspace}
          className="inline-flex items-center gap-2 rounded-full bg-[var(--ark-accent)] px-5 py-2 text-xs font-semibold tracking-[0.02em] text-[var(--ark-accent-contrast)] whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
        >
          <span>Enter</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </header>

      {/* Unobstructed center stage letting the living 3D sculpture command the frame */}
      <div
        className="relative flex flex-1 flex-col items-center justify-end px-6 pb-8 text-center sm:pb-10"
        style={{
          background:
            'linear-gradient(to top, color-mix(in srgb, var(--ark-bg) 92%, transparent) 0%, color-mix(in srgb, var(--ark-bg) 56%, transparent) 24%, transparent 52%)',
        }}
      >
        <div className="pointer-events-auto max-w-2xl">
          <p className="mb-2.5 text-[11px] font-medium tracking-[0.24em] text-[var(--ark-text-muted)] uppercase">
            {hoveredLabel ?? 'Arqon Nexus'}
          </p>
          <h1 className="font-display text-balance text-[clamp(2.25rem,4.4vw,3.75rem)] font-medium leading-[1.04] tracking-[-0.035em] text-[var(--ark-text)]">
            Engineer the next intelligence.
          </h1>
          <p className="mx-auto mt-3.5 max-w-lg text-[14.5px] leading-[1.6] text-[var(--ark-text-secondary)]">
            One living intelligence environment uniting dialogue, creation, cinema, music, code, research, and agents.
          </p>
          <div className="mt-7 flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="inline-flex items-center gap-2.5 rounded-full bg-[var(--ark-accent)] px-7 py-3 text-sm font-semibold text-[var(--ark-accent-contrast)] whitespace-nowrap transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-95"
            >
              <span>Open AI Chat</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-sm font-medium text-[var(--ark-text-secondary)] transition-colors hover:text-[var(--ark-text)] whitespace-nowrap"
            >
              Explore 3D Core
            </button>
            <button
              type="button"
              onClick={() => onNavigate('personalisation')}
              className="text-sm font-medium text-[var(--ark-text-secondary)] transition-colors hover:text-[var(--ark-text)] whitespace-nowrap"
            >
              Materials
            </button>
          </div>
        </div>
      </div>

      {/* Quiet bottom capability orbit preview bar */}
      <footer className="pointer-events-auto border-t border-[color-mix(in_srgb,var(--ark-border)_60%,transparent)] px-6 py-4 sm:px-12">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-center gap-x-7 gap-y-2 text-[12px] text-[var(--ark-text-muted)]">
          {ORBITAL_ANCHORS.map((anchor) => (
            <button
              key={anchor.id}
              type="button"
              onClick={() => onNavigate(anchor.id)}
              onMouseEnter={() => {
                setHoveredLabel(`${anchor.label} · ${anchor.sublabel}`);
                onPreviewMode?.(anchor.mode);
              }}
              onMouseLeave={() => {
                setHoveredLabel(null);
                onPreviewMode?.(null);
              }}
              className="group inline-flex items-center whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
            >
              <span>{anchor.label}</span>
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
