import { useEffect, useState, type FormEvent } from 'react';
import { Image as ImageIcon, Info, Save } from 'lucide-react';
import { checkImageGenerationStatus } from '../lib/aiClient';
import type { WorkspaceProject } from '../types/arkvoid';

interface CreativeScreenProps {
  onSaveProject: (project: WorkspaceProject) => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

const ASPECT_RATIOS = ['16:9', '1:1', '4:3', '3:4', '9:16'] as const;

const ASPECT_CLASSES: Record<(typeof ASPECT_RATIOS)[number], string> = {
  '16:9': 'aspect-video w-full',
  '1:1': 'aspect-square mx-auto max-h-[520px] w-full max-w-[520px]',
  '4:3': 'aspect-[4/3] mx-auto max-h-[520px] w-full',
  '3:4': 'aspect-[3/4] mx-auto max-h-[540px]',
  '9:16': 'aspect-[9/16] mx-auto max-h-[540px]',
};

export function CreativeScreen({
  onSaveProject,
  pendingPrompt,
  onConsumePendingPrompt,
}: CreativeScreenProps) {
  const [prompt, setPrompt] = useState(pendingPrompt || '');
  const [aspectRatio, setAspectRatio] = useState<(typeof ASPECT_RATIOS)[number]>('16:9');
  const [busy, setBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [savedConfirm, setSavedConfirm] = useState(false);

  useEffect(() => {
    if (pendingPrompt) {
      setPrompt(pendingPrompt);
      onConsumePendingPrompt?.();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setStatusNotice('Describe the visual concept before submitting.');
      return;
    }
    setBusy(true);
    setStatusNotice(null);
    try {
      const result = await checkImageGenerationStatus(prompt.trim(), aspectRatio);
      setStatusNotice(result.message);
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Unable to reach image generation route.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBrief = () => {
    if (!prompt.trim()) return;
    const now = new Date().toISOString();
    onSaveProject({
      id: `proj-creative-${Date.now()}`,
      title: prompt.trim().slice(0, 56),
      type: 'creative',
      description: `Image studio brief (${aspectRatio})`,
      status: 'draft',
      payload: { prompt: prompt.trim(), aspectRatio },
      createdAt: now,
      updatedAt: now,
    });
    setSavedConfirm(true);
    window.setTimeout(() => setSavedConfirm(false), 2000);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 pb-12">
      <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--ark-border)] pb-6">
        <div>
          <p className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
            Image Studio · gemini-3.1-flash-lite-image
          </p>
          <h1 className="mt-1 font-display text-3xl font-light tracking-tight text-[var(--ark-text)] sm:text-4xl">
            Compose and direct visual frames
          </h1>
        </div>
        <p className="max-w-sm text-xs leading-relaxed text-[var(--ark-text-secondary)]">
          Direct rendering requires a billing-enabled media API key in{' '}
          <strong className="font-medium text-[var(--ark-text)]">Settings &gt; Secrets</strong>. No placeholder stock image is ever shown as generated output.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] lg:gap-12">
        {/* Open Hairline Controls Column */}
        <form onSubmit={handleGenerate} className="space-y-7">
          <div className="space-y-2">
            <label
              htmlFor="creative-prompt"
              className="block text-[11px] font-medium tracking-[0.14em] text-[var(--ark-text-secondary)] uppercase"
            >
              Image prompt
            </label>
            <textarea
              id="creative-prompt"
              rows={6}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Precision-cut smoky quartz and deep emerald glass resting on brushed obsidian titanium, quiet directional studio light, ultra-clean composition…"
              className="w-full resize-none rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] p-4 text-[14.5px] leading-[1.68] text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <span className="block text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
              Frame aspect ratio
            </span>
            <div className="flex flex-wrap gap-2">
              {ASPECT_RATIOS.map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`rounded-full px-4 py-1.5 font-mono-data text-xs transition-colors ${
                    aspectRatio === ratio
                      ? 'bg-[var(--ark-accent-soft)] font-medium text-[var(--ark-text)] ring-1 ring-[var(--ark-accent-border)]'
                      : 'text-[var(--ark-text-secondary)] ring-1 ring-[var(--ark-border)] hover:text-[var(--ark-text)]'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--ark-accent)] px-6 py-2.5 text-sm font-semibold text-[var(--ark-accent-contrast)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <ImageIcon className="h-4 w-4" />
              <span>{busy ? 'Checking endpoint…' : 'Generate image'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveBrief}
              disabled={!prompt.trim()}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-5 py-2.5 text-xs font-medium text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)] disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savedConfirm ? 'Saved to Projects' : 'Save brief'}</span>
            </button>
          </div>

          {statusNotice && (
            <div
              role="status"
              className="flex gap-3 rounded-xl border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] p-4 text-xs leading-relaxed text-[var(--ark-text)]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ark-accent)]" />
              <span>{statusNotice}</span>
            </div>
          )}
        </form>

        {/* Full-Size Honest Generation Canvas */}
        <section className="flex flex-col justify-center gap-4 border-t border-[var(--ark-border)] pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          <div className="flex items-center justify-between text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
            <span>Generation canvas</span>
            <span className="font-mono-data">{aspectRatio}</span>
          </div>

          <div
            className={`relative flex items-center justify-center rounded-2xl border border-dashed border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_48%,transparent)] p-8 text-center transition-all duration-300 ${ASPECT_CLASSES[aspectRatio]}`}
          >
            <div className="max-w-sm space-y-3">
              <ImageIcon className="mx-auto h-8 w-8 text-[var(--ark-text-muted)] opacity-55" />
              <p className="font-display text-lg font-light text-[var(--ark-text)]">
                No rendered frame yet
              </p>
              <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                Enter your visual direction and run <strong className="font-medium text-[var(--ark-text)]">Generate image</strong> to check endpoint readiness and synthesize artwork when a billing-enabled media key is attached.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
