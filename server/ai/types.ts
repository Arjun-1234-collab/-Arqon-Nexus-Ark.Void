export type ProviderId =
  | 'ark-native'
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'custom-http';

export type ModelStatus = 'ready' | 'requires-paid-tier' | 'unconfigured';

export type TaskIntent =
  | 'chat'
  | 'reasoning'
  | 'coding'
  | 'vision'
  | 'document'
  | 'creative'
  | 'live';

export interface NormalizedModelSpec {
  id: string;
  name: string;
  provider: ProviderId;
  providerLabel: string;
  capability: string;
  tier: 'native' | 'standard' | 'extended';
  status: ModelStatus;
  supportsStreaming: boolean;
  supportsTools: boolean;
  supportsVision: boolean;
  supportsJsonSchema: boolean;
  isLiveMultimodal?: boolean;
  contextWindow?: string;
  recommendedFor?: TaskIntent[];
  billingNote?: string;
  requiredEnvVar?: string;
  description: string;
}

export interface ProviderStatusSummary {
  id: ProviderId;
  label: string;
  configured: boolean;
  enabled: boolean;
  isDefault: boolean;
  kind: 'from-scratch-local' | 'cloud-adapter' | 'self-hosted-http';
  requiredEnvVar?: string;
  billingNote?: string;
  description: string;
  requestCount?: number;
  errorCount?: number;
  lastLatencyMs?: number | null;
  lastTestedAt?: string | null;
}

export interface ProviderTestResult {
  provider: ProviderId;
  ok: boolean;
  status: 'connected' | 'unconfigured' | 'error';
  message: string;
  latencyMs: number;
  discoveredModels?: string[];
  testedAt: string;
}

export interface UnifiedAttachment {
  name: string;
  mimeType: string;
  dataUrl?: string;
  textExcerpt?: string;
}

export interface UnifiedMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface UnifiedToolDescriptor {
  name: string;
  label: string;
  description: string;
  category: 'math' | 'theme' | 'utility' | 'planning' | 'system';
  parameters: {
    type: 'object';
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required: string[];
  };
}

export interface UnifiedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface UnifiedToolResult {
  callId: string;
  name: string;
  ok: boolean;
  result: Record<string, unknown>;
}

export type UnifiedStreamEvent =
  | {
      type: 'meta';
      provider: ProviderId;
      providerLabel: string;
      model: string;
      toolsEnabled: boolean;
      autoRouted?: boolean;
      routingReason?: string;
    }
  | { type: 'delta'; text: string }
  | { type: 'tool_call'; call: UnifiedToolCall }
  | { type: 'tool_result'; result: UnifiedToolResult }
  | {
      type: 'done';
      provider: ProviderId;
      model: string;
      durationMs: number;
      toolCalls: number;
      autoRouted?: boolean;
      routingReason?: string;
    }
  | { type: 'error'; error: string; status?: number };

export interface StreamChatRequest {
  model: string;
  autoRoute?: boolean;
  messages: UnifiedMessage[];
  systemContext?: string;
  persona?: 'precision' | 'architect' | 'creative' | 'concise';
  attachments?: UnifiedAttachment[];
  toolsEnabled?: boolean;
  signal?: AbortSignal;
}

export interface GenerateTextRequest {
  model?: string;
  prompt: string;
  systemInstruction?: string;
  useWebSearch?: boolean;
}

export interface GenerateTextResponse {
  text: string;
  model: string;
  provider: ProviderId;
  sources: Array<{ title?: string; url: string }>;
}

export interface GenerateJsonRequest {
  model?: string;
  prompt: string;
  systemInstruction?: string;
  schema: Record<string, unknown>;
}

export interface AIProviderAdapter {
  readonly id: ProviderId;
  readonly label: string;
  readonly kind: 'from-scratch-local' | 'cloud-adapter' | 'self-hosted-http';
  readonly description: string;
  readonly requiredEnvVar?: string;
  readonly billingNote?: string;
  isConfigured(): boolean;
  listModels(): NormalizedModelSpec[];
  testConnection?(): Promise<ProviderTestResult>;
  streamChat(
    req: StreamChatRequest,
    tools: UnifiedToolDescriptor[],
    executeTool: (call: UnifiedToolCall) => Promise<UnifiedToolResult>,
    emit: (event: UnifiedStreamEvent) => void,
  ): Promise<void>;
  generateText?(req: GenerateTextRequest): Promise<GenerateTextResponse>;
  generateJson?<T = Record<string, unknown>>(req: GenerateJsonRequest): Promise<T>;
}
