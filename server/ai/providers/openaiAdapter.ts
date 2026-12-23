import { buildHumanUnderstandingPrompt, compactConversationHistory, classifyTaskIntent } from '../intelligence.ts';
import type {
  AIProviderAdapter,
  NormalizedModelSpec,
  ProviderTestResult,
  StreamChatRequest,
  UnifiedStreamEvent,
  UnifiedToolCall,
  UnifiedToolDescriptor,
  UnifiedToolResult,
} from '../types.ts';

/**
 * Honest server-side OpenAI adapter exposing verified GPT / reasoning models
 * alongside the custom registered `gpt-6 astra` slot.
 * Reads OPENAI_API_KEY exclusively from server environment variables.
 */
export class OpenAIAdapter implements AIProviderAdapter {
  readonly id = 'openai' as const;
  readonly label = 'OpenAI';
  readonly kind = 'cloud-adapter' as const;
  readonly requiredEnvVar = 'OPENAI_API_KEY';
  readonly billingNote = 'Usage-based API billing (OpenAI Platform credits required).';
  readonly description = 'Server-side OpenAI connector for GPT-4o, GPT-4o mini, o3-mini, and GPT-6 Astra.';

  private apiKey: string;
  private baseUrl: string;
  private configured: boolean;

  constructor(env: { apiKey?: string; baseUrl?: string }) {
    this.apiKey = (env.apiKey ?? '').trim();
    this.baseUrl = (env.baseUrl ?? 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
    this.configured = this.apiKey.length > 0;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  listModels(): NormalizedModelSpec[] {
    const status = this.configured ? 'ready' : 'unconfigured';
    return [
      {
        id: 'gpt-6-astra',
        name: 'gpt-6 astra',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Registered flagship slot for reasoning, architecture & synthesis',
        tier: 'standard',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: true,
        supportsJsonSchema: false,
        contextWindow: 'Custom endpoint',
        recommendedFor: ['reasoning', 'coding'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Connected via server-side OPENAI_API_KEY.'
          : 'Requires OPENAI_API_KEY in Settings > Secrets.',
      },
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Multimodal chat, vision, screen/camera understanding & coding',
        tier: 'standard',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: true,
        supportsJsonSchema: true,
        contextWindow: '128K tokens',
        recommendedFor: ['vision', 'coding', 'creative', 'chat'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Multimodal flagship model connected via OPENAI_API_KEY.'
          : 'Requires OPENAI_API_KEY in Settings > Secrets.',
      },
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o mini',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Fast everyday conversation, vision & quick summaries',
        tier: 'standard',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: true,
        supportsJsonSchema: true,
        contextWindow: '128K tokens',
        recommendedFor: ['chat', 'vision'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Efficient OpenAI model connected via OPENAI_API_KEY.'
          : 'Requires OPENAI_API_KEY in Settings > Secrets.',
      },
      {
        id: 'o3-mini',
        name: 'o3-mini',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Dedicated STEM, math, code & structured reasoning',
        tier: 'extended',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: false,
        supportsJsonSchema: false,
        contextWindow: '200K tokens',
        recommendedFor: ['reasoning', 'coding'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Reasoning model connected via OPENAI_API_KEY.'
          : 'Requires OPENAI_API_KEY in Settings > Secrets.',
      },
    ];
  }

  async testConnection(): Promise<ProviderTestResult> {
    const start = Date.now();
    const testedAt = new Date().toISOString();
    if (!this.configured) {
      return {
        provider: this.id,
        ok: false,
        status: 'unconfigured',
        message: 'OPENAI_API_KEY is not configured in server secrets.',
        latencyMs: 0,
        testedAt,
      };
    }
    try {
      const res = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return {
          provider: this.id,
          ok: false,
          status: 'error',
          message: `OpenAI API returned HTTP ${res.status}. Verify OPENAI_API_KEY.`,
          latencyMs,
          testedAt,
        };
      }
      const data = (await res.json()) as { data?: Array<{ id: string }> };
      const models = (data.data ?? []).map((m) => m.id).filter((id) => /^(gpt-|o1|o3|o4)/i.test(id)).slice(0, 25);
      return {
        provider: this.id,
        ok: true,
        status: 'connected',
        message: `Connected (${models.length} GPT/o-series models discovered).`,
        latencyMs,
        discoveredModels: models,
        testedAt,
      };
    } catch {
      return {
        provider: this.id,
        ok: false,
        status: 'error',
        message: 'Could not reach OpenAI API (network error or timeout).',
        latencyMs: Date.now() - start,
        testedAt,
      };
    }
  }

  async streamChat(
    req: StreamChatRequest,
    _tools: UnifiedToolDescriptor[],
    _executeTool: (call: UnifiedToolCall) => Promise<UnifiedToolResult>,
    emit: (event: UnifiedStreamEvent) => void,
  ): Promise<void> {
    if (!this.configured) {
      emit({
        type: 'error',
        status: 503,
        error: `${req.model || 'gpt-6 astra'} requires OPENAI_API_KEY on the server. Add OPENAI_API_KEY in Settings > Secrets to enable OpenAI models.`,
      });
      return;
    }

    const modelId = req.model || 'gpt-4o';
    const startMs = Date.now();
    emit({
      type: 'meta',
      provider: this.id,
      providerLabel: this.label,
      model: modelId,
      toolsEnabled: false,
    });

    const latestUserText = [...req.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const intent = classifyTaskIntent(latestUserText, req.attachments);
    const { earlierSummary, recentMessages } = compactConversationHistory(req.messages, 16);
    const systemPrompt = buildHumanUnderstandingPrompt({
      persona: req.persona,
      toolsEnabled: false,
      systemContext: req.systemContext,
      earlierSummary,
      intent,
    });

    const outboundMessages = recentMessages.map((msg, idx) => {
      const isLastUser = idx === recentMessages.length - 1 && msg.role === 'user';
      if (!isLastUser || !req.attachments?.length) {
        return { role: msg.role, content: msg.content };
      }
      const parts: Array<Record<string, unknown>> = [];
      for (const att of req.attachments) {
        if (att.dataUrl && att.mimeType.startsWith('image/')) {
          parts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
        } else if (att.textExcerpt) {
          parts.push({ type: 'text', text: `Attached document (${att.name}):\n${att.textExcerpt}` });
        }
      }
      parts.push({ type: 'text', text: msg.content });
      return { role: msg.role, content: parts };
    });

    try {
      const timeoutSignal = AbortSignal.timeout(90_000);
      const signal = req.signal ? AbortSignal.any([req.signal, timeoutSignal]) : timeoutSignal;
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal,
        body: JSON.stringify({
          model: modelId,
          stream: true,
          messages: [{ role: 'system', content: systemPrompt }, ...outboundMessages],
        }),
      });

      if (!response.ok || !response.body) {
        emit({
          type: 'error',
          status: response.status,
          error:
            response.status === 429
              ? 'OpenAI rate limit reached. Retry shortly.'
              : `OpenAI API returned HTTP ${response.status} for ${modelId}. Verify OPENAI_API_KEY and model access.`,
        });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const text = parsed.choices?.[0]?.delta?.content;
            if (text) emit({ type: 'delta', text });
          } catch {
            // Skip malformed SSE frame
          }
        }
      }

      emit({
        type: 'done',
        provider: this.id,
        model: modelId,
        durationMs: Date.now() - startMs,
        toolCalls: 0,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        emit({ type: 'error', status: 499, error: 'Stream stopped by user.' });
        return;
      }
      emit({
        type: 'error',
        status: 502,
        error: `Could not reach OpenAI endpoint for ${modelId}.`,
      });
    }
  }
}
