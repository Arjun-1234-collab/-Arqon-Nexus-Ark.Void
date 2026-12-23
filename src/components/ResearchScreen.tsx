import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Compass, ExternalLink, FileText, Save, Search } from 'lucide-react';
import { runResearchQuery } from '../lib/aiClient';
import { safeExternalUrl } from '../utils/routing';
import { MarkdownView } from './MarkdownView';
import type { Citation, WorkspaceProject } from '../types/arkvoid';

interface ResearchScreenProps {
  onSaveProject: (project: WorkspaceProject) => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

export function ResearchScreen({
  onSaveProject,
  pendingPrompt,
  onConsumePendingPrompt,
}: ResearchScreenProps) {
  const [mode, setMode] = useState<'web' | 'document' | 'compare'>('web');
  const [query, setQuery] = useState(pendingPrompt || '');
  const [docName, setDocName] = useState('');
  const [docText, setDocText] = useState('');
  const [resultText, setResultText] = useState('');
  const [sources, setSources] = useState<Citation[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pendingPrompt) {
      setQuery(pendingPrompt);
      onConsumePendingPrompt?.();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4_000_000) {
      setError('Document must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setError(`Could not read "${file.name}".`);
    reader.onload = () => {
      setDocName(file.name);
      setDocText(String(reader.result ?? '').slice(0, 38_000));
      setMode('document');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setError('Enter a research question or comparison topic.');
      return;
    }
    if (mode === 'document' && !docText.trim()) {
      setError('Upload a text/markdown document or paste document content first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await runResearchQuery({
        query: query.trim(),
        mode,
        documentText: mode === 'document' ? docText : undefined,
      });
      setResultText(data.text);
      setSources(data.sources || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNote = () => {
    if (!resultText) return;
    const now = new Date().toISOString();
    onSaveProject({
      id: `proj-res-${Date.now()}`,
      title: query.trim().slice(0, 60) || 'Research note',
      type: 'research',
      description: `${mode} synthesis · ${sources.length} source references`,
      status: 'active',
      payload: { query, mode, resultText, sources },
      createdAt: now,
      updatedAt: now,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--ark-border)] pb-6">
        <div>
          <p className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
            Research · Grounded Synthesis
          </p>
          <h1 className="mt-1 font-display text-3xl font-light tracking-tight text-[var(--ark-text)] sm:text-4xl">
            Inquiry, documents &amp; citations
          </h1>
        </div>
        {resultText && (
          <button
            type="button"
            onClick={handleSaveNote}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-4 py-2 text-xs font-medium text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savedNotice ? 'Saved' : 'Save note'}</span>
          </button>
        )}
      </header>

      {/* Open Query Bar — zero card walls */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-6 border-b border-[var(--ark-border)]">
            {([
              { id: 'web', label: 'Web search' },
              { id: 'compare', label: 'Compare options' },
              { id: 'document', label: 'Document Q&A' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`border-b-2 pb-2 text-xs tracking-[0.04em] transition-colors ${
                  mode === tab.id
                    ? 'border-[var(--ark-accent)] font-medium text-[var(--ark-text)]'
                    : 'border-transparent text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.csv,.json"
            onChange={handleFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border)] px-3.5 py-1.5 text-xs text-[var(--ark-text-secondary)] hover:border-[var(--ark-border-strong)] hover:text-[var(--ark-text)]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{docName ? `Loaded: ${docName}` : 'Attach document'}</span>
          </button>
        </div>

        {mode === 'document' && (
          <textarea
            rows={5}
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
            placeholder="Paste text or attach a .txt / .md / .csv file to analyze…"
            aria-label="Document contents"
            className="w-full rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] p-4 text-xs leading-relaxed text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
          />
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-[var(--ark-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Research query"
              placeholder="Ask a deep research question…"
              className="w-full rounded-full border border-[var(--ark-border-strong)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_76%,transparent)] py-3 pl-11 pr-5 text-[15px] text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--ark-accent)] px-6 py-3 text-sm font-semibold text-[var(--ark-accent-contrast)] hover:opacity-90 disabled:opacity-50"
          >
            <Compass className="h-4 w-4" />
            <span>{busy ? 'Researching…' : 'Run research'}</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-[var(--ark-text)]"
          >
            {error}
          </div>
        )}
      </form>

      {/* Open Hairline Editorial Output + Sticky Sources Margin */}
      {resultText ? (
        <div className="grid grid-cols-1 gap-10 border-t border-[var(--ark-border)] pt-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-12">
          <article className="max-w-3xl text-[15.5px] leading-[1.75]">
            <MarkdownView content={resultText} />
          </article>

          <aside className="border-t border-[var(--ark-border)] pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="lg:sticky lg:top-24 space-y-4">
              <div className="ark-eyebrow">Sources ({sources.length})</div>
              {sources.length === 0 ? (
                <p className="text-xs leading-relaxed text-[var(--ark-text-muted)]">
                  No external web citations were returned for this query.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--ark-border)]">
                  {sources.map((src) => {
                    const safe = safeExternalUrl(src.url);
                    if (!safe) return null;
                    return (
                      <li key={safe}>
                        <a
                          href={safe}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-start gap-2.5 py-3 text-xs transition-colors"
                        >
                          <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ark-accent)]" />
                          <span className="min-w-0 truncate text-[var(--ark-text-secondary)] group-hover:text-[var(--ark-text)]">
                            {src.title || safe}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      ) : (
        <div className="border-t border-[var(--ark-border)] py-14 text-center">
          <p className="font-display text-xl font-light text-[var(--ark-text)]">
            A calm reading canvas for long-form research
          </p>
          <p className="mt-2 text-xs text-[var(--ark-text-muted)]">
            Results render with full Markdown typography on the left and linked source citations on the right.
          </p>
        </div>
      )}
    </div>
  );
}
