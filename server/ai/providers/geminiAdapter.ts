import { GoogleGenAI } from '@google/genai';
import {
  buildHumanUnderstandingPrompt,
  classifyTaskIntent,
  compactConversationHistory,
} from '../intelligence.ts';
import type {
  AIProviderAdapter,
  GenerateJsonRequest,
  GenerateTextRequest,
  GenerateTextResponse,
  NormalizedModelSpec,
  ProviderTestResult,
  StreamChatRequest,
  UnifiedStreamEvent,
  UnifiedToolCall,
  UnifiedToolDescriptor,
  UnifiedToolResult,
} from '../types.ts';

const MAX_TOOL_ROUNDS = 3;

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : 'Unexpected upstream error.';
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message: 'The server AI key is missing or unauthorized. Check Settings > Secrets to verify your configured key.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: 'AI quota reached for this tier. Retry shortly or upgrade your API key in Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: 'The requested model endpoint is unavailable in this environment.',
    };
  }
  return {
    status: 500,
    message: 'Unable to complete the AI request right now. Please try again.',
  };
}

export class GeminiAdapter implements AIProviderAdapter {
  readonly id = 'gemini' as const;
  readonly label = 'Google Gemini';
  readonly kind = 'cloud-adapter' as const;
  readonly requiredEnvVar = 'GEMINI_API_KEY (or GOOGLE_API_KEY)';
  readonly billingNote = 'Free tier available for standard Flash models; billing required for Pro/Media/Live extended tiers.';
  readonly description = 'Server-side @google/genai adapter supporting streaming, structured tool calling, vision, web grounding, and JSON schemas.';

  private client: GoogleGenAI | null;
  private configured: boolean;

  constructor(apiKey?: string) {
    const trimmed = apiKey?.trim() ?? '';
    this.configured = trimmed.length > 0;
    this.client = this.configured
      ? new GoogleGenAI({
          apiKey: trimmed,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        })
      : null;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  listModels(): NormalizedModelSpec[] {
    const readyState = this.configured ? 'ready' : 'unconfigured';
    return [
      {
        id: 'gemini-helium',
        name: 'Gemini Helium Flash',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Chat, streaming, vision, live frames, tools & web research',
        tier: 'standard',
        status: readyState,
        supportsStreaming: true,
        supportsTools: true,
        supportsVision: true,
        supportsJsonSchema: true,
        contextWindow: '1M tokens',
        recommendedFor: ['chat', 'vision', 'document', 'coding', 'creative'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Standard tier (free quota available where supported).',
        description: this.configured
          ? 'Default low-latency multimodal model powering chat, tool calling, vision, and screen analysis.'
          : 'Requires GEMINI_API_KEY or GOOGLE_API_KEY in Settings > Secrets.',
      },
      {
        id: 'gemini-3.5-flash-lite',
        name: 'Gemini Flash Lite',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Fast summaries, routing, vision & quick drafts',
        tier: 'standard',
        status: readyState,
        supportsStreaming: true,
        supportsTools: true,
        supportsVision: true,
        supportsJsonSchema: true,
        contextWindow: '1M tokens',
        recommendedFor: ['chat', 'document'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Standard tier (high throughput).',
        description: 'Lightweight model suited for fast workspace routing and concise replies.',
      },
      {
        id: 'gemini-4-neon',
        name: 'Gemini Neon Pro',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Advanced coding, architecture, vision & STEM reasoning',
        tier: 'extended',
        status: 'requires-paid-tier',
        supportsStreaming: true,
        supportsTools: true,
        supportsVision: true,
        supportsJsonSchema: true,
        contextWindow: '1M tokens',
        recommendedFor: ['reasoning', 'coding', 'vision'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Paid API key tier required.',
        description: 'Extended reasoning tier (requires a billing-enabled API key).',
      },
      {
        id: 'gemini-4-carbon',
        name: 'Gemini Carbon Deep Audit',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Deep root-cause debugging, proofs & security audits',
        tier: 'extended',
        status: 'requires-paid-tier',
        supportsStreaming: true,
        supportsTools: true,
        supportsVision: true,
        supportsJsonSchema: true,
        contextWindow: '1M tokens',
        recommendedFor: ['reasoning', 'coding'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Paid API key tier required.',
        description: 'Maximum reasoning depth tier (requires a billing-enabled API key).',
      },
      {
        id: 'gemini-4-live',
        name: 'Gemini Live Multimodal',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Real-time native audio/video conversation (Live API)',
        tier: 'extended',
        status: 'requires-paid-tier',
        supportsStreaming: true,
        supportsTools: true,
        supportsVision: true,
        supportsJsonSchema: false,
        isLiveMultimodal: true,
        contextWindow: 'Live session',
        recommendedFor: ['live', 'vision'],
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Requires Live API WebSocket bridge & billing-enabled key.',
        description: 'Live turn-by-turn audio/video mode uses Gemini Helium vision frames today; native bidirectional WebSocket Live API is marked as requiring extended key setup.',
      },
      {
        id: 'gemini-3.1-flash-lite-image',
        name: 'Flash Image Studio',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Image generation & editing',
        tier: 'extended',
        status: 'requires-paid-tier',
        supportsStreaming: false,
        supportsTools: false,
        supportsVision: true,
        supportsJsonSchema: false,
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Paid API key tier required.',
        description: 'Image synthesis model (requires a billing-enabled API key).',
      },
      {
        id: 'gemini-omni-1.2-flash',
        name: 'Omni Video Pipeline',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Scene video clips (3s–15s)',
        tier: 'extended',
        status: 'requires-paid-tier',
        supportsStreaming: false,
        supportsTools: false,
        supportsVision: true,
        supportsJsonSchema: false,
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Paid API key tier required.',
        description: 'Scene clip model feeding into the 10-minute timeline planner (requires a billing-enabled API key).',
      },
      {
        id: 'lyria-4',
        name: 'Lyria Audio Composer',
        provider: this.id,
        providerLabel: this.label,
        capability: 'Music synthesis (45s–5 min)',
        tier: 'extended',
        status: 'requires-paid-tier',
        supportsStreaming: false,
        supportsTools: false,
        supportsVision: false,
        supportsJsonSchema: false,
        requiredEnvVar: this.requiredEnvVar,
        billingNote: 'Paid API key tier required.',
        description: 'Original music synthesis model (requires a billing-enabled API key).',
      },
    ];
  }

  async testConnection(): Promise<ProviderTestResult> {
    const start = Date.now();
    const testedAt = new Date().toISOString();
    if (!this.configured || !this.client) {
      return {
        provider: this.id,
        ok: false,
        status: 'unconfigured',
        message: 'GEMINI_API_KEY / GOOGLE_API_KEY is not configured in server secrets.',
        latencyMs: 0,
        testedAt,
      };
    }
    try {
      const res = await this.client.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: 'Reply with OK.',
        store: false,
      });
      const latencyMs = Date.now() - start;
      const ok = Boolean(res.output_text);
      return {
        provider: this.id,
        ok,
        status: ok ? 'connected' : 'error',
        message: ok
          ? `Connected to Google Gemini (${latencyMs}ms).`
          : 'Gemini returned an empty response.',
        latencyMs,
        discoveredModels: ['gemini-helium', 'gemini-3.5-flash-lite'],
        testedAt,
      };
    } catch (error) {
      const mapped = mapGeminiError(error);
      return {
        provider: this.id,
        ok: false,
        status: 'error',
        message: mapped.message,
        latencyMs: Date.now() - start,
        testedAt,
      };
    }
  }

  private getClient(): GoogleGenAI {
    if (!this.client) {
      throw new Error('Server AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.');
    }
    return this.client;
  }

  async streamChat(
    req: StreamChatRequest,
    tools: UnifiedToolDescriptor[],
    executeTool: (call: UnifiedToolCall) => Promise<UnifiedToolResult>,
    emit: (event: UnifiedStreamEvent) => void,
  ): Promise<void> {
    const startMs = Date.now();
    const client = this.getClient();
    const model = req.model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium';
    const toolsEnabled = req.toolsEnabled !== false && tools.length > 0;
    let totalToolCalls = 0;

    emit({
      type: 'meta',
      provider: this.id,
      providerLabel: this.label,
      model,
      toolsEnabled,
    });

    const { earlierSummary, recentMessages } = compactConversationHistory(req.messages, 16);
    const transcript = recentMessages
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n');
    const latestUserText = [...recentMessages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const intent = classifyTaskIntent(latestUserText, req.attachments);

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (req.attachments && req.attachments.length > 0) {
      for (const att of req.attachments) {
        if (att.dataUrl && att.mimeType.startsWith('image/')) {
          const match = att.dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
          if (match) {
            inputBlocks.push({ type: 'image', mime_type: match[1], data: match[2] });
          }
        } else if (att.textExcerpt) {
          inputBlocks.push({
            type: 'text',
            text: `Attached document (${att.name}):\n${att.textExcerpt}`,
          });
        }
      }
    }

    const userText =
      recentMessages.length === 1
        ? recentMessages[0].content
        : `Conversation history:\n${transcript}\n\nRespond naturally and helpfully to the latest User message as ARK.VOID.`;

    inputBlocks.push({ type: 'text', text: userText });

    const systemInstruction = buildHumanUnderstandingPrompt({
      persona: req.persona,
      toolsEnabled,
      systemContext: req.systemContext,
      earlierSummary,
      intent,
    });

    const sdkTools = toolsEnabled
      ? tools.map((t) => ({
          type: 'function' as const,
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        }))
      : undefined;

    try {
      // Phase 1: stateless tool-calling resolution loop (when tools are enabled)
      let continuationSteps: unknown[] | null = null;

      if (toolsEnabled && sdkTools) {
        let turnInput: unknown = [
          {
            type: 'user_input',
            content: inputBlocks,
          },
        ];

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          if (req.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

          const interaction = await client.interactions.create({
            model,
            input: turnInput as never,
            system_instruction: systemInstruction,
            tools: sdkTools as never,
            store: false,
          });

          const steps = (interaction.steps ?? []) as Array<{
            type: string;
            id?: string;
            name?: string;
            arguments?: Record<string, unknown>;
          }>;

          const pendingCalls = steps.filter((s) => s.type === 'function_call' && s.name);

          if (pendingCalls.length === 0) {
            // No tool calls needed — emit the model output directly in smooth chunks
            const finalText = interaction.output_text ?? '';
            if (finalText) {
              const parts = finalText.match(/[\s\S]{1,42}/g) ?? [finalText];
              for (const part of parts) {
                if (req.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
                emit({ type: 'delta', text: part });
              }
            }
            emit({
              type: 'done',
              provider: this.id,
              model,
              durationMs: Date.now() - startMs,
              toolCalls: totalToolCalls,
            });
            return;
          }

          const resultSteps: Array<{
            type: 'function_result';
            call_id: string;
            name: string;
            result: string;
          }> = [];

          for (const fc of pendingCalls) {
            const unifiedCall: UnifiedToolCall = {
              id: fc.id || `call-${Date.now()}-${totalToolCalls}`,
              name: fc.name || '',
              arguments: fc.arguments ?? {},
            };
            totalToolCalls++;
            emit({ type: 'tool_call', call: unifiedCall });

            const toolRes = await executeTool(unifiedCall);
            emit({ type: 'tool_result', result: toolRes });

            resultSteps.push({
              type: 'function_result',
              call_id: unifiedCall.id,
              name: unifiedCall.name,
              result: JSON.stringify(toolRes.result),
            });
          }

          const priorInput = Array.isArray(turnInput) ? turnInput : [];
          continuationSteps = [...priorInput, ...steps, ...resultSteps];
          turnInput = continuationSteps;
        }
      }

      // Phase 2: direct SSE streaming (when tools are disabled or after max tool rounds)
      const finalInput =
        continuationSteps ??
        (inputBlocks.length === 1 && inputBlocks[0].type === 'text' ? inputBlocks[0].text : inputBlocks);

      const stream = await client.interactions.create({
        model,
        input: finalInput as never,
        system_instruction: systemInstruction,
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (req.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          emit({ type: 'delta', text: event.delta.text });
        }
      }

      emit({
        type: 'done',
        provider: this.id,
        model,
        durationMs: Date.now() - startMs,
        toolCalls: totalToolCalls,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        emit({ type: 'error', error: 'Stream stopped by user.', status: 499 });
        return;
      }
      const mapped = mapGeminiError(error);
      console.error('[ARK.VOID GeminiAdapter]', error instanceof Error ? error.message : error);
      emit({ type: 'error', error: mapped.message, status: mapped.status });
    }
  }

  async generateText(req: GenerateTextRequest): Promise<GenerateTextResponse> {
    const client = this.getClient();
    const model = req.model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium';

    const interaction = await client.interactions.create({
      model,
      input: req.prompt,
      system_instruction: req.systemInstruction,
      tools: req.useWebSearch ? [{ type: 'google_search' }] : undefined,
      store: false,
    });

    const seenUrls = new Set<string>();
    const sources: Array<{ title?: string; url: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
                try {
                  const u = new URL(ann.url);
                  if (u.protocol === 'https:' || u.protocol === 'http:') {
                    seenUrls.add(ann.url);
                    sources.push({ url: ann.url, title: ann.title });
                  }
                } catch {
                  // Ignore malformed citation URL
                }
              }
            }
          }
        }
      }
    }

    return {
      text: interaction.output_text ?? 'No response was returned.',
      model,
      provider: this.id,
      sources,
    };
  }

  async generateJson<T = Record<string, unknown>>(req: GenerateJsonRequest): Promise<T> {
    const client = this.getClient();
    const model = req.model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium';

    const interaction = await client.interactions.create({
      model,
      input: req.prompt,
      system_instruction: req.systemInstruction,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: req.schema as never,
      },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '{}';
    return JSON.parse(raw) as T;
  }
}
