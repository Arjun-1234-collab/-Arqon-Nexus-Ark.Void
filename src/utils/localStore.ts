import {
  DEFAULT_PREFERENCES,
  SEED_CONVERSATIONS,
  SEED_MEMORIES,
  SEED_PROJECTS,
} from '../data/catalog';
import type {
  Conversation,
  MemoryItem,
  WorkspacePreferences,
  WorkspaceProject,
} from '../types/arkvoid';

import type { InfinityEngineState, InfinityPreset } from '../theme/infinityEngine';
import {
  DEFAULT_INFINITY_STATE,
  sanitizeInfinityState,
} from '../theme/infinityEngine';

const KEYS = {
  prefs: 'arkvoid.prefs.v1',
  conversations: 'arkvoid.conversations.v1',
  projects: 'arkvoid.projects.v1',
  memories: 'arkvoid.memories.v1',
  onboarded: 'arkvoid.onboarded.v1',
  infinityState: 'arkvoid.infinity.state.v1',
  infinityPresets: 'arkvoid.infinity.presets.v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota full or restricted iframe storage — ignore gracefully.
  }
}

export function loadLocalPreferences(): WorkspacePreferences {
  const saved = readJson<Partial<WorkspacePreferences>>(KEYS.prefs, {});
  return { ...DEFAULT_PREFERENCES, ...saved };
}

export function saveLocalPreferences(prefs: WorkspacePreferences): void {
  writeJson(KEYS.prefs, prefs);
}

export function loadLocalInfinityState(): InfinityEngineState {
  const saved = readJson<Partial<InfinityEngineState> | null>(KEYS.infinityState, null);
  return saved ? sanitizeInfinityState(saved) : DEFAULT_INFINITY_STATE;
}

export function saveLocalInfinityState(state: InfinityEngineState): void {
  writeJson(KEYS.infinityState, state);
}

export function loadLocalCustomPresets(): InfinityPreset[] {
  const saved = readJson<InfinityPreset[]>(KEYS.infinityPresets, []);
  return Array.isArray(saved) ? saved.filter((p) => p && !p.builtIn && typeof p.id === 'string') : [];
}

export function saveLocalCustomPresets(presets: InfinityPreset[]): void {
  writeJson(KEYS.infinityPresets, presets.filter((p) => !p.builtIn));
}

export function loadLocalConversations(): Conversation[] {
  return readJson<Conversation[]>(KEYS.conversations, SEED_CONVERSATIONS);
}

export function saveLocalConversations(items: Conversation[]): void {
  writeJson(KEYS.conversations, items);
}

export function loadLocalProjects(): WorkspaceProject[] {
  return readJson<WorkspaceProject[]>(KEYS.projects, SEED_PROJECTS);
}

export function saveLocalProjects(items: WorkspaceProject[]): void {
  writeJson(KEYS.projects, items);
}

export function loadLocalMemories(): MemoryItem[] {
  return readJson<MemoryItem[]>(KEYS.memories, SEED_MEMORIES);
}

export function saveLocalMemories(items: MemoryItem[]): void {
  writeJson(KEYS.memories, items);
}

export function hasCompletedOnboarding(): boolean {
  try {
    return window.localStorage.getItem(KEYS.onboarded) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingComplete(): void {
  try {
    window.localStorage.setItem(KEYS.onboarded, '1');
  } catch {
    // Ignore storage restriction
  }
}

export function clearAllLocalWorkspaceData(): void {
  try {
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}
