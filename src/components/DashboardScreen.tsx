import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  FolderKanban,
  History,
  MessageSquare,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { QUICK_PROMPTS } from '../data/catalog';
import { ORBITAL_ANCHORS, type UniverseModeId } from '../three/universeModes';
import { routePromptToCapability } from '../utils/routing';
import type {
  Conversation,
  DashboardLayout,
  ScreenId,
  ServerCapabilities,
  WorkspaceProject,
} from '../types/arkvoid';

interface DashboardScreenProps {
  user: User | null;
  layout: DashboardLayout;
  conversations: Conversation[];
  projects: WorkspaceProject[];
  capabilities: ServerCapabilities | null;
  onSmartSubmit: (prompt: string) => void;
  onOpenConversation: (conversationId: string) => void;
  onNavigate: (screen: ScreenId) => void;
  onPreviewMode?: (mode: UniverseModeId | null) => void;
  onInteractionEnergy?: (energy: number) => void;
}

/**
 * The Living Horizon — primary spatial interface organized directly around
 * the central 3D intelligence sculpture.
 * Zero card grids. Zero conventional dashboard clutter.
 * Orbital capability anchors float delicately in negative space around the
 * living sculpture; hovering morphs the 3D object in real time.
 */
export function DashboardScreen({
  user,
  conversations,
  projects,
  onSmartSubmit,
  onOpenConversation,
  onNavigate,
  onPreviewMode,
  onInteractionEnergy,
}: DashboardScreenProps) {
  const [prompt, setPrompt] = useState('');
  const [validationError, setValidationError] = useState('');
  const [hoveredAnchor, setHoveredAnchor] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  useEffect(() => {
    if (!archiveOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setArchiveOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [archiveOpen]);

  const greetingName = user?.displayName?.split(' ')[0] || 'Creator';
  const routePreview = prompt.trim().length > 2 ? routePromptToCapability(prompt) : null;
  const activeAnchorObj = ORBITAL_ANCHORS.find((a) => a.id === hoveredAnchor) ?? null;

  const handlePromptChange = (val: string) => {
    setPrompt(val);
    if (validationError) setValidationError('');
    onInteractionEnergy?.(val.trim().length > 0 ? Math.min(1, val.length / 40) : 0);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setValidationError('Enter a request or select a capability around the core.');
      return;
    }
    setValidationError('');
    onInteractionEnergy?.(0);
    onSmartSubmit(prompt.trim());
    setPrompt('');
  };

  return (
    <div className="pointer-events-none relative flex min-h-screen w-full flex-col justify-between overflow-hidden pt-14">
      {/* Quiet top horizon caption in negative space */}
      <div className="relative z-10 flex flex-col items-center pt-5 text-center sm:pt-7">
        <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[var(--ark-text-muted)] transition-all duration-300">
          {activeAnchorObj
            ? `${activeAnchorObj.label} · ${activeAnchorObj.sublabel}`
            : `Welcome, ${greetingName}`}
        </p>
        <p className="mt-1.5 hidden text-[13px] text-[var(--ark-text-secondary)] opacity-75 sm:block">
          {activeAnchorObj
            ? 'Click to transform the environment'
            : 'Drag the core to orbit · Hover any anchor to shift its form'}
        </p>
      </div>

      {/* Desktop Orbital Capability Anchors floating in open negative space */}
      <div className="pointer-events-none absolute inset-0 z-10 hidden lg:block">
        {ORBITAL_ANCHORS.map((anchor) => {
          const isHovered = hoveredAnchor === anchor.id;
          const isRight = anchor.position.align === 'right';
          return (
            <button
              key={anchor.id}
              type="button"
              onClick={() => {
                onPreviewMode?.(null);
                onNavigate(anchor.id);
              }}
              onMouseEnter={() => {
                setHoveredAnchor(anchor.id);
                onPreviewMode?.(anchor.mode);
              }}
              onMouseLeave={() => {
                setHoveredAnchor(null);
                onPreviewMode?.(null);
              }}
              onFocus={() => {
                setHoveredAnchor(anchor.id);
                onPreviewMode?.(anchor.mode);
              }}
              onBlur={() => {
                setHoveredAnchor(null);
                onPreviewMode?.(null);
              }}
              style={{ left: anchor.position.left, top: anchor.position.top }}
              className={`pointer-events-auto group absolute -translate-y-1/2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ark-accent)] rounded-lg px-2 py-1.5 transition-all duration-300 ${
                isRight ? 'text-right' : 'text-left'
              }`}
            >
              <div
                className={`flex items-center gap-3 ${
                  isRight ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-px transition-all duration-300 ${
                    isHovered
                      ? 'w-12 bg-[var(--ark-accent)]'
                      : 'w-6 bg-[var(--ark-border-strong)] group-hover:w-10'
                  }`}
                />
                <div>
                  <div
                    className={`flex items-baseline gap-2 ${
                      isRight ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    <span
                      className={`font-display text-[19px] font-medium tracking-[-0.02em] transition-colors whitespace-nowrap ${
                        isHovered ? 'text-[var(--ark-text)]' : 'text-[var(--ark-text-secondary)]'
                      }`}
                    >
                      {anchor.label}
                    </span>
                  </div>
                  <div
                    className={`mt-0.5 text-[11px] tracking-[0.04em] transition-opacity duration-300 whitespace-nowrap ${
                      isHovered
                        ? 'text-[var(--ark-text-secondary)] opacity-100'
                        : 'text-[var(--ark-text-muted)] opacity-70'
                    }`}
                  >
                    {anchor.sublabel}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Collapsible Unified Command Horizon Dock (Zero Center Occlusion) */}
      <div
        className="pointer-events-none relative z-20 flex flex-col items-center px-4 pb-5 pt-8 sm:px-6 sm:pb-6"
        style={{
          background:
            'linear-gradient(to top, color-mix(in srgb, var(--ark-bg) 88%, transparent) 0%, color-mix(in srgb, var(--ark-bg) 48%, transparent) 55%, transparent 100%)',
        }}
      >
        {/* Mobile capability strip */}
        <div className="pointer-events-auto mb-3 flex w-full max-w-xl items-center gap-5 overflow-x-auto px-2 pb-1 text-xs text-[var(--ark-text-secondary)] lg:hidden">
          {ORBITAL_ANCHORS.map((anchor) => (
            <button
              key={anchor.id}
              type="button"
              onClick={() => onNavigate(anchor.id)}
              className="whitespace-nowrap shrink-0 py-1 hover:text-[var(--ark-accent)]"
            >
              {anchor.label}
            </button>
          ))}
        </div>

        {/* Collapse / expand handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--ark-border)] px-3 py-1 text-[10.5px] font-medium tracking-[0.12em] uppercase text-[var(--ark-text-muted)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
          style={{ background: 'color-mix(in srgb, var(--ark-bg-elevated) 78%, transparent)' }}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3 w-3" />
              <span>Show Command</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              <span>Hide</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-[780px]">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-2xl border border-[var(--ark-border-strong)] p-2 sm:p-2.5"
              style={{
                background: 'color-mix(in srgb, var(--ark-bg-elevated) 82%, transparent)',
                boxShadow: '0 28px 70px -24px rgba(0, 0, 0, 0.72)',
              }}
            >
              <div className="flex items-center gap-2">
                <label htmlFor="ark-central-prompt" className="sr-only">
                  Ask or command ARK.VOID
                </label>
                <input
                  id="ark-central-prompt"
                  type="text"
                  value={prompt}
                  onChange={(e) => handlePromptChange(e.target.value)}
                  placeholder="Ask, build, research, compose, or plan a workflow…"
                  className="flex-1 bg-transparent px-3.5 py-2.5 text-[14.5px] text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[var(--ark-accent)] px-5 text-xs font-semibold text-[var(--ark-accent-contrast)] whitespace-nowrap transition-opacity hover:opacity-92"
                >
                  <span>Launch</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>

            {/* Quiet single-line meta & quick actions below dock */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 px-2 text-[11.5px]">
              <div className="min-w-0 truncate text-[var(--ark-text-muted)]">
                {validationError ? (
                  <span role="alert" className="text-rose-500">
                    {validationError}
                  </span>
                ) : routePreview ? (
                  <span>
                    Routing to{' '}
                    <strong className="font-medium text-[var(--ark-accent)]">
                      {routePreview.reason}
                    </strong>
                  </span>
                ) : (
                  <div className="hidden items-center gap-5 sm:flex">
                    {QUICK_PROMPTS.slice(0, 3).map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => onSmartSubmit(q.prompt)}
                        className="truncate max-w-[190px] transition-colors hover:text-[var(--ark-text)]"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-5 text-[var(--ark-text-secondary)]">
                <button
                  type="button"
                  onClick={() => setArchiveOpen(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
                >
                  <History className="h-3.5 w-3.5 opacity-70" />
                  <span>Archive</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('personalisation')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[var(--ark-text)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
                  <span>Materials</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* On-demand Slide-Up Archive Overlay (keeps main horizon completely free of cards) */}
      {archiveOpen && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <button
            type="button"
            aria-label="Close archive"
            onClick={() => setArchiveOpen(false)}
            className="fixed inset-0 bg-black/65"
          />
          <div
            className="relative z-10 w-full max-w-3xl overflow-hidden rounded-3xl border border-[var(--ark-border-strong)] p-7 sm:p-9"
            style={{
              background: 'color-mix(in srgb, var(--ark-bg-elevated) 94%, transparent)',
              boxShadow: '0 40px 100px -30px rgba(0, 0, 0, 0.85)',
            }}
          >
            <div className="mb-6 flex items-center justify-between border-b border-[var(--ark-border)] pb-4">
              <div>
                <p className="text-[10.5px] font-medium tracking-[0.18em] uppercase text-[var(--ark-text-muted)]">
                  Memory &amp; Files
                </p>
                <h2 className="mt-1 font-display text-xl font-medium text-[var(--ark-text)]">
                  Recent Archive
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                aria-label="Close archive"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ark-border)] text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid max-h-[60vh] grid-cols-1 gap-8 overflow-y-auto md:grid-cols-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--ark-text-secondary)]">
                    Conversations
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveOpen(false);
                      onNavigate('chat');
                    }}
                    className="text-xs text-[var(--ark-accent)] hover:underline"
                  >
                    Open Chat
                  </button>
                </div>
                {conversations.length === 0 ? (
                  <p className="text-xs text-[var(--ark-text-muted)]">No conversations yet.</p>
                ) : (
                  <ul className="divide-y divide-[var(--ark-border)]">
                    {conversations.slice(0, 5).map((conv) => (
                      <li key={conv.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setArchiveOpen(false);
                            onOpenConversation(conv.id);
                          }}
                          className="group flex w-full items-start justify-between gap-3 py-3 text-left"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ark-text-muted)] group-hover:text-[var(--ark-accent)]" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-[var(--ark-text)] group-hover:text-[var(--ark-accent)]">
                                {conv.title}
                              </div>
                              <div className="truncate text-xs text-[var(--ark-text-muted)]">
                                {conv.preview || 'Empty thread'}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-data text-[10.5px] text-[var(--ark-text-muted)] shrink-0">
                            {conv.messages.length}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--ark-text-secondary)]">
                    Projects
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveOpen(false);
                      onNavigate('projects');
                    }}
                    className="text-xs text-[var(--ark-accent)] hover:underline"
                  >
                    All Projects
                  </button>
                </div>
                {projects.length === 0 ? (
                  <p className="text-xs text-[var(--ark-text-muted)]">No projects saved yet.</p>
                ) : (
                  <ul className="divide-y divide-[var(--ark-border)]">
                    {projects.slice(0, 5).map((proj) => (
                      <li key={proj.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setArchiveOpen(false);
                            if (proj.type === 'video') onNavigate('video');
                            else if (proj.type === 'audio') onNavigate('audio');
                            else if (proj.type === 'app') onNavigate('dev');
                            else onNavigate('projects');
                          }}
                          className="group flex w-full items-start justify-between gap-3 py-3 text-left"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <FolderKanban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ark-text-muted)] group-hover:text-[var(--ark-accent)]" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-[var(--ark-text)] group-hover:text-[var(--ark-accent)]">
                                {proj.title}
                              </div>
                              <div className="text-xs capitalize text-[var(--ark-text-muted)]">
                                {proj.type} · {proj.status}
                              </div>
                            </div>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ark-text-muted)] opacity-0 group-hover:opacity-100" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
