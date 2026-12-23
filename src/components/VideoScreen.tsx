import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Download,
  Film,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  generateVideoPlan,
  pollMediaJob,
  startVideoGeneration,
} from '../lib/aiClient';
import type { VideoScene, WorkspaceProject } from '../types/arkvoid';

interface VideoScreenProps {
  onSaveProject: (project: WorkspaceProject) => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

type StageId = 'brief' | 'storyboard' | 'render' | 'export';

const STAGES: Array<{ id: StageId; label: string }> = [
  { id: 'brief', label: 'Brief' },
  { id: 'storyboard', label: 'Storyboard (Optional)' },
  { id: 'render', label: 'Render Clips' },
  { id: 'export', label: 'Export' },
];

export function VideoScreen({
  onSaveProject,
  pendingPrompt,
  onConsumePendingPrompt,
}: VideoScreenProps) {
  const [stage, setStage] = useState<StageId>('render');
  const [brief, setBrief] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [resolution, setResolution] = useState<'360p' | '720p' | '1080p'>('720p');
  const [targetMinutes, setTargetMinutes] = useState(1);

  const [projectTitle, setProjectTitle] = useState('Untitled Video Sequence');
  const [logline, setLogline] = useState('');
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [scenes, setScenes] = useState<VideoScene[]>([
    {
      id: 'scene-initial',
      title: 'Opening shot',
      durationSec: 6,
      visualPrompt: '',
      voiceover: '',
      transition: 'crossfade',
      audioCue: '',
      status: 'planned',
      resolution: '720p',
    },
  ]);
  const [activeSceneId, setActiveSceneId] = useState<string>('scene-initial');

  useEffect(() => {
    if (pendingPrompt) {
      setBrief(pendingPrompt);
      setScenes((prev) =>
        prev.map((s, idx) => (idx === 0 && !s.visualPrompt ? { ...s, visualPrompt: pendingPrompt } : s)),
      );
      onConsumePendingPrompt?.();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  // Poll any scenes currently rendering on the backend
  useEffect(() => {
    const renderingScenes = scenes.filter((s) => s.status === 'rendering' && s.clipJobId);
    if (renderingScenes.length === 0) return;

    let cancelled = false;
    const timer = window.setInterval(async () => {
      for (const sc of renderingScenes) {
        if (!sc.clipJobId) continue;
        try {
          const status = await pollMediaJob(sc.clipJobId);
          if (cancelled) return;
          if (status.status === 'completed' && status.mediaUrl) {
            setScenes((prev) =>
              prev.map((row) =>
                row.id === sc.id
                  ? { ...row, status: 'rendered', clipUrl: status.mediaUrl, clipError: undefined }
                  : row,
              ),
            );
          } else if (status.status === 'failed') {
            setScenes((prev) =>
              prev.map((row) =>
                row.id === sc.id
                  ? {
                      ...row,
                      status: 'failed',
                      clipError: status.error || 'Video clip rendering failed.',
                      requiresPaidTier: status.requiresPaidTier,
                    }
                  : row,
              ),
            );
          }
        } catch (err) {
          if (!cancelled) {
            setScenes((prev) =>
              prev.map((row) =>
                row.id === sc.id
                  ? {
                      ...row,
                      status: 'failed',
                      clipError: err instanceof Error ? err.message : 'Lost connection to render job.',
                    }
                  : row,
              ),
            );
          }
        }
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [scenes]);

  const activeScene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0];
  const renderedCount = scenes.filter((s) => s.status === 'rendered' && s.clipUrl).length;
  const totalSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  const updateScene = (id: string, patch: Partial<VideoScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleAddScene = () => {
    const newId = `scene-${Date.now()}`;
    setScenes((prev) => [
      ...prev,
      {
        id: newId,
        title: `Scene ${prev.length + 1}`,
        durationSec: 6,
        visualPrompt: '',
        voiceover: '',
        transition: 'crossfade',
        audioCue: '',
        status: 'planned',
        resolution,
      },
    ]);
    setActiveSceneId(newId);
    setStage('render');
  };

  const handleDeleteScene = (id: string) => {
    if (scenes.length <= 1) return;
    setScenes((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeSceneId === id) setActiveSceneId(next[0].id);
      return next;
    });
  };

  const handleGenerateStoryboard = async () => {
    if (!brief.trim() || planning) return;
    setPlanning(true);
    setError(null);
    try {
      const plan = await generateVideoPlan({
        brief: brief.trim(),
        targetMinutes,
        aspectRatio,
      });
      setProjectTitle(plan.title);
      setLogline(plan.logline);
      const nextScenes: VideoScene[] = plan.scenes.map((sc, i) => ({
        ...sc,
        id: `scene-${Date.now()}-${i}`,
        // Clamp per-clip render duration to Omni's supported 3–15s window for direct rendering
        durationSec: Math.min(15, Math.max(3, sc.durationSec || 6)),
        status: 'scripted',
        resolution,
      }));
      setScenes(nextScenes);
      setActiveSceneId(nextScenes[0]?.id ?? 'scene-initial');
      setStage('render');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not draft storyboard.');
    } finally {
      setPlanning(false);
    }
  };

  const handleRenderClip = async (scene: VideoScene) => {
    const promptText = scene.visualPrompt.trim() || brief.trim();
    if (!promptText) {
      setError('Write a visual shot prompt for this scene before rendering.');
      return;
    }
    setError(null);
    updateScene(scene.id, {
      status: 'rendering',
      clipError: undefined,
      requiresPaidTier: false,
      resolution,
    });
    try {
      const job = await startVideoGeneration({
        prompt: promptText,
        aspectRatio,
        durationSec: Math.min(15, Math.max(3, scene.durationSec)),
        resolution,
      });
      if (job.status === 'failed') {
        updateScene(scene.id, {
          status: 'failed',
          clipJobId: job.id,
          clipError: job.error || 'Video clip rendering unavailable.',
          requiresPaidTier: job.requiresPaidTier,
        });
      } else if (job.status === 'completed' && job.mediaUrl) {
        updateScene(scene.id, {
          status: 'rendered',
          clipJobId: job.id,
          clipUrl: job.mediaUrl,
        });
      } else {
        updateScene(scene.id, {
          status: 'rendering',
          clipJobId: job.id,
        });
      }
    } catch (err) {
      updateScene(scene.id, {
        status: 'failed',
        clipError: err instanceof Error ? err.message : 'Failed to start video render.',
      });
    }
  };

  const handleExportStoryboardJson = () => {
    const payload = {
      title: projectTitle,
      logline,
      aspectRatio,
      resolution,
      exportedAt: new Date().toISOString(),
      scenes: scenes.map((s) => ({
        title: s.title,
        durationSec: s.durationSec,
        visualPrompt: s.visualPrompt,
        voiceover: s.voiceover,
        transition: s.transition,
        audioCue: s.audioCue,
        rendered: s.status === 'rendered',
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'arkvoid-video'}-sequence.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveToProjects = () => {
    const now = new Date().toISOString();
    onSaveProject({
      id: `proj-video-${Date.now()}`,
      title: projectTitle || 'Video Sequence',
      type: 'video',
      description: `${scenes.length} scene${scenes.length === 1 ? '' : 's'} · ${renderedCount} rendered clip${renderedCount === 1 ? '' : 's'} · ${aspectRatio} ${resolution}`,
      status: renderedCount > 0 ? 'active' : 'draft',
      payload: {
        brief,
        logline,
        aspectRatio,
        resolution,
        scenes: scenes.map(({ clipUrl: _u, ...rest }) => rest),
      },
      createdAt: now,
      updatedAt: now,
    });
    setSavedNotice('Saved to Projects.');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-8">
      {/* Open heading + horizontal stage bar */}
      <header className="space-y-5 border-b border-[var(--ark-border)] pb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
              Video Studio · gemini-omni-1.2-flash
            </p>
            <h1 className="mt-1 font-display text-3xl font-light tracking-tight text-[var(--ark-text)] sm:text-4xl">
              Direct and render video clips
            </h1>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-[var(--ark-text-secondary)]">
            Render individual <strong className="font-medium text-[var(--ark-text)]">3s–15s MP4 clips</strong> directly from prompts, or use the optional storyboard stage to plan a multi-scene sequence first.
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-6" aria-label="Video studio stages">
          {STAGES.map((st) => {
            const active = stage === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStage(st.id)}
                className={`border-b-2 pb-2 text-xs tracking-[0.06em] transition-colors ${
                  active
                    ? 'border-[var(--ark-accent)] font-medium text-[var(--ark-text)]'
                    : 'border-transparent text-[var(--ark-text-muted)] hover:text-[var(--ark-text-secondary)]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
          <span className="ml-auto font-mono-data text-[10px] text-[var(--ark-text-muted)]">
            {renderedCount}/{scenes.length} clips rendered · {totalSec}s total
          </span>
        </nav>
      </header>

      {error && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ark-text)]">
          {error}
        </div>
      )}

      {/* Stage 1 & 2: Brief + Optional Storyboard preparation */}
      {(stage === 'brief' || stage === 'storyboard') && (
        <section className="max-w-3xl space-y-6">
          <div className="space-y-1.5">
            <label htmlFor="video-title" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
              Project title
            </label>
            <input
              id="video-title"
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="w-full rounded-xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-4 py-2.5 text-sm text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="video-brief" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
              Creative brief
            </label>
            <textarea
              id="video-brief"
              rows={4}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="A slow aerial push through obsidian monoliths floating in mist as emerald light pulses softly across brushed titanium surfaces…"
              className="w-full resize-none rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">Aspect ratio</span>
              <div className="flex gap-2">
                {(['16:9', '9:16'] as const).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs ${
                      aspectRatio === ar
                        ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)] ring-1 ring-[var(--ark-accent-border)]'
                        : 'text-[var(--ark-text-secondary)] ring-1 ring-[var(--ark-border)]'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">Resolution</span>
              <div className="flex gap-2">
                {(['360p', '720p', '1080p'] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => setResolution(res)}
                    className={`flex-1 rounded-lg px-2 py-2 text-xs ${
                      resolution === res
                        ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)] ring-1 ring-[var(--ark-accent-border)]'
                        : 'text-[var(--ark-text-secondary)] ring-1 ring-[var(--ark-border)]'
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="video-minutes" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Draft length: {targetMinutes} min
              </label>
              <input
                id="video-minutes"
                type="range"
                min={1}
                max={10}
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(Number(e.target.value))}
                className="mt-2 h-1 w-full cursor-pointer appearance-none rounded-full bg-[var(--ark-border-strong)] accent-[var(--ark-accent)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                if (brief.trim() && !activeScene.visualPrompt) {
                  updateScene(activeScene.id, { visualPrompt: brief.trim() });
                }
                setStage('render');
              }}
              className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium"
            >
              <Film className="h-4 w-4" />
              Skip to Render Clips
            </button>
            <button
              type="button"
              disabled={!brief.trim() || planning}
              onClick={handleGenerateStoryboard}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-5 py-2.5 text-xs text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)] disabled:opacity-45"
            >
              {planning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[var(--ark-accent)]" />}
              Draft optional storyboard
            </button>
          </div>
          <p className="text-[11px] text-[var(--ark-text-muted)]">
            Storyboarding is optional text preparation to organize scenes and voiceovers. Real MP4 clips are generated inside the <strong className="text-[var(--ark-text-secondary)]">Render Clips</strong> stage via <span className="font-mono-data">gemini-omni-1.2-flash</span>.
          </p>
        </section>
      )}

      {/* Stage 3: Render Clips (Primary Video Stage + Sequence Timeline) */}
      {stage === 'render' && activeScene && (
        <div className="space-y-8">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)] lg:gap-12">
            {/* Real <video> player stage */}
            <div className="space-y-4">
              <div
                className={`relative flex items-center justify-center overflow-hidden rounded-2xl border border-[var(--ark-border)] bg-black/55 ${
                  aspectRatio === '9:16' ? 'mx-auto aspect-[9/16] max-h-[520px]' : 'aspect-video w-full'
                }`}
              >
                {activeScene.status === 'rendered' && activeScene.clipUrl ? (
                  <video
                    key={activeScene.clipUrl}
                    src={activeScene.clipUrl}
                    controls
                    playsInline
                    className="h-full w-full object-contain"
                  />
                ) : activeScene.status === 'rendering' ? (
                  <div className="flex flex-col items-center gap-3 px-6 text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-[var(--ark-accent)]" />
                    <p className="text-sm text-[var(--ark-text)]">
                      Rendering {activeScene.durationSec}s clip via gemini-omni-1.2-flash…
                    </p>
                    <p className="text-xs text-[var(--ark-text-muted)]">
                      {aspectRatio} · {activeScene.resolution || resolution} MP4
                    </p>
                  </div>
                ) : (
                  <div className="flex max-w-sm flex-col items-center gap-2 px-6 text-center">
                    <Film className="h-8 w-8 text-[var(--ark-text-muted)] opacity-60" />
                    <p className="text-sm font-light text-[var(--ark-text)]">
                      No rendered video clip for “{activeScene.title}”
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--ark-text-muted)]">
                      Write a visual prompt on the right and click <strong className="font-medium text-[var(--ark-text-secondary)]">Render clip</strong> to produce a real playable MP4 video.
                    </p>
                  </div>
                )}
              </div>

              {activeScene.status === 'failed' && activeScene.clipError && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs leading-relaxed text-[var(--ark-text)]">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="space-y-1">
                      <p className="font-medium">
                        {activeScene.requiresPaidTier
                          ? 'Billing-enabled media key required for video rendering'
                          : 'Clip render failed'}
                      </p>
                      <p className="text-[var(--ark-text-secondary)]">{activeScene.clipError}</p>
                      <p className="text-[11px] text-[var(--ark-text-muted)]">
                        No storyline or static image was substituted for video output.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeScene.status === 'rendered' && activeScene.clipUrl && (
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={activeScene.clipUrl}
                    download={`${activeScene.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'clip'}.mp4`}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-4 py-1.5 text-xs text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download MP4
                  </a>
                </div>
              )}
            </div>

            {/* Active scene parameters */}
            <div className="space-y-5 border-t border-[var(--ark-border)] pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
              <div className="flex items-center justify-between">
                <input
                  type="text"
                  value={activeScene.title}
                  onChange={(e) => updateScene(activeScene.id, { title: e.target.value })}
                  aria-label="Scene title"
                  className="bg-transparent font-display text-xl font-light text-[var(--ark-text)] focus:outline-none"
                />
                {scenes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteScene(activeScene.id)}
                    aria-label="Delete scene"
                    className="text-[var(--ark-text-muted)] hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="scene-prompt" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                  Visual shot prompt
                </label>
                <textarea
                  id="scene-prompt"
                  rows={4}
                  value={activeScene.visualPrompt}
                  onChange={(e) => updateScene(activeScene.id, { visualPrompt: e.target.value })}
                  placeholder="Camera movement, subject, lighting, material reflections, and atmosphere…"
                  className="w-full resize-none rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="scene-dur" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                    Clip length: {activeScene.durationSec}s
                  </label>
                  <input
                    id="scene-dur"
                    type="range"
                    min={3}
                    max={15}
                    value={activeScene.durationSec}
                    onChange={(e) => updateScene(activeScene.id, { durationSec: Number(e.target.value) })}
                    className="mt-2 h-1 w-full cursor-pointer appearance-none rounded-full bg-[var(--ark-border-strong)] accent-[var(--ark-accent)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                    Aspect & quality
                  </span>
                  <div className="flex gap-1.5">
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
                      aria-label="Aspect ratio"
                      className="flex-1 rounded-lg border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_80%,transparent)] px-2 py-1.5 text-xs text-[var(--ark-text)]"
                    >
                      <option value="16:9" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">16:9</option>
                      <option value="9:16" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">9:16</option>
                    </select>
                    <select
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as '360p' | '720p' | '1080p')}
                      aria-label="Resolution"
                      className="flex-1 rounded-lg border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_80%,transparent)] px-2 py-1.5 text-xs text-[var(--ark-text)]"
                    >
                      <option value="360p" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">360p</option>
                      <option value="720p" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">720p</option>
                      <option value="1080p" className="bg-[var(--ark-surface-solid)] text-[var(--ark-text)]">1080p</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="scene-vo" className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                  Voiceover / Audio cue (notes)
                </label>
                <input
                  id="scene-vo"
                  type="text"
                  value={activeScene.voiceover}
                  onChange={(e) => updateScene(activeScene.id, { voiceover: e.target.value })}
                  placeholder="Optional narration line or sound design cue…"
                  className="w-full rounded-xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-3.5 py-2 text-xs text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={activeScene.status === 'rendering'}
                  onClick={() => handleRenderClip(activeScene)}
                  className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium disabled:opacity-45"
                >
                  {activeScene.status === 'rendering' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Film className="h-4 w-4" />
                  )}
                  {activeScene.status === 'rendering' ? 'Rendering…' : 'Render clip'}
                </button>
                <span className="font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                  {activeScene.durationSec}s · {aspectRatio} · {resolution}
                </span>
              </div>
            </div>
          </div>

          {/* Open horizontal sequence timeline strip */}
          <div className="space-y-3 border-t border-[var(--ark-border)] pt-6">
            <div className="flex items-center justify-between">
              <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Sequence timeline
              </span>
              <button
                type="button"
                onClick={handleAddScene}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--ark-accent)] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add scene
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-2">
              {scenes.map((sc) => {
                const selected = sc.id === activeScene.id;
                const widthPx = Math.max(130, sc.durationSec * 18);
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setActiveSceneId(sc.id)}
                    style={{ minWidth: `${widthPx}px` }}
                    className={`flex flex-col justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                      selected
                        ? 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)]'
                        : 'border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_65%,transparent)] hover:border-[var(--ark-border-strong)]'
                    }`}
                  >
                    <span className="truncate text-xs font-medium text-[var(--ark-text)]">
                      {sc.title}
                    </span>
                    <div className="mt-2 flex items-center justify-between font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                      <span>{sc.durationSec}s</span>
                      <span
                        className={
                          sc.status === 'rendered'
                            ? 'text-[var(--ark-accent)]'
                            : sc.status === 'failed'
                              ? 'text-amber-400'
                              : ''
                        }
                      >
                        {sc.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Stage 4: Export & Save */}
      {stage === 'export' && (
        <section className="max-w-2xl space-y-6">
          <div className="space-y-2 border-b border-[var(--ark-border)] pb-5">
            <h2 className="font-display text-2xl font-light text-[var(--ark-text)]">
              {projectTitle}
            </h2>
            <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
              {renderedCount} of {scenes.length} scene clips have rendered MP4 video files ready to download. Sequence metadata can be exported as JSON anytime.
            </p>
          </div>

          <div className="divide-y divide-[var(--ark-border)]">
            {scenes.map((sc) => (
              <div key={sc.id} className="flex items-center justify-between py-3 text-xs">
                <div className="min-w-0 pr-4">
                  <p className="truncate font-medium text-[var(--ark-text)]">{sc.title}</p>
                  <p className="font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                    {sc.durationSec}s · {sc.status}
                  </p>
                </div>
                {sc.status === 'rendered' && sc.clipUrl ? (
                  <a
                    href={sc.clipUrl}
                    download={`${sc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'clip'}.mp4`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--ark-accent-border)] px-3 py-1 text-[11px] text-[var(--ark-accent)]"
                  >
                    <Download className="h-3 w-3" />
                    MP4
                  </a>
                ) : (
                  <span className="text-[11px] text-[var(--ark-text-muted)]">Not rendered</span>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleExportStoryboardJson}
              className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              Export sequence JSON
            </button>
            <button
              type="button"
              onClick={handleSaveToProjects}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-5 py-2 text-xs text-[var(--ark-text)]"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Save to Projects
            </button>
            {savedNotice && <span className="text-xs text-[var(--ark-accent)]">{savedNotice}</span>}
          </div>
        </section>
      )}
    </div>
  );
}
