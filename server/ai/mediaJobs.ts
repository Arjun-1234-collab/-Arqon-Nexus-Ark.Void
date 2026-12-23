import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

export type MediaJobKind = 'audio' | 'video';
export type MediaJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface MediaJobRecord {
  id: string;
  kind: MediaJobKind;
  model: string;
  status: MediaJobStatus;
  progressMessage: string;
  createdAt: number;
  updatedAt: number;
  prompt: string;
  durationSec: number;
  aspectRatio?: '16:9' | '9:16';
  resolution?: '360p' | '720p' | '1080p';
  outputFormat?: 'mp3' | 'wav';
  mimeType?: string;
  bytes?: Buffer;
  lyrics?: string;
  error?: string;
  requiresPaidTier?: boolean;
  fileName?: string;
}

export interface SafeMediaJobStatus {
  id: string;
  kind: MediaJobKind;
  model: string;
  status: MediaJobStatus;
  progressMessage: string;
  createdAt: number;
  updatedAt: number;
  durationSec: number;
  aspectRatio?: '16:9' | '9:16';
  resolution?: '360p' | '720p' | '1080p';
  outputFormat?: 'mp3' | 'wav';
  mimeType?: string;
  byteLength?: number;
  mediaUrl?: string;
  lyrics?: string;
  error?: string;
  requiresPaidTier?: boolean;
  fileName?: string;
}

const MAX_JOBS = 20;
const JOB_TTL_MS = 30 * 60 * 1000;
const MAX_MEDIA_BYTES = 120 * 1024 * 1024; // 120 MB safety guard per in-memory buffer

const jobStore = new Map<string, MediaJobRecord>();

function pruneJobs(): void {
  const now = Date.now();
  for (const [id, rec] of jobStore.entries()) {
    if (now - rec.updatedAt > JOB_TTL_MS) {
      jobStore.delete(id);
    }
  }
  while (jobStore.size > MAX_JOBS) {
    const oldest = Array.from(jobStore.values()).sort((a, b) => a.createdAt - b.createdAt)[0];
    if (!oldest) break;
    jobStore.delete(oldest.id);
  }
}

function getMediaBetaClient(apiKey?: string): GoogleGenAI | null {
  const trimmed = apiKey?.trim() ?? '';
  if (!trimmed) return null;
  return new GoogleGenAI({
    apiKey: trimmed,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: 300_000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function mapMediaError(error: unknown, model: string, kind: MediaJobKind): { message: string; requiresPaidTier: boolean } {
  const raw = error instanceof Error ? error.message : String(error ?? 'Unexpected media generation error.');
  if (/API_KEY_INVALID|not configured|missing/i.test(raw)) {
    return {
      requiresPaidTier: true,
      message: `No valid server API key is configured for ${model}. Attach a billing-enabled GEMINI_API_KEY in Settings > Secrets to generate real ${kind}.`,
    };
  }
  if (/PERMISSION_DENIED|billing|paid|402|403|401/i.test(raw)) {
    return {
      requiresPaidTier: true,
      message: `${model} requires a billing-enabled API key in Settings > Secrets. The current server credential is not authorized for ${kind} synthesis.`,
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      requiresPaidTier: true,
      message: `Quota reached for ${model}. Wait briefly or upgrade to a billing-enabled key in Settings > Secrets.`,
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      requiresPaidTier: true,
      message: `${model} is not enabled on this API key or environment yet. Real ${kind} generation requires access to ${model}.`,
    };
  }
  if (/safety|policy|blocked|content/i.test(raw)) {
    return {
      requiresPaidTier: false,
      message: `The ${kind} request was blocked by upstream safety filters. Revise the prompt and try again.`,
    };
  }
  return {
    requiresPaidTier: false,
    message: `Upstream ${model} request failed: ${raw.slice(0, 220)}`,
  };
}

function toSafeStatus(rec: MediaJobRecord): SafeMediaJobStatus {
  return {
    id: rec.id,
    kind: rec.kind,
    model: rec.model,
    status: rec.status,
    progressMessage: rec.progressMessage,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    durationSec: rec.durationSec,
    aspectRatio: rec.aspectRatio,
    resolution: rec.resolution,
    outputFormat: rec.outputFormat,
    mimeType: rec.mimeType,
    byteLength: rec.bytes?.length,
    mediaUrl: rec.status === 'completed' && rec.bytes ? `/api/ai/jobs/${rec.id}/media` : undefined,
    lyrics: rec.lyrics,
    error: rec.error,
    requiresPaidTier: rec.requiresPaidTier,
    fileName: rec.fileName,
  };
}

export function getMediaJobStatus(jobId: string): SafeMediaJobStatus | null {
  pruneJobs();
  const rec = jobStore.get(jobId);
  return rec ? toSafeStatus(rec) : null;
}

export function getMediaJobBinary(jobId: string): { bytes: Buffer; mimeType: string; fileName: string } | null {
  pruneJobs();
  const rec = jobStore.get(jobId);
  if (!rec || rec.status !== 'completed' || !rec.bytes || !rec.mimeType) return null;
  return {
    bytes: rec.bytes,
    mimeType: rec.mimeType,
    fileName: rec.fileName ?? `${rec.kind}-${rec.id}.${rec.mimeType.includes('wav') ? 'wav' : rec.kind === 'video' ? 'mp4' : 'mp3'}`,
  };
}

export function buildMusicPrompt(params: {
  prompt: string;
  genre: string;
  mood: string;
  instruments: string[];
  durationSec: number;
  mode: 'instrumental' | 'vocal';
  lyricsHint?: string;
}): string {
  const parts = [
    params.prompt.trim(),
    `Genre: ${params.genre}.`,
    `Mood: ${params.mood}.`,
    params.instruments.length > 0 ? `Primary instruments: ${params.instruments.join(', ')}.` : '',
    params.mode === 'instrumental'
      ? 'Strictly instrumental composition with no vocals or singing.'
      : 'Include expressive vocals suited to the mood and arrangement.',
    params.lyricsHint?.trim() ? `Lyrical theme/lines: ${params.lyricsHint.trim()}` : '',
    `Target duration: approximately ${params.durationSec} seconds with a cohesive intro, evolving arrangement, and clean ending.`,
  ].filter(Boolean);
  return parts.join(' ');
}

export function startMusicJob(params: {
  apiKey?: string;
  prompt: string;
  genre: string;
  mood: string;
  instruments: string[];
  durationSec: number;
  mode: 'instrumental' | 'vocal';
  outputFormat: 'mp3' | 'wav';
  lyricsHint?: string;
}): SafeMediaJobStatus {
  pruneJobs();
  const id = `aud-${crypto.randomBytes(8).toString('hex')}`;
  const model = params.durationSec <= 30 ? 'lyria-3-clip-preview' : 'lyria-4';
  const now = Date.now();
  const client = getMediaBetaClient(params.apiKey);

  const rec: MediaJobRecord = {
    id,
    kind: 'audio',
    model,
    status: client ? 'running' : 'failed',
    progressMessage: client
      ? `Composing audio with ${model}…`
      : `No server API key configured for ${model}.`,
    createdAt: now,
    updatedAt: now,
    prompt: params.prompt,
    durationSec: params.durationSec,
    outputFormat: params.outputFormat,
    requiresPaidTier: !client,
    error: client
      ? undefined
      : `Live music synthesis uses ${model} on a billing-enabled API key. Configure GEMINI_API_KEY in Settings > Secrets. No fake audio was returned.`,
  };
  jobStore.set(id, rec);

  if (client) {
    const composedPrompt = buildMusicPrompt(params);
    void (async () => {
      try {
        // Strictly no system_instruction, thinking_config, tools, or images on Lyria models
        const reqPayload: Record<string, unknown> = {
          model,
          input: composedPrompt,
          background: false,
          stream: false,
          store: false,
        };
        if (params.outputFormat === 'wav') {
          reqPayload.response_format = { type: 'audio', mime_type: 'audio/wav' };
        }

        const interaction = (await client.interactions.create(reqPayload as never)) as {
          output_audio?: { data?: string; mime_type?: string; uri?: string };
          output_text?: string;
          steps?: Array<{
            type?: string;
            content?: Array<{ type?: string; data?: string; mime_type?: string; text?: string; uri?: string }>;
          }>;
        };

        let audioBase64: string | undefined = interaction.output_audio?.data;
        let mimeType = interaction.output_audio?.mime_type || (params.outputFormat === 'wav' ? 'audio/wav' : 'audio/mpeg');
        let lyrics = interaction.output_text?.trim() || undefined;
        let audioUri = interaction.output_audio?.uri;

        if ((!audioBase64 && !audioUri) && Array.isArray(interaction.steps)) {
          for (const step of interaction.steps) {
            if (!Array.isArray(step.content)) continue;
            for (const block of step.content) {
              if (block.type === 'audio' && block.data) {
                audioBase64 = block.data;
                if (block.mime_type) mimeType = block.mime_type;
              } else if (block.type === 'audio' && block.uri) {
                audioUri = block.uri;
                if (block.mime_type) mimeType = block.mime_type;
              } else if (block.type === 'text' && block.text && !lyrics) {
                lyrics = block.text.trim();
              }
            }
          }
        }

        let buffer: Buffer | null = null;
        if (audioBase64) {
          buffer = Buffer.from(audioBase64, 'base64');
        } else if (audioUri && params.apiKey) {
          const parsedUrl = new URL(audioUri);
          if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'generativelanguage.googleapis.com') {
            throw new Error('Blocked unexpected upstream audio URI host.');
          }
          const dl = await fetch(audioUri, {
            headers: { 'x-goog-api-key': params.apiKey.trim() },
          });
          if (!dl.ok) throw new Error(`Failed downloading generated audio (HTTP ${dl.status}).`);
          const arr = await dl.arrayBuffer();
          buffer = Buffer.from(arr);
        }

        if (!buffer || buffer.length === 0) {
          throw new Error(`No audio payload was returned by ${model}.`);
        }
        if (buffer.length > MAX_MEDIA_BYTES) {
          throw new Error('Generated audio exceeded the server memory limit.');
        }

        const ext = mimeType.includes('wav') ? 'wav' : 'mp3';
        rec.bytes = buffer;
        rec.mimeType = mimeType;
        rec.lyrics = lyrics;
        rec.fileName = `arkvoid-${id}.${ext}`;
        rec.status = 'completed';
        rec.progressMessage = `Audio ready (${(buffer.length / (1024 * 1024)).toFixed(1)} MB ${ext.toUpperCase()})`;
        rec.updatedAt = Date.now();
      } catch (err) {
        const mapped = mapMediaError(err, model, 'audio');
        console.error(`[ARK.VOID mediaJobs/${model}]`, err instanceof Error ? err.message : err);
        rec.status = 'failed';
        rec.error = mapped.message;
        rec.requiresPaidTier = mapped.requiresPaidTier;
        rec.progressMessage = 'Audio generation unavailable.';
        rec.updatedAt = Date.now();
      }
    })();
  }

  return toSafeStatus(rec);
}

export function startVideoJob(params: {
  apiKey?: string;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  resolution: '360p' | '720p' | '1080p';
}): SafeMediaJobStatus {
  pruneJobs();
  const id = `vid-${crypto.randomBytes(8).toString('hex')}`;
  const model = 'gemini-omni-1.2-flash';
  const clampedDuration = Math.min(15, Math.max(3, Math.round(params.durationSec)));
  const now = Date.now();
  const client = getMediaBetaClient(params.apiKey);

  const rec: MediaJobRecord = {
    id,
    kind: 'video',
    model,
    status: client ? 'running' : 'failed',
    progressMessage: client
      ? `Rendering ${clampedDuration}s ${params.resolution} clip with ${model}…`
      : `No server API key configured for ${model}.`,
    createdAt: now,
    updatedAt: now,
    prompt: params.prompt,
    durationSec: clampedDuration,
    aspectRatio: params.aspectRatio,
    resolution: params.resolution,
    requiresPaidTier: !client,
    error: client
      ? undefined
      : `Real video clip rendering uses ${model} on a billing-enabled API key. Configure GEMINI_API_KEY in Settings > Secrets. No placeholder video was substituted.`,
  };
  jobStore.set(id, rec);

  if (client) {
    void (async () => {
      try {
        const interaction = (await client.interactions.create({
          model,
          input: params.prompt.trim(),
          response_format: {
            type: 'video',
            aspect_ratio: params.aspectRatio,
            duration: `${clampedDuration}s`,
            resolution: params.resolution,
          },
          background: false,
          stream: false,
          store: false,
        } as never)) as {
          output_video?: { uri?: string; data?: string; mime_type?: string };
          steps?: Array<{
            type?: string;
            content?: Array<{ type?: string; uri?: string; data?: string; mime_type?: string }>;
          }>;
        };

        let videoBase64 = interaction.output_video?.data;
        let videoUri = interaction.output_video?.uri;
        let mimeType = interaction.output_video?.mime_type || 'video/mp4';

        if (!videoBase64 && !videoUri && Array.isArray(interaction.steps)) {
          for (const step of interaction.steps) {
            if (!Array.isArray(step.content)) continue;
            for (const block of step.content) {
              if (block.type === 'video' && (block.data || block.uri)) {
                videoBase64 = block.data;
                videoUri = block.uri;
                if (block.mime_type) mimeType = block.mime_type;
                break;
              }
            }
          }
        }

        let buffer: Buffer | null = null;
        if (videoBase64) {
          buffer = Buffer.from(videoBase64, 'base64');
        } else if (videoUri && params.apiKey) {
          const parsedUrl = new URL(videoUri);
          if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'generativelanguage.googleapis.com') {
            throw new Error('Blocked unexpected upstream video URI host.');
          }
          const dl = await fetch(videoUri, {
            headers: { 'x-goog-api-key': params.apiKey.trim() },
          });
          if (!dl.ok) throw new Error(`Failed downloading generated video (HTTP ${dl.status}).`);
          const arr = await dl.arrayBuffer();
          buffer = Buffer.from(arr);
        }

        if (!buffer || buffer.length === 0) {
          throw new Error(`No video payload was returned by ${model}.`);
        }
        if (buffer.length > MAX_MEDIA_BYTES) {
          throw new Error('Generated video exceeded the server memory limit.');
        }

        rec.bytes = buffer;
        rec.mimeType = mimeType;
        rec.fileName = `arkvoid-${id}.mp4`;
        rec.status = 'completed';
        rec.progressMessage = `Clip rendered (${(buffer.length / (1024 * 1024)).toFixed(1)} MB MP4)`;
        rec.updatedAt = Date.now();
      } catch (err) {
        const mapped = mapMediaError(err, model, 'video');
        console.error(`[ARK.VOID mediaJobs/${model}]`, err instanceof Error ? err.message : err);
        rec.status = 'failed';
        rec.error = mapped.message;
        rec.requiresPaidTier = mapped.requiresPaidTier;
        rec.progressMessage = 'Video clip rendering unavailable.';
        rec.updatedAt = Date.now();
      }
    })();
  }

  return toSafeStatus(rec);
}
