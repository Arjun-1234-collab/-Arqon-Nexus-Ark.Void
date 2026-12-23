import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { createDefaultAIGateway } from './server/ai/gateway.ts';
import {
  getMediaJobBinary,
  getMediaJobStatus,
  startMusicJob,
  startVideoJob,
} from './server/ai/mediaJobs.ts';
import { executeStructuredTool } from './server/ai/tools.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Provider-independent AI Gateway (all keys strictly server-side)
const aiGateway = createDefaultAIGateway(process.env);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '8mb' }));

// Baseline security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Lightweight in-memory sliding-window rate limiter per IP
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 45;

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({ error: 'Rate limit reached. Please wait a moment before sending another request.' });
    return;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  if (rateBuckets.size > 2000) {
    for (const [bucketKey, timestamps] of rateBuckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (fresh.length === 0) rateBuckets.delete(bucketKey);
      else rateBuckets.set(bucketKey, fresh);
    }
  }
  next();
}

function mapErrorStatus(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : 'Unexpected server error.';
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message: 'The server AI key is missing or unauthorized. Check Settings > Secrets to verify your configured key.',
    };
  }
  if (/not configured/i.test(raw)) {
    return { status: 503, message: raw };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: 'AI quota reached for this tier. Retry shortly or upgrade your API key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: 'Unable to complete the AI request right now. Please try again.',
  };
}

// Public capabilities endpoint (no secrets exposed)
app.get('/api/capabilities', (_req, res) => {
  const configuredCloud = aiGateway.getConfiguredCloudProviders();
  res.json({
    aiConfigured: aiGateway.hasCloudTextProvider(),
    visionConfigured: aiGateway.hasVisionProvider(),
    configuredCloudCount: configuredCloud.length,
    collaborationReady: configuredCloud.length >= 2,
    nativeEngineReady: true,
    firebaseProjectId: firebaseConfig.projectId,
    databaseMode: 'firestore',
    providers: aiGateway.getProviderSummaries(),
    tools: aiGateway.listTools(),
    models: aiGateway.listModels(),
    mediaModels: {
      music: 'lyria-4',
      musicClip: 'lyria-3-clip-preview',
      video: 'gemini-omni-1.2-flash',
      image: 'gemini-3.1-flash-lite-image',
    },
  });
});

app.get('/api/ai/providers', (_req, res) => {
  res.json({
    providers: aiGateway.getProviderSummaries(),
    models: aiGateway.listModels(),
  });
});

const ProviderTestSchema = z.object({
  provider: z.enum(['ark-native', 'gemini', 'openai', 'anthropic', 'deepseek', 'custom-http']),
});

app.post('/api/ai/providers/test', rateLimit, async (req, res) => {
  const parsed = ProviderTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid provider ID.' });
    return;
  }
  const result = await aiGateway.testProvider(parsed.data.provider);
  res.json(result);
});

const ProviderToggleSchema = z.object({
  provider: z.enum(['ark-native', 'gemini', 'openai', 'anthropic', 'deepseek', 'custom-http']),
  enabled: z.boolean(),
});

app.post('/api/ai/providers/toggle', rateLimit, (req, res) => {
  const parsed = ProviderToggleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid toggle request.' });
    return;
  }
  const ok = aiGateway.setProviderEnabled(parsed.data.provider, parsed.data.enabled);
  if (!ok) {
    res.status(404).json({ error: 'Provider not found.' });
    return;
  }
  res.json({ ok: true, providers: aiGateway.getProviderSummaries(), models: aiGateway.listModels() });
});

app.get('/api/ai/tools', (_req, res) => {
  res.json({ tools: aiGateway.listTools() });
});

const SAFE_RASTER_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

// Unified streaming multi-turn chat endpoint supporting structured tool calling
const ChatAttachmentSchema = z.object({
  name: z.string().max(160),
  mimeType: z.string().max(100),
  dataUrl: z
    .string()
    .max(5_000_000)
    .refine((v) => SAFE_RASTER_DATA_URL_RE.test(v), {
      message: 'Only base64 JPEG, PNG, WebP, or GIF image attachments are allowed.',
    })
    .optional(),
  textExcerpt: z.string().max(30_000).optional(),
});

const ChatRequestSchema = z.object({
  model: z.string().max(80).optional(),
  autoRoute: z.boolean().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(32_000),
      }),
    )
    .min(1)
    .max(40),
  systemContext: z.string().max(4000).optional(),
  persona: z.enum(['precision', 'architect', 'creative', 'concise']).optional(),
  toolsEnabled: z.boolean().optional(),
  attachments: z.array(ChatAttachmentSchema).max(4).optional(),
});

app.post('/api/ai/chat', rateLimit, async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request payload.' });
    return;
  }

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    await aiGateway.streamChat(
      {
        model: parsed.data.model ?? 'auto',
        autoRoute: parsed.data.autoRoute ?? parsed.data.model === 'auto',
        messages: parsed.data.messages,
        systemContext: parsed.data.systemContext,
        persona: parsed.data.persona,
        toolsEnabled: parsed.data.toolsEnabled ?? true,
        attachments: parsed.data.attachments,
        signal: abortController.signal,
      },
      (event) => sendEvent(event),
    );
  } catch (error) {
    console.error('[ARK.VOID /api/ai/chat]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    sendEvent({ type: 'error', error: info.message });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Honest Multi-Model Collaboration endpoint (requires >=2 configured cloud providers)
const CollaborateSchema = z.object({
  prompt: z.string().min(2).max(8000),
  systemContext: z.string().max(4000).optional(),
  persona: z.enum(['precision', 'architect', 'creative', 'concise']).optional(),
});

app.post('/api/ai/collaborate', rateLimit, async (req, res) => {
  const parsed = CollaborateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid prompt for multi-model comparison.' });
    return;
  }
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });
  const result = await aiGateway.collaborate({
    prompt: parsed.data.prompt,
    systemContext: parsed.data.systemContext,
    persona: parsed.data.persona,
    signal: abortController.signal,
  });
  res.status(result.status).json(result);
});

// Live Camera & Screen Share single-frame multimodal turn endpoint
const VisionTurnSchema = z.object({
  mode: z.enum(['live', 'screen']),
  prompt: z.string().min(1).max(4000),
  frameDataUrl: z
    .string()
    .max(4_500_000)
    .refine((v) => SAFE_RASTER_DATA_URL_RE.test(v), {
      message: 'Frame image must be a valid base64 JPEG, PNG, WebP, or GIF data URL.',
    })
    .optional(),
  model: z.string().max(80).optional(),
  systemContext: z.string().max(4000).optional(),
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(16)
    .optional(),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(16)
    .optional(),
});

app.post('/api/ai/vision-turn', rateLimit, async (req, res) => {
  const parsed = VisionTurnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid live session request payload.' });
    return;
  }

  if (!aiGateway.hasVisionProvider()) {
    res.status(503).json({
      error:
        'Live visual understanding requires a configured vision-capable provider (GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY) in Settings > Secrets.',
    });
    return;
  }

  const modeContext =
    parsed.data.mode === 'screen'
      ? 'The user explicitly shared a single live frame from their screen. Help them understand visible UI elements, errors, diagrams, code, or workflows clearly and concisely. Never pretend to see anything outside the provided image.'
      : 'The user explicitly shared a single frame from their live camera for real-time voice/video conversation. Respond concisely and naturally as if speaking aloud. Never pretend to see anything outside the provided image.';

  const combinedContext = [modeContext, parsed.data.systemContext?.trim() || '']
    .filter(Boolean)
    .join('\n\n');
  const priorTurns = (parsed.data.messages && parsed.data.messages.length > 0
    ? parsed.data.messages
    : parsed.data.history) ?? [];

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const attachments = parsed.data.frameDataUrl
      ? [{ name: `${parsed.data.mode}-frame.jpg`, mimeType: 'image/jpeg', dataUrl: parsed.data.frameDataUrl }]
      : undefined;

    await aiGateway.streamChat(
      {
        model: parsed.data.model && parsed.data.model !== 'auto' ? parsed.data.model : 'auto',
        autoRoute: !parsed.data.model || parsed.data.model === 'auto',
        messages: [
          ...priorTurns,
          { role: 'user', content: parsed.data.prompt },
        ],
        systemContext: combinedContext,
        persona: 'concise',
        toolsEnabled: false,
        attachments,
        signal: abortController.signal,
      },
      (event) => sendEvent(event),
    );
  } catch (error) {
    const info = mapErrorStatus(error);
    sendEvent({ type: 'error', error: info.message });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

// Grounded Web Research endpoint routed via AI Gateway
const ResearchSchema = z.object({
  query: z.string().min(2).max(1200),
  documentText: z.string().max(40_000).optional(),
  mode: z.enum(['web', 'document', 'compare']).default('web'),
});

app.post('/api/ai/research', rateLimit, async (req, res) => {
  const parsed = ResearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid research query.' });
    return;
  }

  const { query, documentText, mode } = parsed.data;
  const promptText =
    mode === 'document' && documentText
      ? `Analyze the following uploaded document and answer the user's question thoroughly with exact section references where possible.\n\nDocument:\n${documentText}\n\nQuestion:\n${query}`
      : mode === 'compare'
        ? `Provide a structured side-by-side research comparison with a clear Markdown table, trade-offs, and key decision takeaways for:\n${query}`
        : `Conduct concise, well-sourced web research and summarize key findings with practical context for:\n${query}`;

  try {
    const result = await aiGateway.generateText({
      model: 'gemini-helium',
      prompt: promptText,
      systemInstruction:
        'You are the ARK.VOID Research engine. Be rigorous, factual, concise, and clearly distinguish verified facts from assumptions.',
      useWebSearch: mode !== 'document',
    });

    res.json({
      text: result.text,
      sources: result.sources,
      model: result.model,
      provider: result.provider,
    });
  } catch (error) {
    console.error('[ARK.VOID /api/ai/research]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    res.status(info.status).json({ error: info.message });
  }
});

// Structured Video Production Planner (multi-scene projects up to 10 min)
const VideoPlanSchema = z.object({
  brief: z.string().min(5).max(2000),
  targetMinutes: z.number().min(1).max(10).default(5),
  aspectRatio: z.enum(['16:9', '9:16']).default('16:9'),
});

app.post('/api/ai/video-plan', rateLimit, async (req, res) => {
  const parsed = VideoPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a clear video brief and target duration (1–10 minutes).' });
    return;
  }

  const { brief, targetMinutes, aspectRatio } = parsed.data;

  try {
    const data = await aiGateway.generateJson({
      model: 'gemini-helium',
      prompt: `Create a cohesive multi-scene production blueprint for a ${targetMinutes}-minute (${aspectRatio}) video based on this brief:\n${brief}\n\nProduce 5 to 7 distinct scenes whose durations sum approximately to ${targetMinutes * 60} seconds. Note that video render models generate short clips that are sequenced later.`,
      systemInstruction: 'You are an executive film director and storyboard architect inside ARK.VOID.',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          logline: { type: 'string' },
          scriptSummary: { type: 'string' },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                durationSec: { type: 'integer' },
                visualPrompt: { type: 'string' },
                voiceover: { type: 'string' },
                transition: { type: 'string', enum: ['cut', 'crossfade', 'dip-to-black', 'match-cut'] },
                audioCue: { type: 'string' },
              },
              required: ['title', 'durationSec', 'visualPrompt', 'voiceover', 'transition', 'audioCue'],
            },
          },
        },
        required: ['title', 'logline', 'scriptSummary', 'scenes'],
      },
    });
    res.json(data);
  } catch (error) {
    console.error('[ARK.VOID /api/ai/video-plan]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    res.status(info.status).json({ error: info.message });
  }
});

// Structured Music & Audio Arrangement Planner
const AudioPlanSchema = z.object({
  prompt: z.string().min(4).max(1500),
  genre: z.string().max(80).default('Ambient Electronic'),
  mood: z.string().max(80).default('Focused'),
  durationSec: z.number().min(30).max(300).default(180),
});

app.post('/api/ai/audio-plan', rateLimit, async (req, res) => {
  const parsed = AudioPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid music or sound-effect description.' });
    return;
  }

  const { prompt, genre, mood, durationSec } = parsed.data;

  try {
    const data = await aiGateway.generateJson({
      model: 'gemini-helium',
      prompt: `Design a structured music production brief for a ${durationSec}-second ${genre} track with a ${mood} mood:\n${prompt}`,
      systemInstruction: 'You are a composer and sound designer inside ARK.VOID.',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          bpm: { type: 'integer' },
          keySignature: { type: 'string' },
          conceptSummary: { type: 'string' },
          instruments: { type: 'array', items: { type: 'string' } },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                timeRange: { type: 'string' },
                description: { type: 'string' },
              },
              required: ['name', 'timeRange', 'description'],
            },
          },
          lyriaPrompt: { type: 'string' },
        },
        required: ['title', 'bpm', 'keySignature', 'conceptSummary', 'instruments', 'sections', 'lyriaPrompt'],
      },
    });
    res.json(data);
  } catch (error) {
    console.error('[ARK.VOID /api/ai/audio-plan]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    res.status(info.status).json({ error: info.message });
  }
});

// Sandboxed Application & Code Generator
const DevGenerateSchema = z.object({
  prompt: z.string().min(5).max(3000),
  mode: z.enum(['app', 'explain', 'debug', 'refactor', 'schema']).default('app'),
  existingCode: z.string().max(40_000).optional(),
});

app.post('/api/ai/dev-generate', rateLimit, async (req, res) => {
  const parsed = DevGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid development prompt.' });
    return;
  }

  const { prompt, mode, existingCode } = parsed.data;
  const instruction =
    mode === 'app'
      ? 'Generate a clean, self-contained single-file HTML5 + CSS + vanilla JS web application suitable for running inside a sandboxed preview iframe. Use a refined dark obsidian and emerald aesthetic. No external CDN dependencies.'
      : `Perform a thorough senior software engineering ${mode} response. Provide clear code blocks and architectural reasoning.`;

  try {
    if (mode === 'app') {
      const data = await aiGateway.generateJson({
        model: 'gemini-helium',
        prompt: existingCode
          ? `Modify or extend this app according to the request.\nRequest: ${prompt}\n\nExisting HTML:\n${existingCode}`
          : prompt,
        systemInstruction: instruction,
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            summary: { type: 'string' },
            architectureNotes: { type: 'array', items: { type: 'string' } },
            html: { type: 'string' },
          },
          required: ['title', 'summary', 'architectureNotes', 'html'],
        },
      });
      res.json(data);
      return;
    }

    const result = await aiGateway.generateText({
      model: 'gemini-helium',
      prompt: existingCode ? `${prompt}\n\nCode:\n\`\`\`\n${existingCode}\n\`\`\`` : prompt,
      systemInstruction: instruction,
    });

    res.json({
      title: `Engineering ${mode} review`,
      summary: result.text,
      architectureNotes: [],
      html: '',
    });
  } catch (error) {
    console.error('[ARK.VOID /api/ai/dev-generate]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    res.status(info.status).json({ error: info.message });
  }
});

// Autonomous Agent Multi-Step Workflow Planner with explicit approval gates
const AgentPlanSchema = z.object({
  goal: z.string().min(5).max(2000),
});

app.post('/api/ai/agent-plan', rateLimit, async (req, res) => {
  const parsed = AgentPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a goal for the agent workflow planner.' });
    return;
  }

  try {
    const data = await aiGateway.generateJson({
      model: 'gemini-helium',
      prompt: `Decompose this user objective into 5 to 7 concrete, auditable workflow steps. Mark any consequential action (sending external messages, purchasing, publishing, deleting or overwriting important files, deploying code) with requiresApproval: true.\n\nGoal: ${parsed.data.goal}`,
      systemInstruction:
        'You are the ARK.VOID Agent Workflow Architect. Never skip human approval checkpoints for risky or external actions.',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                tool: { type: 'string' },
                requiresApproval: { type: 'boolean' },
              },
              required: ['title', 'description', 'tool', 'requiresApproval'],
            },
          },
        },
        required: ['summary', 'steps'],
      },
    });
    res.json(data);
  } catch (error) {
    console.error('[ARK.VOID /api/ai/agent-plan]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    res.status(info.status).json({ error: info.message });
  }
});

// Creative Image Generation Boundary (explicitly reports paid-tier requirement when unavailable)
const ImageGenSchema = z.object({
  prompt: z.string().min(4).max(1500),
  aspectRatio: z.enum(['1:1', '16:9', '4:3', '3:4', '9:16']).default('16:9'),
});

app.post('/api/ai/image-status', rateLimit, (req, res) => {
  const parsed = ImageGenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid image prompt.' });
    return;
  }
  res.status(402).json({
    requiresPaidTier: true,
    model: 'gemini-3.1-flash-lite-image',
    message:
      'Live image synthesis uses a billing-enabled media model (gemini-3.1-flash-lite-image / gemini-nano-banana-3). Attach a billing-enabled API key in Settings > Secrets to activate direct generation. No placeholder image was generated.',
  });
});

// Real Music Generation Job API (lyria-4 / lyria-3-clip-preview)
const MusicGenerateSchema = z.object({
  prompt: z.string().min(4).max(1600),
  genre: z.string().min(1).max(80).default('Ambient Electronic'),
  mood: z.string().min(1).max(80).default('Focused'),
  instruments: z.array(z.string().min(1).max(40)).max(8).default([]),
  durationSec: z.number().int().min(15).max(300).default(30),
  mode: z.enum(['instrumental', 'vocal']).default('instrumental'),
  outputFormat: z.enum(['mp3', 'wav']).default('mp3'),
  lyricsHint: z.string().max(1200).optional(),
});

app.post('/api/ai/music/generate', rateLimit, (req, res) => {
  const parsed = MusicGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid music prompt and parameters.' });
    return;
  }
  const job = startMusicJob({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
    ...parsed.data,
  });
  res.status(job.status === 'failed' && job.requiresPaidTier ? 402 : 202).json(job);
});

// Real Video Clip Generation Job API (gemini-omni-1.2-flash)
const VideoGenerateSchema = z.object({
  prompt: z.string().min(5).max(1800),
  aspectRatio: z.enum(['16:9', '9:16']).default('16:9'),
  durationSec: z.number().int().min(3).max(15).default(6),
  resolution: z.enum(['360p', '720p', '1080p']).default('720p'),
});

app.post('/api/ai/video/generate', rateLimit, (req, res) => {
  const parsed = VideoGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a clear scene prompt (duration 3–15s).' });
    return;
  }
  const job = startVideoJob({
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
    ...parsed.data,
  });
  res.status(job.status === 'failed' && job.requiresPaidTier ? 402 : 202).json(job);
});

const JOB_ID_RE = /^(aud|vid)-[a-f0-9]{16}$/;

app.get('/api/ai/jobs/:id', (req, res) => {
  const jobId = String(req.params.id || '');
  if (!JOB_ID_RE.test(jobId)) {
    res.status(400).json({ error: 'Invalid job identifier.' });
    return;
  }
  const status = getMediaJobStatus(jobId);
  if (!status) {
    res.status(404).json({ error: 'Job not found or expired.' });
    return;
  }
  res.json(status);
});

app.get('/api/ai/jobs/:id/media', (req, res) => {
  const jobId = String(req.params.id || '');
  if (!JOB_ID_RE.test(jobId)) {
    res.status(400).json({ error: 'Invalid job identifier.' });
    return;
  }
  const media = getMediaJobBinary(jobId);
  if (!media) {
    res.status(404).json({ error: 'Rendered media is not available for this job.' });
    return;
  }
  const safeName = media.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', media.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=600');
  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), media.bytes.length - 1) : media.bytes.length - 1;
      if (start <= end && start < media.bytes.length) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${media.bytes.length}`);
        res.setHeader('Content-Length', String(end - start + 1));
        res.end(media.bytes.subarray(start, end + 1));
        return;
      }
    }
  }
  res.setHeader('Content-Length', String(media.bytes.length));
  res.end(media.bytes);
});

// Structured Application Planning (Stage 2 of App Studio pipeline)
const DevPlanSchema = z.object({
  prompt: z.string().min(5).max(3000),
  existingSummary: z.string().max(1500).optional(),
});

app.post('/api/ai/dev-plan', rateLimit, async (req, res) => {
  const parsed = DevPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Describe the application you want to plan.' });
    return;
  }
  try {
    const plan = await aiGateway.generateJson({
      model: 'gemini-helium',
      prompt: `Produce a concise, concrete engineering plan for building this self-contained browser web application:\n${parsed.data.prompt}${parsed.data.existingSummary ? `\n\nCurrent context:\n${parsed.data.existingSummary}` : ''}`,
      systemInstruction:
        'You are the principal software architect in ARK.VOID App Studio. Plan clean HTML/CSS/JS modular structure, clear user flows, data state, and realistic runtime verification checks.',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          architectureSummary: { type: 'string' },
          dataModel: { type: 'array', items: { type: 'string' } },
          userFlows: { type: 'array', items: { type: 'string' } },
          files: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                purpose: { type: 'string' },
              },
              required: ['name', 'purpose'],
            },
          },
          verificationChecks: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'summary', 'architectureSummary', 'dataModel', 'userFlows', 'files', 'verificationChecks'],
      },
    });
    res.json(plan);
  } catch (error) {
    console.error('[ARK.VOID /api/ai/dev-plan]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    res.status(info.status).json({ error: info.message });
  }
});

// Live, Honest Agent Step Executor (never fakes external side effects)
const AgentExecuteStepSchema = z.object({
  goal: z.string().min(3).max(2000),
  stepTitle: z.string().min(2).max(200),
  stepDescription: z.string().min(2).max(1200),
  tool: z.string().max(120),
  approved: z.boolean().default(false),
  requiresApproval: z.boolean().default(false),
  priorContext: z.string().max(6000).optional(),
});

const EXTERNAL_ACTION_RE = /\b(send\s+email|email|publish|deploy|purchase|buy|charge|delete\s+account|post\s+to|tweet|slack\s+message|webhook|push\s+to\s+github|git\s+push|drop\s+table|sms)\b/i;

app.post('/api/ai/agents/execute-step', rateLimit, async (req, res) => {
  const parsed = AgentExecuteStepSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid agent step execution request.' });
    return;
  }

  const startedAt = Date.now();
  const { goal, stepTitle, stepDescription, tool, approved, requiresApproval, priorContext } = parsed.data;

  if (requiresApproval && !approved) {
    res.status(409).json({
      status: 'awaiting-approval',
      output: 'Execution paused. Approve this checkpoint before running.',
      durationMs: Date.now() - startedAt,
    });
    return;
  }

  const combinedText = `${stepTitle} ${stepDescription} ${tool}`;
  const lowerTool = tool.toLowerCase();

  // Truthfully report when a step demands an unconnected external integration
  if (EXTERNAL_ACTION_RE.test(combinedText) && !/draft|plan|outline|prepare|write\s+copy|compose/i.test(stepTitle)) {
    res.json({
      status: 'blocked-integration-required',
      output:
        'This step requires an external service connector (e.g., email, deployment host, billing, or Git repository) that is not connected in this workspace. No external action was executed.',
      evidence: `Blocked safely before side effect on tool "${tool || 'external-action'}". Connect the target integration externally to perform this step.`,
      durationMs: Date.now() - startedAt,
    });
    return;
  }

  const toolCtx = {
    getProviders: () => aiGateway.getProviderSummaries(),
    getModels: () => aiGateway.listModels(),
  };

  try {
    // 1. Direct built-in diagnostic tool
    if (/inspect|diagnostic|capabilit|provider|health/i.test(lowerTool)) {
      const toolRes = await executeStructuredTool({ id: `ag-${startedAt}`, name: 'inspect_ark_capabilities', arguments: {} }, toolCtx);
      res.json({
        status: toolRes.ok ? 'succeeded' : 'failed',
        output: JSON.stringify(toolRes.result, null, 2),
        evidence: 'Executed live server tool inspect_ark_capabilities.',
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    // 2. Deterministic math expression extraction when math tool requested
    if (/math|calc|evaluate/i.test(lowerTool)) {
      const exprMatch = `${stepTitle} ${stepDescription}`.match(/([0-9().+\-*/^% ]{3,})/);
      if (exprMatch && /[+\-*/^%]/.test(exprMatch[1])) {
        const toolRes = await executeStructuredTool(
          { id: `ag-${startedAt}`, name: 'evaluate_math', arguments: { expression: exprMatch[1].trim() } },
          toolCtx,
        );
        if (toolRes.ok) {
          res.json({
            status: 'succeeded',
            output: `Computed result: ${String((toolRes.result as { value?: unknown }).value)} (expression: ${exprMatch[1].trim()})`,
            evidence: 'Executed live server tool evaluate_math.',
            durationMs: Date.now() - startedAt,
          });
          return;
        }
      }
    }

    // 3. Deterministic structured outline builder
    if (/outline|milestone/i.test(lowerTool) && !aiGateway.hasCloudTextProvider()) {
      const toolRes = await executeStructuredTool(
        { id: `ag-${startedAt}`, name: 'create_structured_outline', arguments: { goal: goal.slice(0, 200), phases: 4 } },
        toolCtx,
      );
      res.json({
        status: toolRes.ok ? 'succeeded' : 'failed',
        output: JSON.stringify(toolRes.result, null, 2),
        evidence: 'Executed live server tool create_structured_outline.',
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    // 4. Real cloud text / web research execution via AI gateway
    if (!aiGateway.hasCloudTextProvider()) {
      res.json({
        status: 'blocked-integration-required',
        output:
          'Cloud reasoning/research is not configured in this server environment (missing GEMINI_API_KEY). Add a key in Settings > Secrets to execute autonomous reasoning steps.',
        evidence: 'Verified server gateway has no cloud text adapter configured.',
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    const useWebSearch = /web|search|research|lookup|verify|source/i.test(combinedText);
    const result = await aiGateway.generateText({
      model: 'gemini-helium',
      prompt: [
        `Overall objective: ${goal}`,
        `Execute this single workflow step honestly and concretely:`,
        `Step title: ${stepTitle}`,
        `Description: ${stepDescription}`,
        `Assigned tool: ${tool || 'reasoning'}`,
        priorContext ? `Previous step outputs:\n${priorContext}` : '',
        'Return concrete findings, structured deliverable text, or analysis. Clearly label any assumption and NEVER claim to have modified external systems, sent emails, or deployed apps.',
      ]
        .filter(Boolean)
        .join('\n\n'),
      systemInstruction:
        'You are the ARK.VOID live step execution engine. Produce concise, verifiable deliverables in clean plain text or Markdown.',
      useWebSearch,
    });

    const sourceNote =
      result.sources && result.sources.length > 0
        ? `\n\nSources:\n${result.sources.slice(0, 5).map((s) => `- ${s.title || s.url}: ${s.url}`).join('\n')}`
        : '';

    res.json({
      status: 'succeeded',
      output: `${result.text}${sourceNote}`,
      evidence: useWebSearch
        ? `Executed via ${result.model} with web grounding (${result.sources.length} cited source${result.sources.length === 1 ? '' : 's'}).`
        : `Executed via ${result.model} on server gateway.`,
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    console.error('[ARK.VOID /api/ai/agents/execute-step]', error instanceof Error ? error.message : error);
    const info = mapErrorStatus(error);
    res.status(info.status >= 500 ? 500 : info.status).json({
      status: 'failed',
      output: info.message,
      evidence: 'Step failed on server execution.',
      durationMs: Date.now() - startedAt,
    });
  }
});

// Vite dev middleware OR static production assets
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARK.VOID server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ARK.VOID server:', err);
  process.exit(1);
});
