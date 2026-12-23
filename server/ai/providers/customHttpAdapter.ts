import type {
  AIProviderAdapter,
  NormalizedModelSpec,
  StreamChatRequest,
  UnifiedStreamEvent,
  UnifiedToolCall,
  UnifiedToolDescriptor,
  UnifiedToolResult,
} from '../types.ts';

function isAllowedEndpointUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    // Block cloud metadata endpoints to prevent SSRF
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const blocked = new Set([
      '169.254.169.254',
      '169.254.170.2',
      '100.100.100.200',
      'metadata.google.internal',
      'metadata',
      'fd00:ec2::254',
    ]);
    if (blocked.has(host) || host.startsWith('169.254.')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Optional server-side adapter for self-hosted or custom OpenAI-compatible
 * inference endpoints (for example vLLM, Ollama, or Arqon Nexus custom weights).
 * Reads CUSTOM_AI_BASE_URL and CUSTOM_AI_API_KEY exclusively from server env.
 */
export class CustomHttpAdapter implements AIProviderAdapter {
  readonly id = 'custom-http' as const;
  readonly label = 'Custom Endpoint';
  readonly kind = 'self-hosted-http' as const;
  readonly description = 'Server-side connector for self-hosted or custom OpenAI-compatible model endpoints (configured via CUSTOM_AI_BASE_URL).';

  private baseUrl: string;
  private apiKey: string;
  private modelName: string;
  private configured: boolean;

  constructor(env: { baseUrl?: string; apiKey?: string; modelName?: string }) {
    const cleaned = (env.baseUrl ?? '').trim().replace(/\/+$/, '');
    this.baseUrl = isAllowedEndpointUrl(cleaned) ? cleaned : '';
    this.apiKey = (env.apiKey ?? '').trim();
    this.modelName = (env.modelName ?? '').trim() || 'custom-model';
    this.configured = this.baseUrl.length > 0;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  listModels(): NormalizedModelSpec[] {
    return [
      {
        id: 'custom-endpoint',
        name: `Custom Endpoint (${this.configured ? this.modelName : 'Not configured'})`,
        provider: this.id,
        providerLabel: this.label,
        capability: 'Self-hosted or custom OpenAI-compatible streaming chat',
        tier: 'extended',
        status: this.configured ? 'ready' : 'unconfigured',
        supportsStreaming: true,
        supportsTools: false,
        supportsVision: false,
        supportsJsonSchema: false,
        description: 'Connect your own private inference server via server environment configuration.',
      },
    ];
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
        error: 'Custom endpoint is not configured on the server. Set CUSTOM_AI_BASE_URL in Settings > Secrets to connect your own model server.',
      });
      return;
    }

    const startMs = Date.now();
    emit({
      type: 'meta',
      provider: this.id,
      providerLabel: this.label,
      model: this.modelName,
      toolsEnabled: false,
    });

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        redirect: 'error',
        signal: req.signal,
        body: JSON.stringify({
          model: this.modelName,
          stream: true,
          messages: [
            ...(req.systemContext ? [{ role: 'system', content: req.systemContext }] : []),
            ...req.messages.slice(-16),
          ],
        }),
      });

      if (!response.ok || !response.body) {
        emit({
          type: 'error',
          status: response.status,
          error: `Custom endpoint returned HTTP ${response.status}. Verify endpoint availability and server credentials.`,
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
        model: this.modelName,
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
        error: 'Could not reach the configured custom AI endpoint.',
      });
    }
  }
}
