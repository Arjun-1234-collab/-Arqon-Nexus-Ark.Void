import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import { Command, Search, SlidersHorizontal, User as UserIcon, X } from 'lucide-react';
import { auth, testFirestoreConnection } from './firebase';
import { fetchServerCapabilities } from './lib/aiClient';
import {
  appendCloudMessage,
  deleteCloudConversation,
  deleteCloudCustomPreset,
  deleteCloudMemory,
  deleteCloudProject,
  loadCloudConversations,
  loadCloudCustomPresets,
  loadCloudInfinityState,
  loadCloudMemories,
  loadCloudPreferences,
  loadCloudProjects,
  saveCloudConversationMeta,
  saveCloudCustomPreset,
  saveCloudInfinityState,
  saveCloudMemory,
  saveCloudPreferences,
  saveCloudProject,
  syncUserProfile,
} from './lib/firestoreStore';
import {
  clearAllLocalWorkspaceData,
  hasCompletedOnboarding,
  loadLocalConversations,
  loadLocalCustomPresets,
  loadLocalInfinityState,
  loadLocalMemories,
  loadLocalPreferences,
  loadLocalProjects,
  markOnboardingComplete,
  saveLocalConversations,
  saveLocalCustomPresets,
  saveLocalInfinityState,
  saveLocalMemories,
  saveLocalPreferences,
  saveLocalProjects,
} from './utils/localStore';
import {
  DEFAULT_INFINITY_STATE,
  applyInfinityToDocument,
  applyThemeToDocument,
  createCustomPreset,
  deleteCustomPreset,
  duplicatePreset,
  envMaterialToPresetId,
  getMorphismDefinition,
  panelMaterialToMorphism,
  renameCustomPreset,
  resolveEffectiveMode,
  subscribeSystemTheme,
  type InfinityEngineState,
  type InfinityPreset,
} from './theme';
import { playUiSound } from './utils/soundEngine';
import { routePromptToCapability } from './utils/routing';
import { COLOR_SYSTEMS, DEFAULT_PREFERENCES } from './data/catalog';
import {
  screenToUniverseMode,
  type UniverseModeId,
} from './three/universeModes';
import { ArkUniverse3D } from './components/ArkUniverse3D';
import { InfinityCursorLayer } from './components/InfinityCursorLayer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NAV_GROUPS } from './components/Sidebar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { AuthScreen } from './components/AuthScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { ChatScreen } from './components/ChatScreen';
import { CreativeScreen } from './components/CreativeScreen';
import { VideoScreen } from './components/VideoScreen';
import { AudioScreen } from './components/AudioScreen';
import { DevScreen } from './components/DevScreen';
import { ResearchScreen } from './components/ResearchScreen';
import { AgentsScreen } from './components/AgentsScreen';
import { ProjectsScreen } from './components/ProjectsScreen';
import { KnowledgeScreen } from './components/KnowledgeScreen';
import { PersonalisationScreen } from './components/PersonalisationScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { HelpScreen } from './components/HelpScreen';
import type {
  Conversation,
  MemoryItem,
  ScreenId,
  ServerCapabilities,
  WorkspacePreferences,
  WorkspaceProject,
} from './types/arkvoid';

const SCREEN_LABELS: Record<ScreenId, string> = {
  welcome: 'Overview',
  auth: 'Identity',
  dashboard: 'Core',
  chat: 'Chat',
  creative: 'Create',
  video: 'Video',
  audio: 'Music',
  dev: 'Code',
  research: 'Research',
  agents: 'Agents',
  projects: 'Projects',
  knowledge: 'Memory',
  personalisation: 'Materials',
  settings: 'System',
  help: 'Guide',
};

const SPATIAL_SWITCHER_ITEMS: { id: ScreenId; label: string }[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'dashboard', label: 'Core' },
  { id: 'creative', label: 'Create' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Music' },
  { id: 'dev', label: 'Code' },
  { id: 'research', label: 'Research' },
  { id: 'agents', label: 'Agents' },
  { id: 'knowledge', label: 'Memory' },
  { id: 'projects', label: 'Projects' },
  { id: 'personalisation', label: 'Materials' },
  { id: 'settings', label: 'System' },
];

function initialScreen(): ScreenId {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || hasCompletedOnboarding()) {
      return 'chat';
    }
  }
  return 'welcome';
}

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>(initialScreen);
  const [previewMode, setPreviewMode] = useState<UniverseModeId | null>(null);
  const [interactionEnergy, setInteractionEnergy] = useState(0);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(getSystemPrefersDark);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);

  const [prefs, setPrefs] = useState<WorkspacePreferences>(loadLocalPreferences);
  const [infinityState, setInfinityState] = useState<InfinityEngineState>(loadLocalInfinityState);
  const [customPresets, setCustomPresets] = useState<InfinityPreset[]>(loadLocalCustomPresets);
  const infinitySaveTimerRef = useRef<number | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>(loadLocalConversations);
  const [activeConversationId, setActiveConversationId] = useState<string>(
    () => loadLocalConversations()[0]?.id ?? '',
  );
  const [projects, setProjects] = useState<WorkspaceProject[]>(loadLocalProjects);
  const [memories, setMemories] = useState<MemoryItem[]>(loadLocalMemories);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  // Reset transient hover preview & pulse whenever switching rooms in the universe
  useEffect(() => {
    setPreviewMode(null);
    setInteractionEnergy(0);
  }, [screen]);

  // Apply base theme tokens + Infinity Visual Engine overrides live
  useEffect(() => {
    applyThemeToDocument(prefs);
    const modeNow = resolveEffectiveMode(prefs, systemPrefersDark);
    applyInfinityToDocument(infinityState, modeNow);
    saveLocalPreferences(prefs);
    saveLocalInfinityState(infinityState);
    const unsub = subscribeSystemTheme((isDark) => {
      setSystemPrefersDark(isDark);
      const nextMode = resolveEffectiveMode(prefs, isDark);
      if (prefs.themeMode === 'auto') {
        applyThemeToDocument(prefs);
        applyInfinityToDocument(infinityState, nextMode);
      }
    });
    return unsub;
  }, [prefs, infinityState, systemPrefersDark]);

  // Persist custom Infinity presets locally
  useEffect(() => {
    saveLocalCustomPresets(customPresets);
  }, [customPresets]);

  // Global Cmd/Ctrl+K quick navigation palette
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setJumpOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setJumpOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Persist local cache continuously
  useEffect(() => {
    saveLocalConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveLocalProjects(projects);
  }, [projects]);

  useEffect(() => {
    saveLocalMemories(memories);
  }, [memories]);

  // Boot server capabilities & Firestore connection probe
  useEffect(() => {
    void fetchServerCapabilities().then(setCapabilities).catch(() => {});
    void testFirestoreConnection();
  }, []);

  // Subscribe to real Firebase Auth state and load user cloud workspace
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) return;
      try {
        await syncUserProfile(nextUser);
        const [cloudPrefs, cloudInfinity, cloudPresets, cloudConvs, cloudProjs, cloudMems] = await Promise.all([
          loadCloudPreferences(nextUser.uid),
          loadCloudInfinityState(nextUser.uid).catch(() => null),
          loadCloudCustomPresets(nextUser.uid).catch(() => []),
          loadCloudConversations(nextUser.uid),
          loadCloudProjects(nextUser.uid),
          loadCloudMemories(nextUser.uid),
        ]);
        if (cloudPrefs) {
          setPrefs((prev) => ({ ...prev, ...cloudPrefs }));
        }
        if (cloudInfinity) {
          setInfinityState(cloudInfinity);
        }
        if (cloudPresets && cloudPresets.length > 0) {
          setCustomPresets(cloudPresets);
        }
        if (cloudConvs.length > 0) {
          setConversations(cloudConvs);
          setActiveConversationId(cloudConvs[0].id);
        }
        if (cloudProjs.length > 0) {
          setProjects(cloudProjs);
        }
        if (cloudMems.length > 0) {
          setMemories(cloudMems);
        }
      } catch (err) {
        console.error('Cloud workspace sync notice:', err);
      }
    });
    return unsubscribe;
  }, []);

  const handlePrefsChange = (next: WorkspacePreferences) => {
    setPrefs(next);
    if (user) {
      void saveCloudPreferences(user.uid, next).catch(() => {});
    }
  };

  const handleInfinityChange = (next: InfinityEngineState) => {
    setInfinityState(next);
    // Keep legacy workspace preferences synchronized for downstream screens
    setPrefs((prev) => ({
      ...prev,
      colorSystem: 'custom',
      customAccent: next.environment.accentColor,
      morphism: panelMaterialToMorphism(next.interface.panelMaterial),
      materialPreset: envMaterialToPresetId(next.environment.materialPreset),
      panelTransparency: Math.min(1, Math.max(0.4, next.interface.panelTransparency)),
      cornerRadius: Math.min(28, Math.max(0, next.interface.panelRadius)),
      typography: next.interface.fontFamily,
      animationIntensity: next.interface.reducedMotion ? 'reduced' : next.interface.motionIntensity,
      sidebarStyle: next.interface.sidebarBehavior === 'compact' ? 'compact' : 'full',
    }));
    if (user) {
      if (infinitySaveTimerRef.current) window.clearTimeout(infinitySaveTimerRef.current);
      infinitySaveTimerRef.current = window.setTimeout(() => {
        void saveCloudInfinityState(user.uid, next).catch(() => {});
      }, 1050);
    }
  };

  const handleSaveCustomPreset = (name: string) => {
    const preset = createCustomPreset(name, infinityState);
    setCustomPresets((prev) => [preset, ...prev]);
    handleInfinityChange({ ...infinityState, activePresetId: preset.id });
    if (user) {
      void saveCloudCustomPreset(user.uid, preset).catch(() => {});
    }
  };

  const handleDuplicatePreset = (source: InfinityPreset) => {
    const copy = duplicatePreset(source);
    setCustomPresets((prev) => [copy, ...prev]);
    if (user) {
      void saveCloudCustomPreset(user.uid, copy).catch(() => {});
    }
  };

  const handleRenamePreset = (presetId: string, newName: string) => {
    setCustomPresets((prev) => {
      const updated = renameCustomPreset(prev, presetId, newName);
      const changed = updated.find((p) => p.id === presetId);
      if (user && changed) {
        void saveCloudCustomPreset(user.uid, changed).catch(() => {});
      }
      return updated;
    });
  };

  const handleDeletePreset = (presetId: string) => {
    setCustomPresets((prev) => deleteCustomPreset(prev, presetId));
    if (infinityState.activePresetId === presetId) {
      handleInfinityChange({ ...infinityState, activePresetId: 'custom-unsaved' });
    }
    if (user) {
      void deleteCloudCustomPreset(user.uid, presetId).catch(() => {});
    }
  };

  const handleResetInfinity = () => {
    handleInfinityChange(DEFAULT_INFINITY_STATE);
  };

  const navigateWithCue = (nextScreen: ScreenId) => {
    if (nextScreen !== screen) {
      playUiSound('switch', infinityState.interface);
    }
    setScreen(nextScreen);
  };

  const handleCreateConversation = (initialModel = 'ark-native-v1'): Conversation => {
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: `conv-${Date.now()}`,
      title: 'New conversation',
      model: initialModel,
      capability: 'chat',
      preview: '',
      messageCount: 0,
      useMemory: true,
      toolsEnabled: true,
      persona: 'precision',
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    setConversations((prev) => [conv, ...prev]);
    setActiveConversationId(conv.id);
    if (user) {
      void saveCloudConversationMeta(user.uid, conv).catch(() => {});
    }
    return conv;
  };

  const handleUpdateConversation = (updated: Conversation) => {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      if (!exists) return [updated, ...prev];
      return prev.map((c) => (c.id === updated.id ? updated : c));
    });
    if (user) {
      void saveCloudConversationMeta(user.uid, updated).catch(() => {});
      const lastMsg = updated.messages[updated.messages.length - 1];
      if (lastMsg && lastMsg.content) {
        void appendCloudMessage(user.uid, updated.id, {
          id: lastMsg.id,
          role: lastMsg.role,
          content: lastMsg.content,
          model: lastMsg.model,
          provider: lastMsg.provider,
          autoRouted: lastMsg.autoRouted,
          routingReason: lastMsg.routingReason,
        }).catch(() => {});
      }
    }
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (activeConversationId === id) {
        setActiveConversationId(remaining[0]?.id ?? '');
      }
      return remaining;
    });
    if (user) {
      void deleteCloudConversation(user.uid, id).catch(() => {});
    }
  };

  const handleSaveProject = (project: WorkspaceProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === project.id);
      return exists ? prev.map((p) => (p.id === project.id ? project : p)) : [project, ...prev];
    });
    if (user) {
      void saveCloudProject(user.uid, project).catch(() => {});
    }
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (user) {
      void deleteCloudProject(user.uid, id).catch(() => {});
    }
  };

  const handleSaveMemory = (item: MemoryItem) => {
    setMemories((prev) => {
      const exists = prev.some((m) => m.id === item.id);
      return exists ? prev.map((m) => (m.id === item.id ? item : m)) : [item, ...prev];
    });
    if (user) {
      void saveCloudMemory(user.uid, item).catch(() => {});
    }
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    if (user) {
      void deleteCloudMemory(user.uid, id).catch(() => {});
    }
  };

  const handleEnterWorkspace = () => {
    markOnboardingComplete();
    setScreen('chat');
  };

  const handleSmartSubmit = (prompt: string) => {
    const decision = routePromptToCapability(prompt);
    setPendingPrompt(prompt);
    if (decision.screen === 'chat') {
      handleCreateConversation('ark-native-v1');
    }
    setScreen(decision.screen);
  };

  const handleExportAllData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      preferences: prefs,
      conversations,
      projects,
      memories,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arkvoid-workspace-export.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleClearLocalData = () => {
    clearAllLocalWorkspaceData();
    setPrefs(DEFAULT_PREFERENCES);
    setInfinityState(DEFAULT_INFINITY_STATE);
    setCustomPresets([]);
    setConversations([]);
    setActiveConversationId('');
    setProjects([]);
    setMemories([]);
  };

  const activeAccentHex =
    infinityState.environment.accentColor ||
    (prefs.colorSystem === 'custom'
      ? prefs.customAccent
      : (COLOR_SYSTEMS.find((c) => c.id === prefs.colorSystem)?.vars.accent ?? '#10b981'));

  const activeMorphism = getMorphismDefinition(prefs.morphism);
  const effectiveMode = resolveEffectiveMode(prefs, systemPrefersDark);
  const isLightTheme = effectiveMode === 'light';
  const reducedMotion = prefs.animationIntensity === 'reduced' || infinityState.interface.reducedMotion;
  const effectiveUniverseMode: UniverseModeId = previewMode ?? screenToUniverseMode(screen);

  const isEntryScreen = screen === 'welcome' || screen === 'auth';
  const isHorizon = screen === 'dashboard';
  const isSubWorkspace = !isEntryScreen && !isHorizon;
  const navPos = infinityState.interface.navPosition;
  const navStyle = infinityState.interface.navStyle;

  // Balanced atmospheric scrim: Welcome, 3D Core & Dual-Sphere Customisation stay unobstructed.
  const scrimOpacity =
    screen === 'welcome'
      ? 0
      : screen === 'auth'
        ? 0.28
        : isHorizon
          ? 0.03
          : screen === 'personalisation'
            ? 0.42
            : screen === 'chat'
              ? 0.72
              : 0.9;

  const jumpItems = useMemo(() => {
    const all = NAV_GROUPS.flatMap((g) =>
      g.items.map((item) => ({ ...item, group: g.heading })),
    );
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q),
    );
  }, [jumpQuery]);

  const navOffsetPadding =
    isSubWorkspace && navPos === 'top'
      ? 'pt-28 pb-12'
      : isSubWorkspace && navPos === 'left'
        ? 'pt-24 pb-12 lg:pl-36'
        : 'pt-24 pb-28';

  const paddingClass =
    screen === 'chat'
      ? navPos === 'top'
        ? 'px-4 sm:px-6 lg:px-10 pt-28 pb-8'
        : navPos === 'left'
          ? 'px-4 sm:px-6 lg:pl-36 lg:pr-10 pt-16 pb-10'
          : 'px-4 sm:px-6 lg:px-10 pt-16 pb-20'
      : prefs.density === 'compact'
        ? `px-4 sm:px-7 ${navOffsetPadding}`
        : prefs.density === 'comfortable'
          ? `px-5 sm:px-9 ${navOffsetPadding}`
          : `px-5 sm:px-10 lg:px-14 ${navOffsetPadding}`;

  const transitionProps = reducedMotion
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 1 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -8 },
        transition: { duration: 0.3 / infinityState.interface.transitionSpeed, ease: [0.16, 1, 0.3, 1] as const },
      };

  return (
    <ErrorBoundary>
      <div
        data-universe="active"
        className="relative min-h-screen w-full overflow-x-hidden bg-[var(--ark-bg)] text-[var(--ark-text)]"
      >
        {/* System 17 live custom cursor reticle / particle trail */}
        <InfinityCursorLayer uiConfig={infinityState.interface} accentHex={activeAccentHex} />

        {/* Persistent Living 3D Intelligence Core — never unmounts across screens */}
        <div className="fixed inset-0 z-0">
          <ArkUniverse3D
            mode={effectiveUniverseMode}
            accentHex={activeAccentHex}
            isLightTheme={isLightTheme}
            reducedMotion={reducedMotion}
            materialPresetId={prefs.materialPreset}
            morphismId={prefs.morphism}
            interactionEnergy={interactionEnergy}
            envConfig={infinityState.environment}
          />
        </div>

        {/* Dynamic atmospheric dimming scrim synchronized with active capability */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[1] transition-opacity duration-700"
          style={{
            opacity: scrimOpacity,
            background: isLightTheme
              ? 'radial-gradient(ellipse 84% 76% at 50% 48%, rgba(242, 244, 247, 0.82) 0%, rgba(242, 244, 247, 0.96) 100%)'
              : 'radial-gradient(ellipse 84% 76% at 50% 48%, rgba(5, 6, 8, 0.78) 0%, rgba(5, 6, 8, 0.95) 100%)',
          }}
        />

        {/* Subtle minimalist architectural grid when explicitly selected */}
        {prefs.environment === 'architectural-grid' && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[2] opacity-[0.045]"
            style={{
              backgroundImage:
                'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
              backgroundSize: '72px 72px',
            }}
          />
        )}

        {/* Ultra-minimal spatial top bar (Horizon & Sub-Workspaces only) */}
        {!isEntryScreen && (
          <header
            className={`pointer-events-none fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between px-5 transition-colors duration-300 sm:px-8 lg:px-10 ${
              isSubWorkspace && screen !== 'chat'
                ? 'border-b border-[color-mix(in_srgb,var(--ark-border)_78%,transparent)] bg-[color-mix(in_srgb,var(--ark-bg)_90%,transparent)]'
                : 'bg-transparent'
            }`}
          >
            <div className="pointer-events-auto flex min-w-0 items-center gap-4">
              <button
                type="button"
                onClick={() => setScreen(screen === 'chat' ? 'dashboard' : 'chat')}
                className="group flex items-center gap-2.5 text-left"
                title={screen === 'chat' ? 'Open unobstructed 3D Core' : 'Return to AI Chat'}
              >
                <span className="font-display text-[13px] font-medium tracking-[0.26em] text-[var(--ark-text)] uppercase transition-opacity group-hover:opacity-80">
                  ARK.VOID
                </span>
              </button>

              {isSubWorkspace && (
                <>
                  <span className="h-3.5 w-px bg-[var(--ark-border-strong)]" />
                  <div className="flex min-w-0 items-baseline gap-2.5">
                    <span className="truncate font-display text-[13px] font-medium tracking-[0.04em] text-[var(--ark-text)]">
                      {SCREEN_LABELS[screen]}
                    </span>
                    <span className="hidden truncate text-[10px] tracking-[0.16em] text-[var(--ark-text-muted)] uppercase sm:inline">
                      {activeMorphism.label}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="pointer-events-auto flex shrink-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setJumpOpen(true)}
                className="flex items-center gap-2 rounded-full border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_74%,transparent)] px-3 py-1.5 text-[11px] tracking-[0.06em] text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
              >
                <Search className="h-3 w-3 opacity-75" />
                <span className="hidden sm:inline">Jump</span>
                <kbd className="hidden font-mono-data text-[9px] text-[var(--ark-text-muted)] md:inline">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setScreen('personalisation')}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] tracking-[0.06em] transition-colors ${
                  screen === 'personalisation'
                    ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                    : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_74%,transparent)] text-[var(--ark-text-secondary)] hover:border-[var(--ark-accent-border)] hover:text-[var(--ark-text)]'
                }`}
                title="Materials & Atmosphere"
              >
                <SlidersHorizontal className="h-3 w-3 text-[var(--ark-accent)]" />
                <span className="hidden sm:inline">Materials</span>
              </button>

              <button
                type="button"
                onClick={() => setScreen(user ? 'settings' : 'auth')}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_74%,transparent)] text-[11px] font-medium text-[var(--ark-text-secondary)] transition-colors hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
                title={user ? user.displayName || user.email || 'Account' : 'Sign in'}
                aria-label={user ? 'Account & System' : 'Sign in'}
              >
                {user?.displayName || user?.email ? (
                  <span className="font-display text-[11px] uppercase text-[var(--ark-text)]">
                    {(user.displayName || user.email || 'A').slice(0, 1)}
                  </span>
                ) : (
                  <UserIcon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </header>
        )}

        {/* Active Foreground Layer */}
        <div
          className={`relative z-10 min-h-screen ${
            isHorizon || screen === 'welcome' ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <AnimatePresence mode="wait">
            {screen === 'welcome' && (
              <motion.div key="welcome" {...transitionProps} className="min-h-screen">
                <WelcomeScreen
                  onEnterWorkspace={handleEnterWorkspace}
                  onNavigate={setScreen}
                  onPreviewMode={setPreviewMode}
                />
              </motion.div>
            )}

            {screen === 'auth' && (
              <motion.div key="auth" {...transitionProps} className="min-h-screen">
                <AuthScreen onSuccess={handleEnterWorkspace} onNavigate={setScreen} />
              </motion.div>
            )}

            {screen === 'dashboard' && (
              <motion.div key="dashboard" {...transitionProps} className="min-h-screen">
                <DashboardScreen
                  user={user}
                  layout={prefs.dashboardLayout}
                  conversations={conversations}
                  projects={projects}
                  capabilities={capabilities}
                  onSmartSubmit={handleSmartSubmit}
                  onOpenConversation={(id) => {
                    setActiveConversationId(id);
                    setScreen('chat');
                  }}
                  onNavigate={setScreen}
                  onPreviewMode={setPreviewMode}
                  onInteractionEnergy={setInteractionEnergy}
                />
              </motion.div>
            )}

            {isSubWorkspace && (
              <motion.main
                key={screen}
                {...transitionProps}
                className={`min-h-screen ${paddingClass}`}
              >
                {screen === 'chat' && (
                  <ChatScreen
                    conversations={conversations}
                    activeConversationId={activeConversationId}
                    onSelectConversation={setActiveConversationId}
                    onCreateConversation={handleCreateConversation}
                    onUpdateConversation={handleUpdateConversation}
                    onDeleteConversation={handleDeleteConversation}
                    memories={memories}
                    customInstructions={prefs.customInstructions}
                    chatAppearance={prefs.chatAppearance}
                    pendingPrompt={pendingPrompt}
                    onConsumePendingPrompt={() => setPendingPrompt(null)}
                    onInteractionEnergy={setInteractionEnergy}
                  />
                )}

                {screen === 'creative' && (
                  <CreativeScreen
                    onSaveProject={handleSaveProject}
                    pendingPrompt={pendingPrompt}
                    onConsumePendingPrompt={() => setPendingPrompt(null)}
                  />
                )}

                {screen === 'video' && (
                  <VideoScreen
                    onSaveProject={handleSaveProject}
                    pendingPrompt={pendingPrompt}
                    onConsumePendingPrompt={() => setPendingPrompt(null)}
                  />
                )}

                {screen === 'audio' && (
                  <AudioScreen
                    onSaveProject={handleSaveProject}
                    pendingPrompt={pendingPrompt}
                    onConsumePendingPrompt={() => setPendingPrompt(null)}
                  />
                )}

                {screen === 'dev' && (
                  <DevScreen
                    onSaveProject={handleSaveProject}
                    pendingPrompt={pendingPrompt}
                    onConsumePendingPrompt={() => setPendingPrompt(null)}
                  />
                )}

                {screen === 'research' && (
                  <ResearchScreen
                    onSaveProject={handleSaveProject}
                    pendingPrompt={pendingPrompt}
                    onConsumePendingPrompt={() => setPendingPrompt(null)}
                  />
                )}

                {screen === 'agents' && (
                  <AgentsScreen
                    pendingPrompt={pendingPrompt}
                    onConsumePendingPrompt={() => setPendingPrompt(null)}
                  />
                )}

                {screen === 'projects' && (
                  <ProjectsScreen
                    projects={projects}
                    onCreateProject={handleSaveProject}
                    onDeleteProject={handleDeleteProject}
                  />
                )}

                {screen === 'knowledge' && (
                  <KnowledgeScreen
                    memories={memories}
                    customInstructions={prefs.customInstructions}
                    onUpdateCustomInstructions={(val) =>
                      handlePrefsChange({ ...prefs, customInstructions: val })
                    }
                    onSaveMemory={handleSaveMemory}
                    onDeleteMemory={handleDeleteMemory}
                  />
                )}

                {screen === 'personalisation' && (
                  <PersonalisationScreen
                    prefs={prefs}
                    onChange={handlePrefsChange}
                    infinityState={infinityState}
                    onInfinityChange={handleInfinityChange}
                    customPresets={customPresets}
                    onSaveCustomPreset={handleSaveCustomPreset}
                    onDuplicatePreset={handleDuplicatePreset}
                    onRenamePreset={handleRenamePreset}
                    onDeletePreset={handleDeletePreset}
                    onResetInfinity={handleResetInfinity}
                    isLightTheme={isLightTheme}
                  />
                )}

                {screen === 'settings' && (
                  <SettingsScreen
                    user={user}
                    capabilities={capabilities}
                    onNavigate={setScreen}
                    onExportAllData={handleExportAllData}
                    onClearLocalData={handleClearLocalData}
                  />
                )}

                {screen === 'help' && <HelpScreen />}
              </motion.main>
            )}
          </AnimatePresence>
        </div>

        {/* Live Navigation Switcher Dock (System 11 Navigation Designer) */}
        {isSubWorkspace && (
          <>
            {navPos === 'bottom' && (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-20"
                style={{
                  background:
                    'linear-gradient(to top, color-mix(in srgb, var(--ark-bg) 94%, transparent) 0%, color-mix(in srgb, var(--ark-bg) 68%, transparent) 48%, transparent 100%)',
                }}
              />
            )}
            <nav
              aria-label="Workspace switcher"
              className={`pointer-events-none fixed z-30 flex px-3 ${
                navPos === 'top'
                  ? 'inset-x-0 top-14 justify-center'
                  : navPos === 'left'
                    ? 'inset-y-16 left-0 hidden items-center lg:flex'
                    : 'inset-x-0 bottom-4 justify-center'
              }`}
            >
              <div
                className={`pointer-events-auto flex max-w-full gap-0.5 overflow-x-auto px-2 py-1.5 ${
                  navPos === 'left' ? 'flex-col' : 'items-center'
                } ${
                  navStyle === 'minimal-rail'
                    ? 'border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg)_72%,transparent)]'
                    : navStyle === 'translucent-bar'
                      ? 'border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] shadow-[0_18px_48px_-24px_rgba(0,0,0,0.82)]'
                      : 'border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_94%,transparent)] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.88)]'
                }`}
                style={{
                  borderRadius:
                    navStyle === 'floating-pill' ? '9999px' : 'var(--ark-radius)',
                }}
              >
                {SPATIAL_SWITCHER_ITEMS.map((item) => {
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateWithCue(item.id)}
                      onMouseEnter={() => setPreviewMode(screenToUniverseMode(item.id))}
                      onMouseLeave={() => setPreviewMode(null)}
                      className={`ark-btn relative shrink-0 whitespace-nowrap px-3 py-1.5 text-[11px] tracking-[0.06em] transition-colors ${
                        navPos === 'left' ? 'text-left' : ''
                      } ${
                        active
                          ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)]'
                          : 'text-[var(--ark-text-secondary)] hover:bg-[color-mix(in_srgb,var(--ark-text)_6%,transparent)] hover:text-[var(--ark-text)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </nav>
            {/* Mobile bottom fallback when left rail is selected on desktop */}
            {navPos === 'left' && (
              <nav
                aria-label="Workspace switcher mobile"
                className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-3 lg:hidden"
              >
                <div className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_94%,transparent)] px-2 py-1.5">
                  {SPATIAL_SWITCHER_ITEMS.map((item) => {
                    const active = screen === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateWithCue(item.id)}
                        className={`ark-btn relative shrink-0 whitespace-nowrap px-3 py-1.5 text-[11px] tracking-[0.06em] ${
                          active
                            ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)]'
                            : 'text-[var(--ark-text-secondary)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </nav>
            )}
          </>
        )}

        {/* Spatial Quick-Jump Command Palette */}
        {jumpOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
            <button
              type="button"
              aria-label="Close command palette"
              onClick={() => setJumpOpen(false)}
              className="fixed inset-0 bg-black/68"
            />
            <div className="relative z-10 w-full max-w-xl overflow-hidden ark-float">
              <div className="flex items-center gap-3 border-b border-[var(--ark-border)] px-5 py-4">
                <Command className="h-4 w-4 text-[var(--ark-accent)]" />
                <input
                  type="text"
                  autoFocus
                  value={jumpQuery}
                  onChange={(e) => setJumpQuery(e.target.value)}
                  placeholder="Jump to workspace, studio, or setting..."
                  className="flex-1 bg-transparent text-sm text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setJumpOpen(false)}
                  aria-label="Close"
                  className="text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto p-2.5">
                {jumpItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setScreen(item.id);
                        setJumpOpen(false);
                        setJumpQuery('');
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm text-[var(--ark-text-secondary)] transition-colors hover:bg-[color-mix(in_srgb,var(--ark-text)_6%,transparent)] hover:text-[var(--ark-text)]"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-[var(--ark-accent)]" />
                        <span>{item.label}</span>
                      </span>
                      <span className="text-[11px] tracking-[0.1em] text-[var(--ark-text-muted)] uppercase">
                        {item.group}
                      </span>
                    </button>
                  );
                })}
                {jumpItems.length === 0 && (
                  <p className="px-4 py-6 text-center text-xs text-[var(--ark-text-muted)]">
                    No matching destinations.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
