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
 * Honest server-side Anthropic Claude adapter.
 * Reads ANTHROPIC_API_KEY exclusively from server environment variables.
 * Never fabricates responses or availability when unconfigured.
 */
export class AnthropicAdapter implements AIProviderAdapter {
  readonly id = 'anthropic' as const;
  readonly label = 'Anthropic Claude';
  readonly kind = 'cloud-adapter' as const;
  readonly requiredEnvVar = 'ANTHROPIC_API_KEY';
  readonly billingNote = 'Paid API usage (Anthropic Console billing required).';
  readonly description = 'Server-side Anthropic Messages API connector for Claude Sonnet, Opus, and Haiku models.';

  private apiKey: string;
  private baseUrl: string;
  private configured: boolean;

  constructor(env: { apiKey?: string; baseUrl?: string }) {
    this.apiKey = (env.apiKey ?? '').trim();
    this.baseUrl = (env.baseUrl ?? 'https://api.anthropic.com/v1').trim().replace(/\/+$/, '');
    this.configured = this.apiKey.length > 0;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  listModels(): NormalizedModelSpec[] {
    const status = this.configured ? 'ready' : 'unconfigured';
    return [
      {
        id: 'claude-sonnet-4-20250514',
        name: 'Claude Sonnet 4',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Coding, careful reasoning, analysis, vision & long context',
        tier: 'standard',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: true,
        supportsJsonSchema: false,
        contextWindow: '200K tokens',
        recommendedFor: ['coding', 'reasoning', 'document', 'vision'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Connected via ANTHROPIC_API_KEY for balanced deep intelligence.'
          : 'Requires ANTHROPIC_API_KEY in Settings > Secrets.',
      },
      {
        id: 'claude-opus-4-20250514',
        name: 'Claude Opus 4',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Deep architecture, complex multi-step engineering & research',
        tier: 'extended',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: true,
        supportsJsonSchema: false,
        contextWindow: '200K tokens',
        recommendedFor: ['reasoning', 'coding'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Highest-depth Anthropic reasoning model via ANTHROPIC_API_KEY.'
          : 'Requires ANTHROPIC_API_KEY in Settings > Secrets.',
      },
      {
        id: 'claude-3-5-haiku-20241022',
        name: 'Claude 3.5 Haiku',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Fast, attentive everyday conversation & summaries',
        tier: 'standard',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: false,
        supportsJsonSchema: false,
        contextWindow: '200K tokens',
        recommendedFor: ['chat', 'creative'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Low-latency Claude model via ANTHROPIC_API_KEY.'
          : 'Requires ANTHROPIC_API_KEY in Settings > Secrets.',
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
        message: 'ANTHROPIC_API_KEY is not configured in server secrets.',
        latencyMs: 0,
        testedAt,
      };
    }
    try {
      const res = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: {
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: AbortSignal.timeout(10_000),
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return {
          provider: this.id,
          ok: false,
          status: 'error',
          message: `Anthropic API returned HTTP ${res.status}. Verify ANTHROPIC_API_KEY.`,
          latencyMs,
          testedAt,
        };
      }
      const data = (await res.json()) as { data?: Array<{ id: string }> };
      const models = (data.data ?? []).map((m) => m.id).slice(0, 20);
      return {
        provider: this.id,
        ok: true,
        status: 'connected',
        message: `Connected (${models.length} models discovered).`,
        latencyMs,
        discoveredModels: models,
        testedAt,
      };
    } catch {
      return {
        provider: this.id,
        ok: false,
        status: 'error',
        message: 'Could not reach Anthropic API (network error or timeout).',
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
        error: `${req.model} requires ANTHROPIC_API_KEY on the server. Add ANTHROPIC_API_KEY in Settings > Secrets to enable Anthropic Claude.`,
      });
      return;
    }

    const startMs = Date.now();
    emit({
      type: 'meta',
      provider: this.id,
      providerLabel: this.label,
      model: req.model,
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

    const anthropicMessages = recentMessages.map((msg, idx) => {
      const isLastUser = idx === recentMessages.length - 1 && msg.role === 'user';
      if (!isLastUser || !req.attachments?.length) {
        return { role: msg.role, content: msg.content };
      }
      const blocks: Array<Record<string, unknown>> = [];
      for (const att of req.attachments) {
        if (att.dataUrl && att.mimeType.startsWith('image/')) {
          const match = att.dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
          if (match) {
            blocks.push({
              type: 'image',
              source: { type: 'base64', media_type: match[1], data: match[2] },
            });
          }
        } else if (att.textExcerpt) {
          blocks.push({ type: 'text', text: `Attached document (${att.name}):\n${att.textExcerpt}` });
        }
      }
      blocks.push({ type: 'text', text: msg.content });
      return { role: msg.role, content: blocks };
    });

    try {
      const timeoutSignal = AbortSignal.timeout(90_000);
      const signal = req.signal ? AbortSignal.any([req.signal, timeoutSignal]) : timeoutSignal;
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal,
        body: JSON.stringify({
          model: req.model,
          max_tokens: 4096,
          stream: true,
          system: systemPrompt,
          messages: anthropicMessages,
        }),
      });

      if (!response.ok || !response.body) {
        emit({
          type: 'error',
          status: response.status,
          error:
            response.status === 429
              ? 'Anthropic rate limit reached. Retry shortly.'
              : `Anthropic API returned HTTP ${response.status} for ${req.model}.`,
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
          if (!payload) continue;
          try {
            const parsed = JSON.parse(payload) as {
              type?: string;
              delta?: { type?: string; text?: string };
            };
            if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
              emit({ type: 'delta', text: parsed.delta.text });
            }
          } catch {
            // Skip malformed SSE line
          }
        }
      }

      emit({
        type: 'done',
        provider: this.id,
        model: req.model,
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
        error: 'Could not reach Anthropic API or request timed out.',
      });
    }
  }
}
