import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Conversation,
  MemoryItem,
  WorkspacePreferences,
  WorkspaceProject,
} from '../types/arkvoid';
import {
  sanitizeEnvironmentState,
  sanitizeInfinityState,
  sanitizeInterfaceState,
  type InfinityEngineState,
  type InfinityPreset,
} from '../theme/infinityEngine';

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || `id_${Date.now()}`;
}

export async function syncUserProfile(user: User): Promise<void> {
  const uid = safeId(user.uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    const payload = {
      displayName: (user.displayName || user.email?.split('@')[0] || 'Member').slice(0, 120),
      email: (user.email || '').slice(0, 160),
      photoURL: (user.photoURL || '').slice(0, 500),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudPreferences(uid: string): Promise<Partial<WorkspacePreferences> | null> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/preferences/workspace`;
  try {
    const snap = await getDoc(doc(db, 'users', cleanUid, 'preferences', 'workspace'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      colorSystem: data.colorSystem,
      themeMode: data.themeMode,
      customAccent: data.customAccent,
      morphism: data.morphism,
      secondaryEffect: data.secondaryEffect,
      environment: data.environment,
      depthLevel: data.depthLevel,
      sidebarPosition: data.sidebarPosition,
      sidebarStyle: data.sidebarStyle,
      dashboardLayout: data.dashboardLayout,
      panelTransparency: data.panelTransparency,
      cornerRadius: data.cornerRadius,
      animationIntensity: data.animationIntensity,
      density: data.density,
      typography: data.typography,
      chatAppearance: data.chatAppearance,
      customInstructions: data.customInstructions,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudPreferences(uid: string, prefs: WorkspacePreferences): Promise<void> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/preferences/workspace`;
  try {
    await setDoc(doc(db, 'users', cleanUid, 'preferences', 'workspace'), {
      ownerId: cleanUid,
      colorSystem: prefs.colorSystem,
      themeMode: prefs.themeMode,
      customAccent: prefs.customAccent.slice(0, 16),
      morphism: prefs.morphism,
      ...(prefs.secondaryEffect ? { secondaryEffect: prefs.secondaryEffect } : {}),
      ...(prefs.environment ? { environment: prefs.environment } : {}),
      ...(prefs.depthLevel ? { depthLevel: prefs.depthLevel } : {}),
      sidebarPosition: prefs.sidebarPosition,
      sidebarStyle: prefs.sidebarStyle,
      dashboardLayout: prefs.dashboardLayout,
      panelTransparency: prefs.panelTransparency,
      cornerRadius: prefs.cornerRadius,
      animationIntensity: prefs.animationIntensity,
      density: prefs.density,
      typography: prefs.typography,
      chatAppearance: prefs.chatAppearance,
      customInstructions: prefs.customInstructions.slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudConversations(uid: string): Promise<Conversation[]> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', cleanUid, 'conversations'),
      where('ownerId', '==', cleanUid),
      orderBy('updatedAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    const items: Conversation[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const msgSnap = await getDocs(
        query(
          collection(db, 'users', cleanUid, 'conversations', d.id, 'messages'),
          where('ownerId', '==', cleanUid),
          orderBy('createdAt', 'asc'),
          limit(100),
        ),
      );
      const messages = msgSnap.docs.map((m) => {
        const md = m.data();
        return {
          id: m.id,
          role: md.role as 'user' | 'assistant',
          content: String(md.content ?? ''),
          model: md.model ? String(md.model) : undefined,
          provider: md.provider ? String(md.provider) : undefined,
          autoRouted: typeof md.autoRouted === 'boolean' ? md.autoRouted : undefined,
          routingReason: md.routingReason ? String(md.routingReason) : undefined,
          createdAt: md.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
        };
      });
      items.push({
        id: d.id,
        title: String(data.title ?? 'Conversation'),
        model: String(data.model ?? 'gemini-helium'),
        autoRoute: typeof data.autoRoute === 'boolean' ? data.autoRoute : undefined,
        capability: (data.capability ?? 'chat') as Conversation['capability'],
        preview: String(data.preview ?? ''),
        messageCount: Number(data.messageCount ?? messages.length),
        useMemory: Boolean(data.useMemory ?? true),
        toolsEnabled: typeof data.toolsEnabled === 'boolean' ? data.toolsEnabled : true,
        persona: (['precision', 'architect', 'creative', 'concise'].includes(data.persona)
          ? data.persona
          : 'precision') as Conversation['persona'],
        messages,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      });
    }
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudConversationMeta(uid: string, conv: Conversation): Promise<void> {
  const cleanUid = safeId(uid);
  const convId = safeId(conv.id);
  const path = `users/${cleanUid}/conversations/${convId}`;
  const ref = doc(db, 'users', cleanUid, 'conversations', convId);
  try {
    const snap = await getDoc(ref);
    const common = {
      title: conv.title.slice(0, 160),
      model: conv.model.slice(0, 80),
      autoRoute: Boolean(conv.autoRoute),
      capability: conv.capability.slice(0, 40),
      preview: conv.preview.slice(0, 320),
      messageCount: Math.min(5000, Math.max(0, conv.messages.length)),
      useMemory: conv.useMemory,
      toolsEnabled: conv.toolsEnabled !== false,
      persona: conv.persona ?? 'precision',
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: cleanUid,
        ...common,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, common);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function appendCloudMessage(
  uid: string,
  conversationId: string,
  message: {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    model?: string;
    provider?: string;
    autoRouted?: boolean;
    routingReason?: string;
  },
): Promise<void> {
  const cleanUid = safeId(uid);
  const convId = safeId(conversationId);
  const msgId = safeId(message.id);
  const path = `users/${cleanUid}/conversations/${convId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'users', cleanUid, 'conversations', convId, 'messages', msgId), {
      ownerId: cleanUid,
      role: message.role,
      content: message.content.slice(0, 32000),
      ...(message.model ? { model: message.model.slice(0, 80) } : {}),
      ...(message.provider ? { provider: message.provider.slice(0, 60) } : {}),
      ...(typeof message.autoRouted === 'boolean' ? { autoRouted: message.autoRouted } : {}),
      ...(message.routingReason ? { routingReason: message.routingReason.slice(0, 240) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudConversation(uid: string, conversationId: string): Promise<void> {
  const cleanUid = safeId(uid);
  const convId = safeId(conversationId);
  const path = `users/${cleanUid}/conversations/${convId}`;
  try {
    // Cascade-delete child messages before removing the parent conversation doc
    const msgSnap = await getDocs(
      query(
        collection(db, 'users', cleanUid, 'conversations', convId, 'messages'),
        where('ownerId', '==', cleanUid),
        limit(200),
      ),
    );
    await Promise.all(msgSnap.docs.map((m) => deleteDoc(m.ref)));
    await deleteDoc(doc(db, 'users', cleanUid, 'conversations', convId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCloudProjects(uid: string): Promise<WorkspaceProject[]> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/projects`;
  try {
    const q = query(
      collection(db, 'users', cleanUid, 'projects'),
      where('ownerId', '==', cleanUid),
      orderBy('updatedAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      let payload: Record<string, unknown> | undefined;
      if (typeof data.payloadJson === 'string' && data.payloadJson) {
        try {
          payload = JSON.parse(data.payloadJson);
        } catch {
          payload = undefined;
        }
      }
      return {
        id: d.id,
        title: String(data.title ?? 'Untitled Project'),
        type: data.type as WorkspaceProject['type'],
        description: String(data.description ?? ''),
        status: data.status as WorkspaceProject['status'],
        payload,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudProject(uid: string, project: WorkspaceProject): Promise<void> {
  const cleanUid = safeId(uid);
  const projId = safeId(project.id);
  const path = `users/${cleanUid}/projects/${projId}`;
  const ref = doc(db, 'users', cleanUid, 'projects', projId);
  try {
    const snap = await getDoc(ref);
    const payloadJson = project.payload ? JSON.stringify(project.payload).slice(0, 120000) : '';
    const common = {
      title: project.title.slice(0, 160),
      description: project.description.slice(0, 1000),
      status: project.status,
      payloadJson,
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: cleanUid,
        type: project.type,
        ...common,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, common);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudProject(uid: string, projectId: string): Promise<void> {
  const cleanUid = safeId(uid);
  const projId = safeId(projectId);
  const path = `users/${cleanUid}/projects/${projId}`;
  try {
    await deleteDoc(doc(db, 'users', cleanUid, 'projects', projId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCloudMemories(uid: string): Promise<MemoryItem[]> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/memories`;
  try {
    const q = query(
      collection(db, 'users', cleanUid, 'memories'),
      where('ownerId', '==', cleanUid),
      orderBy('updatedAt', 'desc'),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        category: data.category as MemoryItem['category'],
        scope: String(data.scope ?? 'Global'),
        content: String(data.content ?? ''),
        enabled: Boolean(data.enabled),
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudMemory(uid: string, item: MemoryItem): Promise<void> {
  const cleanUid = safeId(uid);
  const memId = safeId(item.id);
  const path = `users/${cleanUid}/memories/${memId}`;
  const ref = doc(db, 'users', cleanUid, 'memories', memId);
  try {
    const snap = await getDoc(ref);
    const common = {
      category: item.category,
      scope: item.scope.slice(0, 80),
      content: item.content.slice(0, 1200),
      enabled: item.enabled,
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: cleanUid,
        ...common,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, common);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudMemory(uid: string, memoryId: string): Promise<void> {
  const cleanUid = safeId(uid);
  const memId = safeId(memoryId);
  const path = `users/${cleanUid}/memories/${memId}`;
  try {
    await deleteDoc(doc(db, 'users', cleanUid, 'memories', memId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCloudInfinityState(uid: string): Promise<InfinityEngineState | null> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/infinity/current`;
  try {
    const snap = await getDoc(doc(db, 'users', cleanUid, 'infinity', 'current'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return sanitizeInfinityState({
      activePresetId: typeof data.activePresetId === 'string' ? data.activePresetId : 'cosmic-nebula',
      environment: data.environment && typeof data.environment === 'object' ? data.environment : undefined,
      interface: data.interface && typeof data.interface === 'object' ? data.interface : undefined,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudInfinityState(uid: string, state: InfinityEngineState): Promise<void> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/infinity/current`;
  try {
    await setDoc(doc(db, 'users', cleanUid, 'infinity', 'current'), {
      ownerId: cleanUid,
      activePresetId: state.activePresetId.slice(0, 64),
      environment: sanitizeEnvironmentState(state.environment),
      interface: sanitizeInterfaceState(state.interface),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudCustomPresets(uid: string): Promise<InfinityPreset[]> {
  const cleanUid = safeId(uid);
  const path = `users/${cleanUid}/presets`;
  try {
    const q = query(
      collection(db, 'users', cleanUid, 'presets'),
      where('ownerId', '==', cleanUid),
      orderBy('updatedAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? 'Custom Theme').slice(0, 48),
        tagline: String(data.tagline ?? 'Personal Preset').slice(0, 48),
        description: String(data.description ?? '').slice(0, 140),
        builtIn: false,
        basePresetId: typeof data.basePresetId === 'string' ? data.basePresetId : undefined,
        swatchA: String(data.swatchA ?? '#0e1b2f'),
        swatchB: String(data.swatchB ?? '#2d1c4d'),
        swatchAccent: String(data.swatchAccent ?? '#10b981'),
        environment: sanitizeEnvironmentState(data.environment),
        interface: sanitizeInterfaceState(data.interface),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudCustomPreset(uid: string, preset: InfinityPreset): Promise<void> {
  if (preset.builtIn) return;
  const cleanUid = safeId(uid);
  const presetId = safeId(preset.id);
  const path = `users/${cleanUid}/presets/${presetId}`;
  const ref = doc(db, 'users', cleanUid, 'presets', presetId);
  try {
    const snap = await getDoc(ref);
    const common = {
      name: preset.name.slice(0, 48),
      tagline: preset.tagline.slice(0, 48),
      description: preset.description.slice(0, 140),
      basePresetId: (preset.basePresetId ?? 'cosmic-nebula').slice(0, 64),
      swatchA: preset.swatchA.slice(0, 16),
      swatchB: preset.swatchB.slice(0, 16),
      swatchAccent: preset.swatchAccent.slice(0, 16),
      environment: sanitizeEnvironmentState(preset.environment),
      interface: sanitizeInterfaceState(preset.interface),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: cleanUid,
        ...common,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, common);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudCustomPreset(uid: string, presetId: string): Promise<void> {
  const cleanUid = safeId(uid);
  const cleanPresetId = safeId(presetId);
  const path = `users/${cleanUid}/presets/${cleanPresetId}`;
  try {
    await deleteDoc(doc(db, 'users', cleanUid, 'presets', cleanPresetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

