import { executeStructuredTool, listToolDescriptors, type ToolRuntimeContext } from './tools.ts';
import { analyzeTurnIntent, classifyTaskIntent } from './intelligence.ts';
import { ArkNativeAdapter } from './providers/arkNativeAdapter.ts';
import { AnthropicAdapter } from './providers/anthropicAdapter.ts';
import { CustomHttpAdapter } from './providers/customHttpAdapter.ts';
import { DeepSeekAdapter } from './providers/deepseekAdapter.ts';
import { GeminiAdapter } from './providers/geminiAdapter.ts';
import { OpenAIAdapter } from './providers/openaiAdapter.ts';
import type {
  AIProviderAdapter,
  GenerateJsonRequest,
  GenerateTextRequest,
  GenerateTextResponse,
  NormalizedModelSpec,
  ProviderId,
  ProviderStatusSummary,
  ProviderTestResult,
  StreamChatRequest,
  UnifiedStreamEvent,
  UnifiedToolCall,
  UnifiedToolDescriptor,
} from './types.ts';

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      const transient = /503|502|504|ETIMEDOUT|ECONNRESET|temporarily/i.test(msg);
      if (!transient || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
      attempt++;
    }
  }
  throw lastError;
}

interface ProviderMetrics {
  enabled: boolean;
  requestCount: number;
  errorCount: number;
  lastLatencyMs: number | null;
  lastTestedAt: string | null;
}

export class AIGateway {
  private adapters = new Map<ProviderId, AIProviderAdapter>();
  private modelToAdapter = new Map<string, AIProviderAdapter>();
  private metrics = new Map<ProviderId, ProviderMetrics>();
  private defaultProviderId: ProviderId;

  constructor(env: NodeJS.ProcessEnv) {
    const geminiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
    const nativeAdapter = new ArkNativeAdapter();
    const geminiAdapter = new GeminiAdapter(geminiKey);
    const openaiAdapter = new OpenAIAdapter({
      apiKey: env.OPENAI_API_KEY,
      baseUrl: env.OPENAI_BASE_URL,
    });
    const anthropicAdapter = new AnthropicAdapter({
      apiKey: env.ANTHROPIC_API_KEY,
      baseUrl: env.ANTHROPIC_BASE_URL,
    });
    const deepseekAdapter = new DeepSeekAdapter({
      apiKey: env.DEEPSEEK_API_KEY,
      baseUrl: env.DEEPSEEK_BASE_URL,
    });
    const customHttpAdapter = new CustomHttpAdapter({
      baseUrl: env.CUSTOM_AI_BASE_URL,
      apiKey: env.CUSTOM_AI_API_KEY,
      modelName: env.CUSTOM_AI_MODEL,
    });

    this.registerAdapter(geminiAdapter);
    this.registerAdapter(openaiAdapter);
    this.registerAdapter(anthropicAdapter);
    this.registerAdapter(deepseekAdapter);
    this.registerAdapter(nativeAdapter);
    this.registerAdapter(customHttpAdapter);

    // Prefer configured cloud intelligence when available, else honest local engine
    this.defaultProviderId = geminiAdapter.isConfigured() ? 'gemini' : 'ark-native';
  }

  registerAdapter(adapter: AIProviderAdapter): void {
    this.adapters.set(adapter.id, adapter);
    this.metrics.set(adapter.id, {
      enabled: true,
      requestCount: 0,
      errorCount: 0,
      lastLatencyMs: null,
      lastTestedAt: null,
    });
    for (const model of adapter.listModels()) {
      this.modelToAdapter.set(model.id, adapter);
    }
  }

  setProviderEnabled(id: ProviderId, enabled: boolean): boolean {
    const m = this.metrics.get(id);
    if (!m) return false;
    m.enabled = enabled;
    return true;
  }

  getProviderSummaries(): ProviderStatusSummary[] {
    return Array.from(this.adapters.values()).map((a) => {
      const m = this.metrics.get(a.id);
      return {
        id: a.id,
        label: a.label,
        configured: a.isConfigured(),
        enabled: m?.enabled ?? true,
        isDefault: a.id === this.defaultProviderId,
        kind: a.kind,
        requiredEnvVar: a.requiredEnvVar,
        billingNote: a.billingNote,
        description: a.description,
        requestCount: m?.requestCount ?? 0,
        errorCount: m?.errorCount ?? 0,
        lastLatencyMs: m?.lastLatencyMs ?? null,
        lastTestedAt: m?.lastTestedAt ?? null,
      };
    });
  }

  listModels(): NormalizedModelSpec[] {
    const all: NormalizedModelSpec[] = [];
    for (const adapter of this.adapters.values()) {
      const enabled = this.metrics.get(adapter.id)?.enabled ?? true;
      for (const model of adapter.listModels()) {
        all.push(enabled ? model : { ...model, status: 'unconfigured' });
      }
    }
    return all;
  }

  listTools(): UnifiedToolDescriptor[] {
    return listToolDescriptors();
  }

  hasCloudTextProvider(): boolean {
    return this.getConfiguredCloudProviders().length > 0;
  }

  getConfiguredCloudProviders(): Array<{ id: ProviderId; label: string; model: string }> {
    const preferredModel: Record<string, string> = {
      gemini: 'gemini-helium',
      openai: 'gpt-4o-mini',
      anthropic: 'claude-sonnet-4-20250514',
      deepseek: 'deepseek-chat',
    };
    const ready: Array<{ id: ProviderId; label: string; model: string }> = [];
    for (const id of ['gemini', 'openai', 'anthropic', 'deepseek'] as ProviderId[]) {
      const a = this.adapters.get(id);
      if (a?.isConfigured() && (this.metrics.get(id)?.enabled ?? true)) {
        ready.push({ id, label: a.label, model: preferredModel[id] || a.listModels()[0]?.id || id });
      }
    }
    return ready;
  }

  hasVisionProvider(): boolean {
    for (const id of ['gemini', 'openai', 'anthropic'] as ProviderId[]) {
      const a = this.adapters.get(id);
      if (a?.isConfigured() && (this.metrics.get(id)?.enabled ?? true)) return true;
    }
    return false;
  }

  /**
   * Honest Multi-Model Collaboration:
   * Runs 2+ genuinely configured cloud providers independently and returns each
   * model's real output without ever simulating a second model.
   */
  async collaborate(params: {
    prompt: string;
    systemContext?: string;
    persona?: StreamChatRequest['persona'];
    signal?: AbortSignal;
  }): Promise<{
    ok: boolean;
    status: number;
    configuredCount: number;
    missingProviders: string[];
    responses: Array<{ provider: ProviderId; providerLabel: string; model: string; text: string; durationMs: number; error?: string }>;
    error?: string;
  }> {
    const configured = this.getConfiguredCloudProviders();
    const missingProviders = (['gemini', 'openai', 'anthropic', 'deepseek'] as ProviderId[])
      .filter((id) => !configured.some((c) => c.id === id))
      .map((id) => this.adapters.get(id)?.requiredEnvVar || id.toUpperCase());

    if (configured.length < 2) {
      return {
        ok: false,
        status: 503,
        configuredCount: configured.length,
        missingProviders,
        responses: [],
        error: `Multi-model collaboration requires at least 2 configured cloud providers (${configured.length} currently active). Add at least one more server key (${missingProviders.join(', ')}) in Settings > Secrets. No second model was simulated.`,
      };
    }

    const targets = configured.slice(0, 3);
    const results = await Promise.all(
      targets.map(async (target) => {
        const adapter = this.adapters.get(target.id)!;
        const startMs = Date.now();
        let text = '';
        let errText: string | undefined;
        await adapter.streamChat(
          {
            model: target.model,
            messages: [{ role: 'user', content: params.prompt }],
            systemContext: params.systemContext,
            persona: params.persona,
            toolsEnabled: false,
            signal: params.signal,
          },
          [],
          async (call) => ({ callId: call.id, name: call.name, ok: false, result: { error: 'Disabled in compare mode.' } }),
          (event) => {
            if (event.type === 'delta') text += event.text;
            if (event.type === 'error') errText = event.error;
          },
        );
        return {
          provider: target.id,
          providerLabel: target.label,
          model: target.model,
          text: text.trim(),
          durationMs: Date.now() - startMs,
          ...(errText ? { error: errText } : {}),
        };
      }),
    );

    const anyOk = results.some((r) => r.text.length > 0 && !r.error);
    return {
      ok: anyOk,
      status: anyOk ? 200 : 502,
      configuredCount: configured.length,
      missingProviders,
      responses: results,
      ...(anyOk ? {} : { error: 'Configured cloud providers did not return a valid comparison response.' }),
    };
  }

  async testProvider(id: ProviderId): Promise<ProviderTestResult> {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      return {
        provider: id,
        ok: false,
        status: 'error',
        message: `Unknown provider "${id}".`,
        latencyMs: 0,
        testedAt: new Date().toISOString(),
      };
    }
    const result = adapter.testConnection
      ? await adapter.testConnection()
      : {
          provider: id,
          ok: adapter.isConfigured(),
          status: adapter.isConfigured() ? ('connected' as const) : ('unconfigured' as const),
          message: adapter.isConfigured()
            ? `${adapter.label} is ready locally.`
            : `${adapter.label} is not configured.`,
          latencyMs: 0,
          testedAt: new Date().toISOString(),
        };
    const m = this.metrics.get(id);
    if (m) {
      m.lastTestedAt = result.testedAt;
      if (result.latencyMs > 0) m.lastLatencyMs = result.latencyMs;
    }
    return result;
  }

  private getToolContext(): ToolRuntimeContext {
    return {
      getProviders: () => this.getProviderSummaries(),
      getModels: () => this.listModels(),
    };
  }

  private isReady(adapter: AIProviderAdapter | undefined): boolean {
    if (!adapter) return false;
    return adapter.isConfigured() && (this.metrics.get(adapter.id)?.enabled ?? true);
  }

  /**
   * Intelligent Model Router:
   * - Respects explicit user locks (NEVER silently changes a locked model).
   * - Only routes automatically when `autoRoute === true` or `model === 'auto'`.
   */
  resolveModelRoute(
    requestedModel?: string,
    opts?: { autoRoute?: boolean; latestUserText?: string; attachments?: StreamChatRequest['attachments'] },
  ): { adapter: AIProviderAdapter; modelId: string; autoRouted: boolean; routingReason?: string } {
    const trimmed = requestedModel?.trim();
    const shouldAuto = Boolean(opts?.autoRoute) || !trimmed || trimmed === 'auto';

    if (shouldAuto) {
      const intent = classifyTaskIntent(opts?.latestUserText ?? '', opts?.attachments);
      const pick = (candidates: Array<{ provider: ProviderId; model: string; reason: string }>) => {
        for (const c of candidates) {
          const a = this.adapters.get(c.provider);
          if (this.isReady(a)) {
            return { adapter: a!, modelId: c.model, autoRouted: true, routingReason: c.reason };
          }
        }
        return null;
      };

      if (intent === 'vision') {
        const chosen = pick([
          { provider: 'gemini', model: 'gemini-helium', reason: 'Routed to Gemini Helium for image/visual understanding' },
          { provider: 'openai', model: 'gpt-4o', reason: 'Routed to GPT-4o for visual understanding' },
          { provider: 'anthropic', model: 'claude-sonnet-4-20250514', reason: 'Routed to Claude Sonnet 4 for visual understanding' },
        ]);
        if (chosen) return chosen;
      }

      if (intent === 'reasoning') {
        const chosen = pick([
          { provider: 'deepseek', model: 'deepseek-reasoner', reason: 'Routed to DeepSeek Reasoner for deep multi-step reasoning' },
          { provider: 'openai', model: 'o3-mini', reason: 'Routed to o3-mini for structured reasoning' },
          { provider: 'anthropic', model: 'claude-sonnet-4-20250514', reason: 'Routed to Claude Sonnet 4 for deep analysis' },
          { provider: 'gemini', model: 'gemini-helium', reason: 'Routed to Gemini Helium for balanced reasoning & tools' },
        ]);
        if (chosen) return chosen;
      }

      if (intent === 'coding') {
        const chosen = pick([
          { provider: 'anthropic', model: 'claude-sonnet-4-20250514', reason: 'Routed to Claude Sonnet 4 for software engineering' },
          { provider: 'openai', model: 'gpt-4o', reason: 'Routed to GPT-4o for code generation & debugging' },
          { provider: 'deepseek', model: 'deepseek-chat', reason: 'Routed to DeepSeek Chat for coding' },
          { provider: 'gemini', model: 'gemini-helium', reason: 'Routed to Gemini Helium for coding & tool calling' },
        ]);
        if (chosen) return chosen;
      }

      const general = pick([
        { provider: 'gemini', model: 'gemini-helium', reason: 'Auto-routed to Gemini Helium for fast multimodal intelligence' },
        { provider: 'openai', model: 'gpt-4o-mini', reason: 'Auto-routed to GPT-4o mini for fast conversation' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', reason: 'Auto-routed to Claude 3.5 Haiku' },
        { provider: 'deepseek', model: 'deepseek-chat', reason: 'Auto-routed to DeepSeek Chat' },
      ]);
      if (general) return general;

      return {
        adapter: this.adapters.get('ark-native')!,
        modelId: 'ark-native-v1',
        autoRouted: true,
        routingReason: 'No cloud API key active; routed to local ARK.VOID Native v1',
      };
    }

    // Explicitly locked model — never silently substitute!
    if (trimmed && this.modelToAdapter.has(trimmed)) {
      const adapter = this.modelToAdapter.get(trimmed)!;
      const enabled = this.metrics.get(adapter.id)?.enabled ?? true;
      if (!enabled) {
        throw new Error(`Provider "${adapter.label}" is currently disabled in Settings.`);
      }
      const spec = adapter.listModels().find((m) => m.id === trimmed);
      if (spec && spec.tier === 'extended' && spec.status === 'requires-paid-tier') {
        throw new Error(`Model "${spec.name}" requires a billing-enabled API key in Settings > Secrets.`);
      }
      return { adapter, modelId: trimmed, autoRouted: false };
    }

    throw new Error(`Requested model "${trimmed}" is not registered in ARK.VOID.`);
  }

  async streamChat(req: StreamChatRequest, emit: (event: UnifiedStreamEvent) => void): Promise<void> {
    const latestUserText = [...req.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    let route: ReturnType<AIGateway['resolveModelRoute']>;
    try {
      route = this.resolveModelRoute(req.model, {
        autoRoute: req.autoRoute,
        latestUserText,
        attachments: req.attachments,
      });
    } catch (err) {
      emit({
        type: 'error',
        status: 400,
        error: err instanceof Error ? err.message : 'Selected model is unavailable.',
      });
      return;
    }

    const m = this.metrics.get(route.adapter.id);
    if (m) m.requestCount += 1;
    const startMs = Date.now();

    const tools = req.toolsEnabled === false ? [] : this.listTools();
    const ctx = this.getToolContext();
    const executeTool = (call: UnifiedToolCall) => executeStructuredTool(call, ctx);

    const priorMessages = req.messages.slice(0, -1);
    const analysis = analyzeTurnIntent(latestUserText, priorMessages, req.attachments);
    const signalNotes: string[] = [];
    if (analysis.isCorrection) signalNotes.push('User is correcting or redirecting a prior response.');
    if (analysis.isReference) signalNotes.push('User refers to earlier conversation context — resolve carefully.');
    if (analysis.hasFrustration) signalNotes.push('User indicates frustration or repeated failure — skip filler, give root cause and concrete fix.');
    if (analysis.hasUncertainty) signalNotes.push('User sounds uncertain — recommend a path with clear conditions.');
    if (analysis.needsClarification) signalNotes.push('Prompt is brief/ambiguous — offer a useful angle plus 1-2 short clarifying questions.');
    if (analysis.expectedFormat !== 'prose') signalNotes.push(`Preferred output format: ${analysis.expectedFormat}.`);
    signalNotes.push(...analysis.constraints);

    const enrichedContext = [
      req.systemContext?.trim() || '',
      signalNotes.length > 0 ? `Detected turn signals:\n${signalNotes.map((s) => `- ${s}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    await route.adapter.streamChat(
      { ...req, model: route.modelId, systemContext: enrichedContext || undefined },
      tools,
      executeTool,
      (event) => {
        if (event.type === 'meta') {
          emit({
            ...event,
            autoRouted: route.autoRouted,
            routingReason: route.routingReason,
          });
        } else if (event.type === 'done') {
          if (m) m.lastLatencyMs = Date.now() - startMs;
          emit({
            ...event,
            autoRouted: route.autoRouted,
            routingReason: route.routingReason,
          });
        } else if (event.type === 'error') {
          if (m && event.status !== 499) m.errorCount += 1;
          emit(event);
        } else {
          emit(event);
        }
      },
    );
  }

  async generateText(req: GenerateTextRequest): Promise<GenerateTextResponse> {
    const gemini = this.adapters.get('gemini');
    const enabled = this.metrics.get('gemini')?.enabled ?? true;
    if (!gemini || !gemini.isConfigured() || !enabled || !gemini.generateText) {
      throw new Error(
        !enabled
          ? 'Gemini adapter is currently disabled in Settings. Re-enable it to run structured studio generation.'
          : 'Cloud text/research adapter is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      );
    }
    return withRetry(() => gemini.generateText!(req));
  }

  async generateJson<T = Record<string, unknown>>(req: GenerateJsonRequest): Promise<T> {
    const gemini = this.adapters.get('gemini');
    const enabled = this.metrics.get('gemini')?.enabled ?? true;
    if (!gemini || !gemini.isConfigured() || !enabled || !gemini.generateJson) {
      throw new Error(
        !enabled
          ? 'Gemini adapter is currently disabled in Settings. Re-enable it to run structured studio generation.'
          : 'Cloud structured-output adapter is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      );
    }
    return withRetry(() => gemini.generateJson!<T>(req));
  }
}

export function createDefaultAIGateway(env: NodeJS.ProcessEnv = process.env): AIGateway {
  return new AIGateway(env);
}
