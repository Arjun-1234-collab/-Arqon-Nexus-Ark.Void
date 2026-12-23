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
 * Honest server-side DeepSeek adapter.
 * Reads DEEPSEEK_API_KEY exclusively from server environment variables.
 * Uses DeepSeek's official OpenAI-compatible API endpoint.
 */
export class DeepSeekAdapter implements AIProviderAdapter {
  readonly id = 'deepseek' as const;
  readonly label = 'DeepSeek';
  readonly kind = 'cloud-adapter' as const;
  readonly requiredEnvVar = 'DEEPSEEK_API_KEY';
  readonly billingNote = 'Usage-based API billing via DeepSeek Platform.';
  readonly description = 'Server-side DeepSeek connector for deepseek-chat and deepseek-reasoner.';

  private apiKey: string;
  private baseUrl: string;
  private configured: boolean;

  constructor(env: { apiKey?: string; baseUrl?: string }) {
    this.apiKey = (env.apiKey ?? '').trim();
    this.baseUrl = (env.baseUrl ?? 'https://api.deepseek.com/v1').trim().replace(/\/+$/, '');
    this.configured = this.apiKey.length > 0;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  listModels(): NormalizedModelSpec[] {
    const status = this.configured ? 'ready' : 'unconfigured';
    return [
      {
        id: 'deepseek-chat',
        name: 'DeepSeek Chat',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Fast general intelligence, coding & structured writing',
        tier: 'standard',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: false,
        supportsJsonSchema: false,
        contextWindow: '64K tokens',
        recommendedFor: ['chat', 'coding'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Connected via DEEPSEEK_API_KEY.'
          : 'Requires DEEPSEEK_API_KEY in Settings > Secrets.',
      },
      {
        id: 'deepseek-reasoner',
        name: 'DeepSeek Reasoner',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Multi-step reasoning, math, debugging & architecture analysis',
        tier: 'extended',
        status,
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: false,
        supportsJsonSchema: false,
        contextWindow: '64K tokens',
        recommendedFor: ['reasoning', 'coding'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: this.billingNote,
        description: this.configured
          ? 'Deep reasoning engine connected via DEEPSEEK_API_KEY.'
          : 'Requires DEEPSEEK_API_KEY in Settings > Secrets.',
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
        message: 'DEEPSEEK_API_KEY is not configured in server secrets.',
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
          message: `DeepSeek API returned HTTP ${res.status}. Verify DEEPSEEK_API_KEY.`,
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
        message: 'Could not reach DeepSeek API (network error or timeout).',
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
        error: `${req.model} requires DEEPSEEK_API_KEY on the server. Add DEEPSEEK_API_KEY in Settings > Secrets to enable DeepSeek.`,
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

    const docContext = (req.attachments ?? [])
      .filter((a) => a.textExcerpt)
      .map((a) => `Attached document (${a.name}):\n${a.textExcerpt}`)
      .join('\n\n');

    const outbound = recentMessages.map((m, idx) =>
      idx === recentMessages.length - 1 && m.role === 'user' && docContext
        ? { role: m.role, content: `${docContext}\n\n${m.content}` }
        : { role: m.role, content: m.content },
    );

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
          model: req.model,
          stream: true,
          messages: [{ role: 'system', content: systemPrompt }, ...outbound],
        }),
      });

      if (!response.ok || !response.body) {
        emit({
          type: 'error',
          status: response.status,
          error:
            response.status === 429
              ? 'DeepSeek rate limit reached. Retry shortly.'
              : `DeepSeek API returned HTTP ${response.status} for ${req.model}.`,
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
              choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>;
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
        error: 'Could not reach DeepSeek API or request timed out.',
      });
    }
  }
}
