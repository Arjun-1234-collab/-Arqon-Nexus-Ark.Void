import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Download,
  FileAudio,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  generateAudioPlan,
  pollMediaJob,
  startMusicGeneration,
} from '../lib/aiClient';
import type { MediaJobStatus, WorkspaceProject } from '../types/arkvoid';

interface AudioScreenProps {
  onSaveProject: (project: WorkspaceProject) => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

const GENRES = [
  'Ambient Electronic',
  'Cinematic Score',
  'Lo-Fi Beats',
  'Neo-Classical',
  'Synthwave',
  'Acoustic Indie',
  'Deep House',
  'Industrial',
];

const MOODS = ['Focused', 'Atmospheric', 'Euphoric', 'Melancholic', 'Tense', 'Warm', 'Minimal'];

const INSTRUMENT_OPTIONS = [
  'Analog Synth',
  'Grand Piano',
  'Strings',
  'Sub Bass',
  'Modular Arpeggio',
  'Brushed Drums',
  'Electric Guitar',
  'Choir Pads',
  'Cello',
  'Flute',
];

const DURATION_OPTIONS = [
  { label: '30s clip', value: 30, modelHint: 'lyria-3-clip-preview' },
  { label: '60s', value: 60, modelHint: 'lyria-4' },
  { label: '120s', value: 120, modelHint: 'lyria-4' },
  { label: '180s', value: 180, modelHint: 'lyria-4' },
];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function AudioScreen({
  onSaveProject,
  pendingPrompt,
  onConsumePendingPrompt,
}: AudioScreenProps) {
  const [prompt, setPrompt] = useState('');
  const [genre, setGenre] = useState(GENRES[0]);
  const [mood, setMood] = useState(MOODS[0]);
  const [instruments, setInstruments] = useState<string[]>(['Analog Synth', 'Grand Piano']);
  const [durationSec, setDurationSec] = useState(30);
  const [mode, setMode] = useState<'instrumental' | 'vocal'>('instrumental');
  const [outputFormat, setOutputFormat] = useState<'mp3' | 'wav'>('mp3');
  const [lyricsHint, setLyricsHint] = useState('');

  // Real audio synthesis job state
  const [activeJob, setActiveJob] = useState<MediaJobStatus | null>(null);
  const [generating, setGenerating] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<MediaJobStatus[]>([]);

  // Optional text arrangement helper (clearly separated from audio generation)
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [planningBlueprint, setPlanningBlueprint] = useState(false);
  const [blueprint, setBlueprint] = useState<{
    title: string;
    bpm: number;
    keySignature: string;
    conceptSummary: string;
    instruments: string[];
    sections: Array<{ name: string; timeRange: string; description: string }>;
    lyriaPrompt: string;
  } | null>(null);

  // Audio player & Web Audio visualizer refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);

  useEffect(() => {
    if (pendingPrompt) {
      setPrompt(pendingPrompt);
      onConsumePendingPrompt?.();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  // Poll active background job until completed or failed
  useEffect(() => {
    if (!activeJob || activeJob.status !== 'running') return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const updated = await pollMediaJob(activeJob.id);
        if (cancelled) return;
        setActiveJob(updated);
        if (updated.status === 'completed') {
          setGenerating(false);
          setHistory((prev) => [updated, ...prev.filter((j) => j.id !== updated.id)].slice(0, 8));
        } else if (updated.status === 'failed') {
          setGenerating(false);
          setError(updated.error || 'Audio generation failed.');
        }
      } catch (err) {
        if (!cancelled) {
          setGenerating(false);
          setError(err instanceof Error ? err.message : 'Lost connection to audio job.');
        }
      }
    }, 2400);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeJob]);

  // Web Audio spectrum visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accent = getComputedStyle(document.documentElement)
      .getPropertyValue('--ark-accent')
      .trim() || '#10b981';

    const drawIdle = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const bars = 64;
      const gap = 3;
      const barW = (w - gap * (bars - 1)) / bars;
      ctx.fillStyle = accent;
      for (let i = 0; i < bars; i++) {
        const env = Math.sin((i / bars) * Math.PI);
        const barH = Math.max(3, env * 14);
        ctx.globalAlpha = 0.16 + env * 0.18;
        ctx.fillRect(i * (barW + gap), (h - barH) / 2, barW, barH);
      }
      ctx.globalAlpha = 1;
    };

    const analyser = analyserRef.current;
    if (!isPlaying || !analyser) {
      drawIdle();
      return;
    }

    const bins = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteFrequencyData(bins);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const bars = 64;
      const gap = 3;
      const barW = (w - gap * (bars - 1)) / bars;
      ctx.fillStyle = accent;
      for (let i = 0; i < bars; i++) {
        const sample = bins[Math.floor((i / bars) * bins.length * 0.72)] / 255;
        const barH = Math.max(4, sample * (h - 10));
        ctx.globalAlpha = 0.35 + sample * 0.65;
        ctx.fillRect(i * (barW + gap), (h - barH) / 2, barW, barH);
      }
      ctx.globalAlpha = 1;
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, activeJob?.mediaUrl]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const ensureAudioGraph = () => {
    const el = audioRef.current;
    if (!el || sourceRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const src = ctx.createMediaElementSource(el);
      src.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceRef.current = src;
    } catch {
      // Fallback: playback still works via native HTML5 audio element
    }
  };

  const toggleInstrument = (item: string) => {
    setInstruments((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 8 ? [...prev, item] : prev,
    );
  };

  const handleGenerateAudio = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    setSavedNotice(null);
    setIsPlaying(false);
    try {
      const job = await startMusicGeneration({
        prompt: prompt.trim(),
        genre,
        mood,
        instruments,
        durationSec,
        mode,
        outputFormat,
        lyricsHint: mode === 'vocal' ? lyricsHint.trim() || undefined : undefined,
      });
      setActiveJob(job);
      if (job.status === 'failed') {
        setGenerating(false);
        setError(job.error || 'Music generation is unavailable in this environment.');
      } else if (job.status === 'completed') {
        setGenerating(false);
        setHistory((prev) => [job, ...prev.filter((j) => j.id !== job.id)].slice(0, 8));
      }
    } catch (err) {
      setGenerating(false);
      setError(err instanceof Error ? err.message : 'Could not start music generation.');
    }
  };

  const handleGenerateBlueprint = async () => {
    if (!prompt.trim() || planningBlueprint) return;
    setPlanningBlueprint(true);
    setError(null);
    try {
      const plan = await generateAudioPlan({
        prompt: prompt.trim(),
        genre,
        mood,
        durationSec,
      });
      setBlueprint(plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate arrangement blueprint.');
    } finally {
      setPlanningBlueprint(false);
    }
  };

  const togglePlayPause = async () => {
    const el = audioRef.current;
    if (!el || !activeJob?.mediaUrl) return;
    ensureAudioGraph();
    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }
    if (el.paused) {
      await el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (val: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = val;
    setCurrentTime(val);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (audioRef.current) audioRef.current.volume = val;
  };

  const handleSaveToProjects = () => {
    if (!activeJob && !blueprint) return;
    const now = new Date().toISOString();
    onSaveProject({
      id: `proj-audio-${Date.now()}`,
      title: blueprint?.title || `${genre} · ${mood}`,
      type: 'audio',
      description: activeJob?.status === 'completed'
        ? `Generated ${activeJob.outputFormat?.toUpperCase()} audio (${activeJob.durationSec}s via ${activeJob.model}).`
        : prompt.trim().slice(0, 140),
      status: activeJob?.status === 'completed' ? 'active' : 'draft',
      payload: {
        prompt,
        genre,
        mood,
        instruments,
        durationSec,
        mode,
        outputFormat,
        jobId: activeJob?.id,
        model: activeJob?.model,
        hasRenderedAudio: activeJob?.status === 'completed',
        blueprint,
      },
      createdAt: now,
      updatedAt: now,
    });
    setSavedNotice('Saved to Projects.');
  };

  const selectedModel = durationSec <= 30 ? 'lyria-3-clip-preview' : 'lyria-4';
  const hasRealAudio = activeJob?.status === 'completed' && Boolean(activeJob.mediaUrl);

  return (
    <div className="mx-auto max-w-6xl space-y-10 pb-8">
      {/* Open spatial heading — no surrounding box */}
      <header className="space-y-2 border-b border-[var(--ark-border)] pb-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
              Music Studio · {selectedModel}
            </p>
            <h1 className="mt-1 font-display text-3xl font-light tracking-tight text-[var(--ark-text)] sm:text-4xl">
              Generate real playable audio
            </h1>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-[var(--ark-text-secondary)]">
            Describe the sound you want, choose instrumentation and duration, and click{' '}
            <strong className="font-medium text-[var(--ark-text)]">Generate audio</strong>. Rendered tracks play and download directly on the right.
          </p>
        </div>
      </header>

      {/* Open 2-column sculptural workspace — separated by whitespace and a single hairline */}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-12">
        {/* Left: Composition Controls */}
        <section className="space-y-6">
          <div className="space-y-2">
            <label
              htmlFor="audio-prompt"
              className="block text-[11px] font-medium tracking-[0.14em] text-[var(--ark-text-secondary)] uppercase"
            >
              Composition brief
            </label>
            <textarea
              id="audio-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Warm analog synth arpeggios rising over deep sub-bass and crisp brushed percussion, evolving from sparse stillness into a wide cinematic crescendo…"
              className="w-full resize-none rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-4 py-3.5 text-sm leading-relaxed text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="audio-genre" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Genre
              </label>
              <select
                id="audio-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_80%,transparent)] px-3.5 py-2.5 text-sm text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g} className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="audio-mood" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Mood
              </label>
              <select
                id="audio-mood"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full rounded-xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_80%,transparent)] px-3.5 py-2.5 text-sm text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
              >
                {MOODS.map((m) => (
                  <option key={m} value={m} className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
              Instruments ({instruments.length}/8)
            </span>
            <div className="flex flex-wrap gap-2">
              {INSTRUMENT_OPTIONS.map((item) => {
                const active = instruments.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInstrument(item)}
                    className={`rounded-full px-3 py-1.5 text-xs transition-colors ${
                      active
                        ? 'bg-[var(--ark-accent-soft)] text-[var(--ark-text)] ring-1 ring-[var(--ark-accent-border)]'
                        : 'text-[var(--ark-text-secondary)] ring-1 ring-[var(--ark-border)] hover:text-[var(--ark-text)] hover:ring-[var(--ark-border-strong)]'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[var(--ark-border)] pt-5 sm:grid-cols-3">
            <div className="space-y-1.5">
              <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Duration
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDurationSec(opt.value)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                      durationSec === opt.value
                        ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)] ring-1 ring-[var(--ark-accent-border)]'
                        : 'text-[var(--ark-text-secondary)] ring-1 ring-[var(--ark-border)] hover:text-[var(--ark-text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Mode
              </span>
              <div className="flex gap-1.5">
                {(['instrumental', 'vocal'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs capitalize transition-colors ${
                      mode === m
                        ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)] ring-1 ring-[var(--ark-accent-border)]'
                        : 'text-[var(--ark-text-secondary)] ring-1 ring-[var(--ark-border)] hover:text-[var(--ark-text)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Format
              </span>
              <div className="flex gap-1.5">
                {(['mp3', 'wav'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setOutputFormat(fmt)}
                    className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs uppercase transition-colors ${
                      outputFormat === fmt
                        ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)] ring-1 ring-[var(--ark-accent-border)]'
                        : 'text-[var(--ark-text-secondary)] ring-1 ring-[var(--ark-border)] hover:text-[var(--ark-text)]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {mode === 'vocal' && (
            <div className="space-y-1.5">
              <label htmlFor="audio-lyrics" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Optional lyric theme or lines
              </label>
              <textarea
                id="audio-lyrics"
                rows={2}
                value={lyricsHint}
                onChange={(e) => setLyricsHint(e.target.value)}
                placeholder="Write a theme, hook, or short verse…"
                className="w-full resize-none rounded-xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-3.5 py-2.5 text-sm text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={!prompt.trim() || generating}
              onClick={handleGenerateAudio}
              className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium disabled:opacity-45"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileAudio className="h-4 w-4" />}
              {generating ? 'Synthesizing audio…' : 'Generate audio'}
            </button>

            <span className="text-[11px] text-[var(--ark-text-muted)]">
              Calls <span className="font-mono-data">{selectedModel}</span> · real {outputFormat.toUpperCase()} output
            </span>
          </div>
        </section>

        {/* Right: Audio Playback & Waveform Stage */}
        <section className="flex flex-col gap-6 border-t border-[var(--ark-border)] pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--ark-text-muted)] uppercase">
                Audio stage
              </span>
              {activeJob && (
                <span className="font-mono-data text-[10px] tracking-[0.12em] text-[var(--ark-text-secondary)] uppercase">
                  {activeJob.status} · {activeJob.model}
                </span>
              )}
            </div>

            {/* Waveform canvas stage */}
            <div className="relative overflow-hidden rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_62%,transparent)] px-5 py-7">
              <canvas
                ref={canvasRef}
                width={640}
                height={110}
                className="h-28 w-full"
                aria-label="Audio spectrum visualizer"
              />

              {!hasRealAudio && !generating && (
                <div className="mt-2 text-center">
                  <p className="text-xs text-[var(--ark-text-secondary)]">
                    No audio track rendered yet. Click <strong className="font-medium text-[var(--ark-text)]">Generate audio</strong> to synthesize a playable {outputFormat.toUpperCase()} file.
                  </p>
                </div>
              )}

              {generating && (
                <div className="mt-3 flex items-center justify-center gap-2 text-xs text-[var(--ark-accent)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{activeJob?.progressMessage || `Synthesizing via ${selectedModel}…`}</span>
                </div>
              )}
            </div>

            {/* Real HTML5 Audio Player Controls */}
            {hasRealAudio && activeJob?.mediaUrl && (
              <div className="space-y-4 border-b border-[var(--ark-border)] pb-5">
                <audio
                  ref={audioRef}
                  src={activeJob.mediaUrl}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => {
                    setAudioDuration(e.currentTarget.duration);
                    e.currentTarget.volume = volume;
                  }}
                  onEnded={() => setIsPlaying(false)}
                  preload="metadata"
                />

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ark-accent)] text-[#050608] transition-transform hover:scale-105"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                  </button>

                  <div className="flex flex-1 flex-col gap-1.5">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(audioDuration, 1)}
                      step={0.1}
                      value={currentTime}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      aria-label="Seek audio position"
                      className="h-1 w-full cursor-pointer appearance-none rounded-full bg-[var(--ark-border-strong)] accent-[var(--ark-accent)]"
                    />
                    <div className="flex justify-between font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                      <span>{formatTime(currentTime)}</span>
                      <span>{formatTime(audioDuration || activeJob.durationSec)}</span>
                    </div>
                  </div>

                  <div className="hidden items-center gap-2 sm:flex">
                    <Volume2 className="h-3.5 w-3.5 text-[var(--ark-text-muted)]" />
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      aria-label="Volume"
                      className="h-1 w-16 cursor-pointer appearance-none rounded-full bg-[var(--ark-border-strong)] accent-[var(--ark-accent)]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={activeJob.mediaUrl}
                    download={activeJob.fileName || `arkvoid-track.${outputFormat}`}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-4 py-1.5 text-xs text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download {activeJob.outputFormat?.toUpperCase() || outputFormat.toUpperCase()}
                  </a>
                  <button
                    type="button"
                    onClick={handleSaveToProjects}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border)] px-4 py-1.5 text-xs text-[var(--ark-text-secondary)] transition-colors hover:text-[var(--ark-text)]"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save to Projects
                  </button>
                  {savedNotice && <span className="text-xs text-[var(--ark-accent)]">{savedNotice}</span>}
                </div>

                {activeJob.lyrics && (
                  <div className="space-y-1 pt-2">
                    <p className="text-[10px] tracking-[0.16em] text-[var(--ark-text-muted)] uppercase">
                      Generated notes / lyrics
                    </p>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                      {activeJob.lyrics}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Honest integration / billing error message (never fakes audio) */}
            {error && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs leading-relaxed text-[var(--ark-text)]">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="space-y-1.5">
                    <p className="font-medium">
                      {activeJob?.requiresPaidTier
                        ? 'Billing-enabled media key required for audio synthesis'
                        : 'Audio generation notice'}
                    </p>
                    <p className="text-[var(--ark-text-secondary)]">{error}</p>
                    <p className="text-[11px] text-[var(--ark-text-muted)]">
                      No placeholder audio or text description was substituted for the requested audio track.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Optional collapsible Arrangement Blueprint helper */}
          <div className="border-t border-[var(--ark-border)] pt-5">
            <button
              type="button"
              onClick={() => setShowBlueprint((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <div>
                <p className="text-xs font-medium text-[var(--ark-text)]">
                  Optional text preparation: Arrangement blueprint
                </p>
                <p className="text-[11px] text-[var(--ark-text-muted)]">
                  Draft BPM, key signature, and section structure before rendering audio. This does not produce sound.
                </p>
              </div>
              {showBlueprint ? (
                <ChevronUp className="h-4 w-4 text-[var(--ark-text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--ark-text-muted)]" />
              )}
            </button>

            {showBlueprint && (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!prompt.trim() || planningBlueprint}
                    onClick={handleGenerateBlueprint}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-4 py-1.5 text-xs text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)] disabled:opacity-45"
                  >
                    {planningBlueprint ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[var(--ark-accent)]" />}
                    Draft text blueprint
                  </button>
                  {blueprint && (
                    <button
                      type="button"
                      onClick={() => setPrompt(blueprint.lyriaPrompt)}
                      className="text-xs text-[var(--ark-accent)] hover:underline"
                    >
                      Use blueprint prompt for audio
                    </button>
                  )}
                </div>

                {blueprint && (
                  <div className="space-y-3 border-l border-[var(--ark-accent-border)] pl-4 text-xs">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="font-display text-sm font-medium text-[var(--ark-text)]">
                        {blueprint.title}
                      </span>
                      <span className="font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                        {blueprint.bpm} BPM · {blueprint.keySignature}
                      </span>
                    </div>
                    <p className="leading-relaxed text-[var(--ark-text-secondary)]">
                      {blueprint.conceptSummary}
                    </p>
                    <div className="space-y-1.5 pt-1">
                      {blueprint.sections.map((s) => (
                        <div key={`${s.name}-${s.timeRange}`} className="flex gap-3 text-[11px]">
                          <span className="w-16 shrink-0 font-mono-data text-[var(--ark-text-muted)]">
                            {s.timeRange}
                          </span>
                          <span className="text-[var(--ark-text)]">{s.name}:</span>
                          <span className="text-[var(--ark-text-secondary)]">{s.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Session render history */}
          {history.length > 0 && (
            <div className="space-y-2 border-t border-[var(--ark-border)] pt-5">
              <p className="text-[10px] tracking-[0.16em] text-[var(--ark-text-muted)] uppercase">
                Rendered this session
              </p>
              <div className="divide-y divide-[var(--ark-border)]">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveJob(item);
                      setError(null);
                      setIsPlaying(false);
                    }}
                    className="flex w-full items-center justify-between py-2.5 text-left text-xs text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]"
                  >
                    <span className="truncate pr-3">{item.fileName || item.id}</span>
                    <span className="shrink-0 font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                      {item.durationSec}s · {item.outputFormat?.toUpperCase()}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
