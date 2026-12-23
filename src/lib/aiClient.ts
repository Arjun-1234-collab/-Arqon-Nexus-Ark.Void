import type {
  AgentStep,
  AgentStepStatus,
  ChatAttachment,
  ChatPersona,
  Citation,
  DevApplicationPlan,
  MediaJobStatus,
  ServerCapabilities,
  VideoScene,
} from '../types/arkvoid';

export async function fetchServerCapabilities(): Promise<ServerCapabilities> {
  const res = await fetch('/api/capabilities');
  if (!res.ok) {
    throw new Error('Could not load workspace capabilities.');
  }
  return res.json();
}

export interface ChatStreamCallbacks {
  onMeta?: (meta: {
    provider: string;
    providerLabel: string;
    model: string;
    toolsEnabled: boolean;
    autoRouted?: boolean;
    routingReason?: string;
  }) => void;
  onDelta: (text: string) => void;
  onToolCall?: (call: { id: string; name: string; arguments: Record<string, unknown> }) => void;
  onToolResult?: (result: { callId: string; name: string; ok: boolean; result: Record<string, unknown> }) => void;
  onDone?: (meta: {
    provider: string;
    model: string;
    durationMs: number;
    toolCalls: number;
    autoRouted?: boolean;
    routingReason?: string;
  }) => void;
}

export async function streamAiChat(params: {
  model: string;
  autoRoute?: boolean;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  systemContext?: string;
  persona?: ChatPersona;
  toolsEnabled?: boolean;
  attachments?: ChatAttachment[];
  onMeta?: ChatStreamCallbacks['onMeta'];
  onDelta: ChatStreamCallbacks['onDelta'];
  onToolCall?: ChatStreamCallbacks['onToolCall'];
  onToolResult?: ChatStreamCallbacks['onToolResult'];
  onDone?: ChatStreamCallbacks['onDone'];
  signal?: AbortSignal;
}): Promise<void> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      model: params.model,
      autoRoute: params.autoRoute ?? false,
      messages: params.messages,
      systemContext: params.systemContext,
      persona: params.persona,
      toolsEnabled: params.toolsEnabled ?? true,
      attachments: params.attachments?.map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        dataUrl: a.dataUrl,
        textExcerpt: a.textExcerpt,
      })),
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Chat request failed.' }));
    throw new Error(err.error || 'Chat request failed.');
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body is unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(jsonStr) as Record<string, unknown>;
      } catch {
        continue;
      }
      if (event.type === 'meta' && params.onMeta) {
        params.onMeta({
          provider: String(event.provider || ''),
          providerLabel: String(event.providerLabel || ''),
          model: String(event.model || ''),
          toolsEnabled: Boolean(event.toolsEnabled),
          autoRouted: Boolean(event.autoRouted),
          routingReason: typeof event.routingReason === 'string' ? event.routingReason : undefined,
        });
      } else if (event.type === 'delta' && typeof event.text === 'string') {
        params.onDelta(event.text);
      } else if (event.type === 'tool_call' && event.call && params.onToolCall) {
        params.onToolCall(event.call as { id: string; name: string; arguments: Record<string, unknown> });
      } else if (event.type === 'tool_result' && event.result && params.onToolResult) {
        params.onToolResult(
          event.result as { callId: string; name: string; ok: boolean; result: Record<string, unknown> },
        );
      } else if (event.type === 'done' && params.onDone) {
        params.onDone({
          provider: String(event.provider || ''),
          model: String(event.model || ''),
          durationMs: Number(event.durationMs || 0),
          toolCalls: Number(event.toolCalls || 0),
          autoRouted: Boolean(event.autoRouted),
          routingReason: typeof event.routingReason === 'string' ? event.routingReason : undefined,
        });
      } else if (event.type === 'error') {
        throw new Error(String(event.error || 'Streaming error occurred.'));
      }
    }
  }
}

export async function runResearchQuery(params: {
  query: string;
  mode: 'web' | 'document' | 'compare';
  documentText?: string;
}): Promise<{ text: string; sources: Citation[]; model: string }> {
  const res = await fetch('/api/ai/research', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Research request failed.');
  }
  return data;
}

export async function generateVideoPlan(params: {
  brief: string;
  targetMinutes: number;
  aspectRatio: '16:9' | '9:16';
}): Promise<{
  title: string;
  logline: string;
  scriptSummary: string;
  scenes: Array<Omit<VideoScene, 'id' | 'status'>>;
}> {
  const res = await fetch('/api/ai/video-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate video blueprint.');
  }
  return data;
}

export async function generateAudioPlan(params: {
  prompt: string;
  genre: string;
  mood: string;
  durationSec: number;
}): Promise<{
  title: string;
  bpm: number;
  keySignature: string;
  conceptSummary: string;
  instruments: string[];
  sections: Array<{ name: string; timeRange: string; description: string }>;
  lyriaPrompt: string;
}> {
  const res = await fetch('/api/ai/audio-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate audio arrangement.');
  }
  return data;
}

export async function generateDevOutput(params: {
  prompt: string;
  mode: 'app' | 'explain' | 'debug' | 'refactor' | 'schema';
  existingCode?: string;
}): Promise<{
  title: string;
  summary: string;
  architectureNotes: string[];
  html: string;
}> {
  const res = await fetch('/api/ai/dev-generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate development output.');
  }
  return data;
}

export async function generateAgentPlan(goal: string): Promise<{
  summary: string;
  steps: Array<Omit<AgentStep, 'id' | 'status'>>;
}> {
  const res = await fetch('/api/ai/agent-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not create agent workflow plan.');
  }
  return data;
}

export async function checkImageGenerationStatus(
  prompt: string,
  aspectRatio: '1:1' | '16:9' | '4:3' | '3:4' | '9:16',
): Promise<{ requiresPaidTier: boolean; model: string; message: string }> {
  const res = await fetch('/api/ai/image-status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, aspectRatio }),
  });
  const data = await res.json();
  return {
    requiresPaidTier: Boolean(data.requiresPaidTier),
    model: data.model || 'gemini-3.1-flash-lite-image',
    message: data.message || data.error || 'Image generation requires a billing-enabled media model.',
  };
}

export async function startMusicGeneration(params: {
  prompt: string;
  genre: string;
  mood: string;
  instruments: string[];
  durationSec: number;
  mode: 'instrumental' | 'vocal';
  outputFormat: 'mp3' | 'wav';
  lyricsHint?: string;
}): Promise<MediaJobStatus> {
  const res = await fetch('/api/ai/music/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok && res.status !== 402) {
    throw new Error(data.error || 'Could not start audio generation.');
  }
  return data as MediaJobStatus;
}

export async function startVideoGeneration(params: {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  resolution: '360p' | '720p' | '1080p';
}): Promise<MediaJobStatus> {
  const res = await fetch('/api/ai/video/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok && res.status !== 402) {
    throw new Error(data.error || 'Could not start video clip rendering.');
  }
  return data as MediaJobStatus;
}

export async function pollMediaJob(jobId: string): Promise<MediaJobStatus> {
  const res = await fetch(`/api/ai/jobs/${encodeURIComponent(jobId)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not read job status.');
  }
  return data as MediaJobStatus;
}

export async function generateDevPlan(params: {
  prompt: string;
  existingSummary?: string;
}): Promise<DevApplicationPlan> {
  const res = await fetch('/api/ai/dev-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate application plan.');
  }
  return data as DevApplicationPlan;
}

export async function executeAgentStep(params: {
  goal: string;
  stepTitle: string;
  stepDescription: string;
  tool: string;
  approved: boolean;
  requiresApproval: boolean;
  priorContext?: string;
}): Promise<{
  status: AgentStepStatus;
  output: string;
  evidence?: string;
  durationMs?: number;
}> {
  const res = await fetch('/api/ai/agents/execute-step', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok && res.status !== 409) {
    throw new Error(data.output || data.error || 'Agent step execution failed.');
  }
  return data;
}

export async function testAiProvider(provider: string): Promise<{
  provider: string;
  ok: boolean;
  status: 'ready' | 'unconfigured' | 'disabled' | 'error';
  message: string;
  latencyMs?: number;
  testedAt: string;
}> {
  const res = await fetch('/api/ai/providers/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider }),
  });
  const data = await res.json();
  return {
    provider: String(data.provider || provider),
    ok: Boolean(data.ok),
    status: data.status || (data.ok ? 'ready' : 'error'),
    message: String(data.message || data.error || 'Connection test finished.'),
    latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
    testedAt: String(data.testedAt || new Date().toISOString()),
  };
}

export async function toggleAiProvider(provider: string, enabled: boolean): Promise<{ ok: boolean }> {
  const res = await fetch('/api/ai/providers/toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, enabled }),
  });
  const data = await res.json().catch(() => ({ ok: false }));
  if (!res.ok) {
    throw new Error(data.error || 'Could not update provider status.');
  }
  return { ok: true };
}

export async function streamVisionTurn(params: {
  mode: 'live' | 'screen';
  prompt: string;
  frameDataUrl: string;
  model?: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  systemContext?: string;
  signal?: AbortSignal;
  onMeta?: (meta: { provider: string; providerLabel: string; model: string }) => void;
  onDelta: (text: string) => void;
  onDone?: (meta: { provider: string; model: string; durationMs: number }) => void;
}): Promise<void> {
  const res = await fetch('/api/ai/vision-turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      mode: params.mode,
      prompt: params.prompt,
      frameDataUrl: params.frameDataUrl,
      model: params.model,
      messages: params.messages ?? [],
      systemContext: params.systemContext,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Vision request failed.' }));
    throw new Error(err.error || 'Vision request failed.');
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body is unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(jsonStr) as Record<string, unknown>;
      } catch {
        continue;
      }
      if (event.type === 'meta' && params.onMeta) {
        params.onMeta({
          provider: String(event.provider || ''),
          providerLabel: String(event.providerLabel || ''),
          model: String(event.model || ''),
        });
      } else if (event.type === 'delta' && typeof event.text === 'string') {
        params.onDelta(event.text);
      } else if (event.type === 'done' && params.onDone) {
        params.onDone({
          provider: String(event.provider || ''),
          model: String(event.model || ''),
          durationMs: Number(event.durationMs || 0),
        });
      } else if (event.type === 'error') {
        throw new Error(String(event.error || 'Vision stream error.'));
      }
    }
  }
}

export interface CollaborationResult {
  ok: boolean;
  status: number;
  configuredCount: number;
  missingProviders: string[];
  responses: Array<{
    provider: string;
    providerLabel: string;
    model: string;
    text: string;
    durationMs: number;
    error?: string;
  }>;
  error?: string;
}

export async function runMultiModelCollaboration(params: {
  prompt: string;
  systemContext?: string;
  persona?: ChatPersona;
}): Promise<CollaborationResult> {
  const res = await fetch('/api/ai/collaborate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<CollaborationResult>;
  return {
    ok: Boolean(data.ok),
    status: res.status,
    configuredCount: Number(data.configuredCount ?? 0),
    missingProviders: Array.isArray(data.missingProviders) ? data.missingProviders : [],
    responses: Array.isArray(data.responses) ? data.responses : [],
    error: typeof data.error === 'string' ? data.error : undefined,
  };
}

