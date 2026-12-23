import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  MonitorUp,
  Send,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { streamVisionTurn } from '../lib/aiClient';
import { MarkdownView } from './MarkdownView';
import type { ChatMessage } from '../types/arkvoid';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface ScreenSharePanelProps {
  messages: ChatMessage[];
  visionConfigured: boolean;
  selectedModel: string;
  systemContext?: string;
  onAppendTurn: (userText: string, assistantText: string, meta: { provider: string; model: string; durationMs: number }) => void;
  onExitScreenMode: () => void;
}

export function ScreenSharePanel({
  messages,
  visionConfigured,
  selectedModel,
  systemContext,
  onAppendTurn,
  onExitScreenMode,
}: ScreenSharePanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [sharing, setSharing] = useState(false);
  const [question, setQuestion] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareSurfaceLabel, setShareSurfaceLabel] = useState<string>('Screen');

  const stopSharing = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setSharing(false);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recRef.current?.stop();
      stopSharing();
    };
  }, [stopSharing]);

  const startScreenShare = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError('Screen sharing is not supported in this browser or device.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        const settings = track.getSettings() as { displaySurface?: string };
        setShareSurfaceLabel(settings.displaySurface || 'Shared View');
        track.onended = () => {
          stopSharing();
        };
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setSharing(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Screen sharing permission was denied.';
      setError(`Screen share did not start: ${msg}`);
    }
  };

  const captureScreenFrame = (): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !sharing || video.videoWidth === 0) return null;
    const maxW = 1152;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  };

  const askAboutScreen = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || isAnalyzing) return;
    setError(null);

    if (!visionConfigured) {
      setError(
        'No cloud vision provider is configured on the server. Add GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY in server secrets to inspect shared screens.',
      );
      return;
    }

    const frame = captureScreenFrame();
    if (!frame) {
      setError('Start sharing a screen, window, or tab before asking a question.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setQuestion('');
    setStreamingReply('');
    setIsAnalyzing(true);
    let acc = '';
    let metaOut = { provider: '', model: '', durationMs: 0 };

    try {
      await streamVisionTurn({
        mode: 'screen',
        prompt: clean,
        frameDataUrl: frame,
        model: selectedModel,
        messages: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        systemContext,
        signal: controller.signal,
        onMeta: (m) => {
          metaOut.provider = m.provider;
          metaOut.model = m.model;
        },
        onDelta: (d) => {
          acc += d;
          setStreamingReply(acc);
        },
        onDone: (d) => {
          metaOut = { provider: d.provider, model: d.model, durationMs: d.durationMs };
        },
      });
      if (acc.trim()) {
        onAppendTurn(`[Screen] ${clean}`, acc.trim(), metaOut);
      }
      setStreamingReply('');
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Screen analysis failed.');
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleVoiceQuestion = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const RecCtor = getSpeechRecognitionCtor();
    if (!RecCtor) {
      setError('Speech recognition is unavailable in this browser. Type your question instead.');
      return;
    }
    const rec = new RecCtor();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (ev) => {
      const t = ev.results?.[0]?.[0]?.transcript?.trim();
      if (t) setQuestion(t);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6">
      <canvas ref={canvasRef} className="hidden" />

      {/* Explicit privacy explanation before sharing */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_48%,transparent)] px-3.5 py-2.5 text-xs text-[var(--ark-text-secondary)]" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ark-accent)]" />
          <p>
            You choose which screen, window, or browser tab to share. ARK.VOID never records secretly or stores screenshots — exactly one visible frame is sent only when you ask a question.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopSharing();
            onExitScreenMode();
          }}
          className="ark-btn shrink-0 border border-[var(--ark-border-strong)] px-3 py-1 text-[11px] text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
        >
          Back to Chat
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Obvious live sharing indicator */}
      {sharing && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-2 text-xs text-emerald-100" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Sharing active ({shareSurfaceLabel}) — stop anytime below or from your browser bar.
          </span>
          <button
            type="button"
            onClick={stopSharing}
            className="ark-btn inline-flex items-center gap-1.5 border border-rose-400/60 bg-rose-500/20 px-3 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-500/35"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop Sharing
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
        {/* Shared preview stage */}
        <div className="ark-surface relative flex min-h-[260px] flex-col items-center justify-center overflow-hidden p-4 sm:min-h-[340px]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`max-h-[380px] w-full rounded-lg object-contain transition-opacity ${
              sharing ? 'opacity-100' : 'pointer-events-none absolute opacity-0'
            }`}
          />
          {!sharing && (
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--ark-border-strong)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]">
                <MonitorUp className="h-6 w-6" />
              </div>
              <div>
                <p className="font-display text-base font-medium text-[var(--ark-text)]">
                  Share Your Screen
                </p>
                <p className="mt-1 max-w-sm text-xs text-[var(--ark-text-secondary)]">
                  Get live help debugging code, reviewing designs, or navigating any app right inside ARK.VOID.
                </p>
              </div>
              <button
                type="button"
                onClick={startScreenShare}
                className="ark-btn mt-1 inline-flex items-center gap-2 bg-[var(--ark-accent)] px-4 py-2 text-xs font-semibold text-[var(--ark-accent-contrast)] hover:opacity-90"
              >
                <MonitorUp className="h-3.5 w-3.5" />
                Start Screen Share
              </button>
            </div>
          )}
        </div>

        {/* Question box & replies */}
        <div className="ark-surface flex min-h-[260px] flex-col p-4">
          <p className="font-mono-data text-[10px] tracking-[0.2em] text-[var(--ark-accent)] uppercase">
            Screen Assistant
          </p>
          <div className="mt-2.5 flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs">
            {messages.slice(-6).map((m) => (
              <div
                key={m.id}
                className={`border px-3 py-2 ${
                  m.role === 'user'
                    ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                    : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_45%,transparent)] text-[var(--ark-text-secondary)]'
                }`}
                style={{ borderRadius: 'var(--ark-radius-sm)' }}
              >
                {m.role === 'assistant' ? (
                  <div className="text-xs leading-relaxed">
                    <MarkdownView content={m.content} />
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                )}
              </div>
            ))}
            {streamingReply && (
              <div className="border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)] px-3 py-2 text-[var(--ark-text)]" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
                <div className="mb-0.5 flex items-center gap-1.5 text-[9px] tracking-wider text-[var(--ark-accent)] uppercase">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" /> Inspecting Frame
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{streamingReply}</p>
              </div>
            )}
            {messages.length === 0 && !streamingReply && (
              <p className="text-[var(--ark-text-muted)]">
                Ask things like "Why is this layout overflowing?" or "Explain this error on my screen."
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askAboutScreen(question);
            }}
            className="mt-3 flex items-center gap-2 border-t border-[var(--ark-border)] pt-3"
          >
            <button
              type="button"
              onClick={toggleVoiceQuestion}
              aria-label="Ask by voice"
              className={`ark-btn inline-flex h-8 w-8 shrink-0 items-center justify-center border ${
                listening
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[var(--ark-border-strong)] text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
              }`}
            >
              {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about what's on your screen..."
              className="ark-composer min-w-0 flex-1 border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg)_60%,transparent)] px-3 py-2 text-xs text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
              style={{ borderRadius: 'var(--ark-btn-radius)' }}
            />
            <button
              type="submit"
              disabled={!question.trim() || isAnalyzing}
              aria-label="Analyze screen"
              className="ark-btn inline-flex h-8 w-8 shrink-0 items-center justify-center bg-[var(--ark-accent)] text-[var(--ark-accent-contrast)] disabled:opacity-40"
            >
              {isAnalyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
