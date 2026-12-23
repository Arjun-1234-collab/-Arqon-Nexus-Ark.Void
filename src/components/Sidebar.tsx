import {
  Bot,
  BookOpen,
  Code2,
  Compass,
  FolderKanban,
  HelpCircle,
  Home,
  Image as ImageIcon,
  LogIn,
  MessageSquare,
  Music2,
  Palette,
  Settings,
  ArrowUpRight,
  Video,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ScreenId, WorkspacePreferences } from '../types/arkvoid';

interface SidebarProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  prefs: WorkspacePreferences;
  user: User | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  heading: string;
  items: Array<{ id: ScreenId; label: string; icon: typeof Home }>;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Environment',
    items: [
      { id: 'dashboard', label: 'Command', icon: Home },
      { id: 'chat', label: 'AI Chat', icon: MessageSquare },
      { id: 'research', label: 'Research', icon: Compass },
      { id: 'agents', label: 'Agents', icon: Bot },
    ],
  },
  {
    heading: 'Studios',
    items: [
      { id: 'creative', label: 'Creative Studio', icon: ImageIcon },
      { id: 'video', label: 'Video Production', icon: Video },
      { id: 'audio', label: 'Music & Audio', icon: Music2 },
      { id: 'dev', label: 'App Development', icon: Code2 },
    ],
  },
  {
    heading: 'Archive',
    items: [
      { id: 'projects', label: 'Projects & Files', icon: FolderKanban },
      { id: 'knowledge', label: 'Memory & Notes', icon: BookOpen },
    ],
  },
  {
    heading: 'System',
    items: [
      { id: 'personalisation', label: 'Personalisation', icon: Palette },
      { id: 'settings', label: 'Account & Security', icon: Settings },
      { id: 'help', label: 'Documentation', icon: HelpCircle },
    ],
  },
];

export function Sidebar({
  activeScreen,
  onNavigate,
  prefs,
  user,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const isCompact = prefs.sidebarStyle === 'compact';
  const isRight = prefs.sidebarPosition === 'right';
  const isSpatial = (prefs.depthLevel ?? 'spatial') === 'spatial';

  const handleSelect = (id: ScreenId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const sidebarInner = (
    <div className="flex h-full flex-col">
      {/* Monolithic brand header */}
      <div className={`flex shrink-0 items-center justify-between ${isCompact ? 'px-3 pt-4 pb-3.5 justify-center' : 'px-5 pt-5 pb-4'}`}>
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="group flex items-center gap-3 text-left whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ark-accent)]"
          aria-label="ARK.VOID Dashboard"
        >
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)]">
            <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-[var(--ark-accent)] transition-transform duration-300 group-hover:rotate-90" />
          </span>
          {!isCompact && (
            <div className="flex flex-col leading-none">
              <span className="font-display text-[15px] font-semibold tracking-[0.2em] text-[var(--ark-text)]">
                ARK.VOID
              </span>
              <span className="mt-1 text-[9.5px] font-medium tracking-[0.22em] text-[var(--ark-text-muted)] uppercase">
                Arqon Nexus
              </span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ark-text-secondary)] hover:bg-[var(--ark-surface-hover)] lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mx-5 h-px bg-[var(--ark-border)] opacity-70" />

      {/* Spacious floating navigation groups */}
      <nav aria-label="ARK.VOID Navigation" className={`flex-1 overflow-y-auto py-3.5 space-y-4 ${isCompact ? 'px-2.5' : 'px-3.5'}`}>
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            {!isCompact && (
              <div className="ark-eyebrow mb-1.5 px-3 opacity-80">
                {group.heading}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeScreen === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      aria-current={active ? 'page' : undefined}
                      title={isCompact ? item.label : undefined}
                      className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-[7px] text-[13.5px] transition-all duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ark-accent)] ${
                        isCompact ? 'justify-center px-0' : ''
                      } ${
                        active
                          ? 'bg-[color-mix(in_srgb,var(--ark-text)_6%,transparent)] font-medium text-[var(--ark-text)]'
                          : 'font-normal text-[var(--ark-text-secondary)] hover:bg-[color-mix(in_srgb,var(--ark-text)_4%,transparent)] hover:text-[var(--ark-text)]'
                      }`}
                    >
                      {active && !isCompact && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-r-full bg-[var(--ark-accent)]"
                        />
                      )}
                      <Icon
                        className={`h-[15.5px] w-[15.5px] shrink-0 transition-colors ${
                          active
                            ? 'text-[var(--ark-accent)]'
                            : 'text-[var(--ark-text-muted)] group-hover:text-[var(--ark-text)]'
                        }`}
                        strokeWidth={active ? 2 : 1.7}
                      />
                      {!isCompact && <span className="truncate tracking-[-0.005em]">{item.label}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Account & Overview footer */}
      <div className="shrink-0 border-t border-[var(--ark-border)] p-3">
        {user ? (
          <button
            type="button"
            onClick={() => handleSelect('settings')}
            className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--ark-text)_4%,transparent)] ${
              isCompact ? 'justify-center' : ''
            }`}
            aria-label="Open account profile and settings"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[var(--ark-border-strong)]"
              />
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--ark-accent-soft)] text-xs font-semibold text-[var(--ark-accent)] ring-1 ring-[var(--ark-accent-border)]">
                {(user.displayName || user.email || 'M').slice(0, 1).toUpperCase()}
              </span>
            )}
            {!isCompact && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-[var(--ark-text)]">
                  {user.displayName || 'Member'}
                </div>
                <div className="truncate text-[11px] text-[var(--ark-text-muted)]">
                  Cloud synced
                </div>
              </div>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSelect('auth')}
            className={`flex w-full items-center gap-2.5 rounded-xl border border-[var(--ark-border-strong)] px-3 py-2 text-[12.5px] font-medium text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)] hover:bg-[var(--ark-accent-soft)] ${
              isCompact ? 'justify-center px-2' : ''
            }`}
          >
            <LogIn className="h-3.5 w-3.5 shrink-0 text-[var(--ark-accent)]" />
            {!isCompact && <span className="truncate">Sign in to sync</span>}
          </button>
        )}

        {!isCompact && (
          <button
            type="button"
            onClick={() => handleSelect('welcome')}
            className="mt-1.5 flex w-full items-center justify-between px-2.5 py-1 text-[11px] tracking-[0.04em] text-[var(--ark-text-muted)] transition-colors hover:text-[var(--ark-text)]"
          >
            <span className="truncate">Overview</span>
            <ArrowUpRight className="h-3 w-3 shrink-0 opacity-70" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Detached floating desktop spatial rail */}
      <aside
        className={`sticky top-0 z-30 hidden h-screen shrink-0 lg:block ${
          isSpatial ? 'p-4' : 'p-0'
        } ${
          isCompact
            ? isSpatial ? 'w-[104px]' : 'w-[72px]'
            : isSpatial ? 'w-[288px]' : 'w-[256px]'
        } ${isRight ? 'order-2' : 'order-1'}`}
      >
        <div
          className={`h-full overflow-hidden ${
            isSpatial
              ? 'ark-float'
              : `bg-[var(--ark-bg-elevated)] ${isRight ? 'border-l' : 'border-r'} border-[var(--ark-border)]`
          }`}
        >
          {sidebarInner}
        </div>
      </aside>

      {/* Mobile slide-over floating drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Dismiss navigation backdrop"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/72"
          />
          <aside className="relative z-10 m-3 h-[calc(100vh-24px)] w-[276px] max-w-[84vw] overflow-hidden ark-float">
            {sidebarInner}
          </aside>
        </div>
      )}
    </>
  );
}
