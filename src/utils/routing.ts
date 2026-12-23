import type { CapabilityId, ScreenId, VideoScene } from '../types/arkvoid';

export interface RouteDecision {
  screen: ScreenId;
  capability: CapabilityId;
  reason: string;
}

/**
 * Deterministic client-side task router for the central ARK.VOID prompt box.
 * Directs prompts cleanly to the matching workspace capability without fake latency.
 */
export function routePromptToCapability(rawPrompt: string): RouteDecision {
  const text = rawPrompt.trim().toLowerCase();

  if (
    /\b(video|film|documentary|storyboard|scene|trailer|movie|short film|youtube)\b/.test(text)
  ) {
    return {
      screen: 'video',
      capability: 'video',
      reason: 'Multi-scene video production pipeline',
    };
  }

  if (
    /\b(music|song|track|beat|melody|soundtrack|audio|sound effect|sfx|ambient|compose|podcast|transcribe)\b/.test(text)
  ) {
    return {
      screen: 'audio',
      capability: 'audio',
      reason: 'Music & audio production studio',
    };
  }

  if (
    /\b(generate image|create an image|draw |illustration|poster|logo|concept art|photo edit|render image)\b/.test(text)
  ) {
    return {
      screen: 'creative',
      capability: 'creative',
      reason: 'Creative generation studio',
    };
  }

  if (
    /\b(build|create app|dashboard|website|react|typescript|code|debug|refactor|api|database|sql|html|css|component|fix bug)\b/.test(text)
  ) {
    return {
      screen: 'dev',
      capability: 'dev',
      reason: 'Application development workspace',
    };
  }

  if (
    /\b(research|search|sources|citations|latest|compare|analyse pdf|analyze pdf|document|study|paper|news|2025|2026)\b/.test(text)
  ) {
    return {
      screen: 'research',
      capability: 'research',
      reason: 'Web research & document analysis',
    };
  }

  if (
    /\b(agent|workflow|automate|multi-step|launch plan|checklist|pipeline|approve|schedule task)\b/.test(text)
  ) {
    return {
      screen: 'agents',
      capability: 'agents',
      reason: 'Autonomous agent workflow planner',
    };
  }

  return {
    screen: 'chat',
    capability: 'chat',
    reason: 'Intelligent conversational AI',
  };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function sumSceneDurations(scenes: Array<Pick<VideoScene, 'durationSec'>>): number {
  return scenes.reduce((acc, s) => acc + Math.max(0, Number(s.durationSec) || 0), 0);
}

export function clampVideoTargetMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 5;
  return Math.min(10, Math.max(1, Math.round(minutes)));
}

export function truncateTitle(text: string, maxLength = 52): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New conversation';
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function buildConversationMarkdown(
  title: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string; createdAt: string }>,
): string {
  const lines = [`# ${title}`, ''];
  for (const m of messages) {
    lines.push(`## ${m.role === 'user' ? 'User' : 'ARK.VOID'} · ${m.createdAt}`);
    lines.push('');
    lines.push(m.content);
    lines.push('');
  }
  return lines.join('\n');
}

export function safeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
