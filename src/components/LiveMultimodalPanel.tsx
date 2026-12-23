import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Square,
  Volume2,
  VolumeX,
  AlertCircle,
  Info,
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

export interface LiveMultimodalPanelProps {
  messages: ChatMessage[];
  visionConfigured: boolean;
  selectedModel: string;
  systemContext?: string;
  onAppendTurn: (userText: string, assistantText: string, meta: { provider: string; model: string; durationMs: number }) => void;
  onEndSession: () => void;
}

export function LiveMultimodalPanel({
  messages,
  visionConfigured,
  selectedModel,
  systemContext,
  onAppendTurn,
  onEndSession,
}: LiveMultimodalPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [camActive, setCamActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [draft, setDraft] = useState('');
  const [liveAnswer, setLiveAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [statusLabel, setStatusLabel] = useState('Camera and microphone are off.');
  const [lastModelUsed, setLastModelUsed] = useState<string | null>(null);

  const stopSpeech = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setIsSpeaking(false);
  }, []);

  const stopMic = useCallback(() => {
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setMicActive(false);
    setAudioLevel(0);
  }, []);

  const stopCamera = useCallback(() => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeech();
      stopMic();
      stopCamera();
    };
  }, [stopCamera, stopMic, stopSpeech]);

  const speakText = useCallback(
    (text: string) => {
      if (ttsMuted || !('speechSynthesis' in window) || !text.trim()) return;
      stopSpeech();
      const utterance = new SpeechSynthesisUtterance(text.replace(/[#*`_]/g, ''));
      utterance.rate = 1.02;
      utterance.pitch = 1.0;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [stopSpeech, ttsMuted],
  );

  const toggleCamera = async () => {
    setError(null);
    if (camActive) {
      stopCamera();
      setStatusLabel('Camera stopped.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      camStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCamActive(true);
      setStatusLabel('Camera active — frames are only sent when you ask a question.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission was denied.';
      setError(`Could not start camera: ${msg}`);
    }
  };

  const captureCurrentFrame = (): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !camActive || video.videoWidth === 0) return null;
    const maxW = 640;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  };

  const sendLiveTurn = useCallback(
    async (promptText: string) => {
      const clean = promptText.trim();
      if (!clean || isThinking) return;
      setError(null);

      // Interrupt any active response / TTS before starting new turn
      stopSpeech();
      abortRef.current?.abort();

      if (!visionConfigured) {
        setError(
          'No cloud vision provider is configured on the server. Add GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY in server secrets to analyze live frames.',
        );
        return;
      }

      const frame = captureCurrentFrame();
      if (!frame) {
        setError('Turn on the camera first so ARK.VOID has a live frame to analyze.');
        return;
      }

      setDraft('');
      setLiveAnswer('');
      setIsThinking(true);
      setStatusLabel('Analyzing current camera frame...');

      const controller = new AbortController();
      abortRef.current = controller;
      let acc = '';
      let metaOut = { provider: '', model: '', durationMs: 0 };

      try {
        await streamVisionTurn({
          mode: 'live',
          prompt: clean,
          frameDataUrl: frame,
          model: selectedModel,
          messages: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          systemContext,
          signal: controller.signal,
          onMeta: (m) => {
            metaOut.provider = m.provider;
            metaOut.model = m.model;
            setLastModelUsed(`${m.providerLabel || m.provider} · ${m.model}`);
          },
          onDelta: (delta) => {
            acc += delta;
            setLiveAnswer(acc);
          },
          onDone: (d) => {
            metaOut = { provider: d.provider, model: d.model, durationMs: d.durationMs };
          },
        });
        if (acc.trim()) {
          onAppendTurn(clean, acc.trim(), metaOut);
          speakText(acc.trim());
        }
        setLiveAnswer('');
        setStatusLabel('Ready for your next question.');
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Live vision turn failed.');
        }
        setStatusLabel('Ready.');
      } finally {
        setIsThinking(false);
      }
    },
    [isThinking, messages, onAppendTurn, selectedModel, speakText, stopSpeech, systemContext, visionConfigured],
  );

  const toggleMic = async () => {
    setError(null);
    if (micActive) {
      stopMic();
      setStatusLabel(camActive ? 'Camera active · Mic muted.' : 'Camera and microphone are off.');
      return;
    }

    stopSpeech();

    // Start real Web Audio level meter
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = audioStream;
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          const ctx = new AudioCtor();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(audioStream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const pollLevel = () => {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i];
            setAudioLevel(Math.min(1, sum / (data.length * 80)));
            rafRef.current = requestAnimationFrame(pollLevel);
          };
          pollLevel();
        }
      }
    } catch (err) {
      setError(`Could not access microphone: ${err instanceof Error ? err.message : 'Permission denied'}`);
      return;
    }

    setMicActive(true);
    setStatusLabel('Listening... speak your question.');

    const RecCtor = getSpeechRecognitionCtor();
    if (RecCtor) {
      const rec = new RecCtor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (ev) => {
        const latest = ev.results[ev.results.length - 1];
        const transcript = latest?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setDraft(transcript);
          if ((latest as unknown as { isFinal?: boolean }).isFinal) {
            void sendLiveTurn(transcript);
          }
        }
      };
      rec.onerror = (ev) => {
        if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
          setError(`Voice recognition issue: ${ev.error}`);
        }
      };
      rec.onend = () => {
        setMicActive(false);
        setAudioLevel(0);
        micStreamRef.current?.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      };
      recRef.current = rec;
      try {
        rec.start();
      } catch {
        // ignore if already started
      }
    } else {
      setStatusLabel('Microphone meter active (use the text box to submit if browser speech recognition is unavailable).');
    }
  };

  const handleEndSession = () => {
    abortRef.current?.abort();
    stopSpeech();
    stopMic();
    stopCamera();
    onEndSession();
  };

  const recentTranscript = messages.slice(-6);

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6">
      <canvas ref={canvasRef} className="hidden" />

      {/* Honest multimodal disclosure */}
      <div className="flex items-start gap-2.5 border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_48%,transparent)] px-3.5 py-2.5 text-xs text-[var(--ark-text-secondary)]" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ark-accent)]" />
        <p>
          Live mode captures a single JPEG frame only when you send a spoken or typed question and routes it to your configured vision model
          {lastModelUsed ? ` (${lastModelUsed})` : ''}. Native bidirectional WebSocket streaming (<span className="font-mono-data">gemini-4-live</span>) requires an extended paid-tier setup.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        {/* Camera stage */}
        <div className="ark-surface relative flex min-h-[260px] flex-col justify-between overflow-hidden p-4 sm:min-h-[340px]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`absolute inset-0 h-full w-full object-cover transition-opacity ${
              camActive ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          />
          {!camActive && (
            <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--ark-border-strong)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]">
                <Camera className="h-6 w-6" />
              </div>
              <div>
                <p className="font-display text-base font-medium text-[var(--ark-text)]">
                  Live Camera Vision
                </p>
                <p className="mt-1 max-w-sm text-xs text-[var(--ark-text-secondary)]">
                  Start your camera only when ready. Nothing is recorded or uploaded automatically.
                </p>
              </div>
            </div>
          )}

          {/* Live status overlay */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-md">
              <span className={`h-1.5 w-1.5 rounded-full ${camActive ? 'bg-emerald-400' : 'bg-slate-400'}`} />
              {camActive ? 'Camera On' : 'Camera Off'}
            </span>
            <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[10px] text-white/85 backdrop-blur-md">
              {statusLabel}
            </span>
          </div>

          {/* Audio level visualizer */}
          {micActive && (
            <div className="relative z-10 mt-auto mb-2 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 backdrop-blur-md">
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[var(--ark-accent)] transition-all duration-75"
                  style={{ width: `${Math.max(8, Math.round(audioLevel * 100))}%` }}
                />
              </div>
            </div>
          )}

          {/* Live controls bar */}
          <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/12 bg-black/55 p-2 backdrop-blur-md">
            <button
              type="button"
              onClick={toggleCamera}
              className={`ark-btn inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors ${
                camActive
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {camActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
              {camActive ? 'Stop Camera' : 'Start Camera'}
            </button>

            <button
              type="button"
              onClick={toggleMic}
              className={`ark-btn inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors ${
                micActive
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {micActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {micActive ? 'Mute Mic' : 'Speak'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isSpeaking) stopSpeech();
                setTtsMuted((v) => !v);
              }}
              aria-label={ttsMuted ? 'Unmute spoken replies' : 'Mute spoken replies'}
              className="ark-btn inline-flex items-center gap-1.5 border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20"
            >
              {ttsMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {ttsMuted ? 'Voice Off' : 'Voice On'}
            </button>

            {isSpeaking && (
              <button
                type="button"
                onClick={stopSpeech}
                className="ark-btn inline-flex items-center gap-1.5 border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-200"
              >
                <Square className="h-3 w-3 fill-current" />
                Interrupt
              </button>
            )}

            <button
              type="button"
              onClick={handleEndSession}
              className="ark-btn inline-flex items-center gap-1.5 border border-rose-400/50 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/30"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              End Session
            </button>
          </div>
        </div>

        {/* Live transcript & question input */}
        <div className="ark-surface flex min-h-[260px] flex-col p-4">
          <p className="font-mono-data text-[10px] tracking-[0.2em] text-[var(--ark-accent)] uppercase">
            Live Transcript
          </p>
          <div className="mt-2.5 flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs">
            {recentTranscript.length === 0 && !liveAnswer && (
              <p className="text-[var(--ark-text-muted)]">
                Ask about anything visible on your camera. Your conversation stays synced with the active chat thread.
              </p>
            )}
            {recentTranscript.map((m) => (
              <div
                key={m.id}
                className={`border px-3 py-2 ${
                  m.role === 'user'
                    ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-text)]'
                    : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_45%,transparent)] text-[var(--ark-text-secondary)]'
                }`}
                style={{ borderRadius: 'var(--ark-radius-sm)' }}
              >
                <div className="mb-0.5 text-[9px] font-medium tracking-wider text-[var(--ark-text-muted)] uppercase">
                  {m.role === 'user' ? 'You' : m.model || 'ARK.VOID'}
                </div>
                {m.role === 'assistant' ? (
                  <div className="text-xs leading-relaxed">
                    <MarkdownView content={m.content} />
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                )}
              </div>
            ))}
            {liveAnswer && (
              <div className="border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-surface-solid)_55%,transparent)] px-3 py-2 text-[var(--ark-text)]" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
                <div className="mb-0.5 flex items-center gap-1.5 text-[9px] tracking-wider text-[var(--ark-accent)] uppercase">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" /> Responding
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{liveAnswer}</p>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendLiveTurn(draft);
            }}
            className="mt-3 flex items-center gap-2 border-t border-[var(--ark-border)] pt-3"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask about what's on camera..."
              className="ark-composer min-w-0 flex-1 border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg)_60%,transparent)] px-3 py-2 text-xs text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
              style={{ borderRadius: 'var(--ark-btn-radius)' }}
            />
            <button
              type="submit"
              disabled={!draft.trim() || isThinking}
              className="ark-btn inline-flex h-8 w-8 shrink-0 items-center justify-center bg-[var(--ark-accent)] text-[var(--ark-accent-contrast)] disabled:opacity-40"
              aria-label="Send live question"
            >
              {isThinking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
