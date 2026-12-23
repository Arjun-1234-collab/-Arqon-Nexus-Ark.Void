import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Code2,
  Download,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { generateDevOutput, generateDevPlan } from '../lib/aiClient';
import type { DevApplicationPlan, WorkspaceProject } from '../types/arkvoid';

interface DevScreenProps {
  onSaveProject: (project: WorkspaceProject) => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

type StageId = 'describe' | 'plan' | 'code' | 'run';
type FileTab = 'bundle' | 'html' | 'css' | 'js';
type ReviewMode = 'explain' | 'debug' | 'refactor' | 'schema';

interface RuntimeTelemetry {
  checkedAt: string;
  hasTitle: boolean;
  title: string;
  domElementCount: number;
  interactiveCount: number;
  bodyTextLength: number;
  errors: string[];
}

const STAGES: Array<{ id: StageId; label: string; hint: string }> = [
  { id: 'describe', label: 'Describe', hint: 'State what the app should do.' },
  { id: 'plan', label: 'Plan', hint: 'Review architecture & files.' },
  { id: 'code', label: 'Source Code', hint: 'Inspect and edit HTML/CSS/JS.' },
  { id: 'run', label: 'Run & Check', hint: 'Run in isolated preview & inspect errors.' },
];

function splitBundle(html: string): { html: string; css: string; js: string } {
  const cssMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  const jsMatch = html.match(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/i);
  return {
    css: cssMatch ? cssMatch[1].trim() : '/* No inline <style> block found */',
    js: jsMatch ? jsMatch[1].trim() : '// No inline <script> block found',
    html: html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/i, '<style>/* Edited in styles.css tab */</style>')
      .replace(/<script(?![^>]*src=)[^>]*>[\s\S]*?<\/script>/i, '<script>/* Edited in app.js tab */</script>')
      .trim(),
  };
}

function injectTelemetryProbe(rawHtml: string, runId: string): string {
  const probe = `<script>
(function(){
  var errors = [];
  window.addEventListener('error', function(e){
    errors.push((e.message || 'Runtime error') + (e.lineno ? ' (line ' + e.lineno + ')' : ''));
    send();
  });
  window.addEventListener('unhandledrejection', function(e){
    errors.push('Unhandled promise: ' + (e.reason && e.reason.message ? e.reason.message : String(e.reason)));
    send();
  });
  function send(){
    try {
      var interactive = document.querySelectorAll('button,a,input,select,textarea').length;
      var all = document.querySelectorAll('*').length;
      var textLen = (document.body && document.body.innerText ? document.body.innerText.trim().length : 0);
      parent.postMessage({
        source: 'arkvoid-sandbox-probe',
        runId: ${JSON.stringify(runId)},
        hasTitle: Boolean(document.title && document.title.trim().length > 0),
        title: document.title || '',
        domElementCount: all,
        interactiveCount: interactive,
        bodyTextLength: textLen,
        errors: errors.slice(0, 12)
      }, '*');
    } catch(_){}
  }
  window.addEventListener('DOMContentLoaded', send);
  window.addEventListener('load', function(){ setTimeout(send, 120); });
  window.addEventListener('message', function(ev){
    if (ev.data && ev.data.source === 'arkvoid-probe-ping' && ev.data.runId === ${JSON.stringify(runId)}) {
      send();
    }
  });
})();
</script>`;
  if (/<\/head>/i.test(rawHtml)) {
    return rawHtml.replace(/<\/head>/i, `${probe}</head>`);
  }
  if (/<body[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<body[^>]*>/i, (m) => `${m}${probe}`);
  }
  return `${probe}${rawHtml}`;
}

export function DevScreen({
  onSaveProject,
  pendingPrompt,
  onConsumePendingPrompt,
}: DevScreenProps) {
  const [stage, setStage] = useState<StageId>('describe');
  const [prompt, setPrompt] = useState('');
  const [appTitle, setAppTitle] = useState('Untitled Web App');
  const [summary, setSummary] = useState('');
  const [architectureNotes, setArchitectureNotes] = useState<string[]>([]);
  const [plan, setPlan] = useState<DevApplicationPlan | null>(null);
  const [sourceCode, setSourceCode] = useState('');
  const [fileTab, setFileTab] = useState<FileTab>('bundle');

  // Preview approval & live telemetry
  const [previewApproved, setPreviewApproved] = useState(false);
  const [runId, setRunId] = useState('run-0');
  const [telemetry, setTelemetry] = useState<RuntimeTelemetry | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Loading & errors
  const [planning, setPlanning] = useState(false);
  const [building, setBuilding] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewOutput, setReviewOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (pendingPrompt) {
      setPrompt(pendingPrompt);
      onConsumePendingPrompt?.();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  // Listen to real postMessage telemetry from the sandboxed iframe
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current && ev.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = ev.data;
      if (
        !data ||
        typeof data !== 'object' ||
        data.source !== 'arkvoid-sandbox-probe' ||
        data.runId !== runId
      ) {
        return;
      }
      setTelemetry({
        checkedAt: new Date().toLocaleTimeString(),
        hasTitle: Boolean(data.hasTitle),
        title: String(data.title || ''),
        domElementCount: Number(data.domElementCount || 0),
        interactiveCount: Number(data.interactiveCount || 0),
        bodyTextLength: Number(data.bodyTextLength || 0),
        errors: Array.isArray(data.errors) ? data.errors.map(String) : [],
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [runId]);

  const splitFiles = useMemo(() => splitBundle(sourceCode), [sourceCode]);

  const srcDocWithProbe = useMemo(() => {
    if (!previewApproved || !sourceCode.trim()) return '';
    return injectTelemetryProbe(sourceCode, runId);
  }, [previewApproved, sourceCode, runId]);

  const handleGeneratePlan = async () => {
    if (!prompt.trim() || planning) return;
    setPlanning(true);
    setError(null);
    try {
      const nextPlan = await generateDevPlan({
        prompt: prompt.trim(),
        existingSummary: summary || undefined,
      });
      setPlan(nextPlan);
      setAppTitle(nextPlan.title);
      setSummary(nextPlan.summary);
      setStage('plan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate application plan.');
    } finally {
      setPlanning(false);
    }
  };

  const handleBuildCode = async () => {
    if (!prompt.trim() || building) return;
    setBuilding(true);
    setError(null);
    setSavedNotice(null);
    setPreviewApproved(false);
    setTelemetry(null);
    try {
      const contextualPrompt = plan
        ? `${prompt.trim()}\n\nFollow this approved architecture plan:\n${plan.architectureSummary}\nKey flows: ${plan.userFlows.join('; ')}`
        : prompt.trim();
      const result = await generateDevOutput({
        prompt: contextualPrompt,
        mode: 'app',
        existingCode: sourceCode.trim() ? sourceCode : undefined,
      });
      setAppTitle(result.title || appTitle);
      setSummary(result.summary || summary);
      setArchitectureNotes(result.architectureNotes || []);
      setSourceCode(result.html || '');
      setFileTab('bundle');
      setStage('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build application source code.');
    } finally {
      setBuilding(false);
    }
  };

  const handleRunCodeReview = async (mode: ReviewMode) => {
    if (!sourceCode.trim() && !prompt.trim()) return;
    setReviewing(true);
    setError(null);
    try {
      const res = await generateDevOutput({
        prompt: prompt.trim() || `Review this code (${mode}).`,
        mode,
        existingCode: sourceCode.trim() || undefined,
      });
      setReviewOutput(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code review failed.');
    } finally {
      setReviewing(false);
    }
  };

  const handleApproveAndRun = () => {
    if (!sourceCode.trim()) return;
    const nextRun = `run-${Date.now()}`;
    setTelemetry(null);
    setRunId(nextRun);
    setPreviewApproved(true);
    setStage('run');
  };

  const handlePingRuntimeCheck = () => {
    iframeRef.current?.contentWindow?.postMessage(
      { source: 'arkvoid-probe-ping', runId },
      '*',
    );
  };

  const handleExportHtml = () => {
    if (!sourceCode.trim()) return;
    const blob = new Blob([sourceCode], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${appTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'arkvoid-app'}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveProject = () => {
    const now = new Date().toISOString();
    onSaveProject({
      id: `proj-app-${Date.now()}`,
      title: appTitle || 'Web Application',
      type: 'app',
      description: summary || prompt.trim().slice(0, 140),
      status: sourceCode.trim() ? 'active' : 'draft',
      payload: {
        prompt,
        plan,
        architectureNotes,
        sourceCode,
        telemetry,
      },
      createdAt: now,
      updatedAt: now,
    });
    setSavedNotice('Saved to Projects.');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-8">
      {/* Open heading + 4-stage pipeline */}
      <header className="space-y-5 border-b border-[var(--ark-border)] pb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
              App Studio
            </p>
            <h1 className="mt-1 font-display text-3xl font-light tracking-tight text-[var(--ark-text)] sm:text-4xl">
              Describe, plan, build & verify
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sourceCode.trim() && (
              <>
                <button
                  type="button"
                  onClick={handleExportHtml}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ark-border-strong)] px-3.5 py-1.5 text-xs text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export HTML
                </button>
                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ark-border)] px-3.5 py-1.5 text-xs text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Save
                </button>
              </>
            )}
            {savedNotice && <span className="text-xs text-[var(--ark-accent)]">{savedNotice}</span>}
          </div>
        </div>

        <nav className="flex flex-wrap gap-6" aria-label="App Studio stages">
          {STAGES.map((st) => {
            const active = stage === st.id;
            const ready =
              st.id === 'describe' ||
              (st.id === 'plan' && Boolean(plan)) ||
              (st.id === 'code' && Boolean(sourceCode.trim())) ||
              (st.id === 'run' && Boolean(sourceCode.trim()));
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStage(st.id)}
                className={`border-b-2 pb-2 text-left transition-colors ${
                  active
                    ? 'border-[var(--ark-accent)] text-[var(--ark-text)]'
                    : 'border-transparent text-[var(--ark-text-muted)] hover:text-[var(--ark-text-secondary)]'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-medium tracking-[0.06em]">
                  {st.label}
                  {ready && st.id !== 'describe' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--ark-accent)]" />
                  )}
                </span>
                <span className="hidden text-[10px] text-[var(--ark-text-muted)] sm:block">
                  {st.hint}
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      {error && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ark-text)]">
          {error}
        </div>
      )}

      {/* Stage 1: Describe */}
      {stage === 'describe' && (
        <section className="max-w-3xl space-y-6">
          <div className="space-y-2">
            <label htmlFor="dev-prompt" className="text-[11px] font-medium tracking-[0.14em] text-[var(--ark-text-secondary)] uppercase">
              What application do you want to build?
            </label>
            <textarea
              id="dev-prompt"
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Build a minimalist habit & focus timer with custom session durations, daily completion streak counter, keyboard shortcuts, and local persistence…"
              className="w-full resize-none rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-4 py-3.5 text-sm leading-relaxed text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!prompt.trim() || planning}
              onClick={handleGeneratePlan}
              className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium disabled:opacity-45"
            >
              {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {planning ? 'Planning architecture…' : 'Generate Plan'}
            </button>
            <button
              type="button"
              disabled={!prompt.trim() || building}
              onClick={handleBuildCode}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-5 py-2.5 text-xs text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)] disabled:opacity-45"
            >
              {building ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Code2 className="h-3.5 w-3.5 text-[var(--ark-accent)]" />}
              {building ? 'Generating code…' : 'Skip straight to Build Code'}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[var(--ark-text-muted)]">
            This studio keeps every stage separate: <strong className="text-[var(--ark-text-secondary)]">Plan</strong> describes structure only; <strong className="text-[var(--ark-text-secondary)]">Source Code</strong> gives you editable HTML/CSS/JS; <strong className="text-[var(--ark-text-secondary)]">Run & Check</strong> opens an isolated iframe preview and inspects actual DOM counts and runtime errors.
          </p>
        </section>
      )}

      {/* Stage 2: Plan */}
      {stage === 'plan' && (
        <section className="space-y-8">
          {!plan ? (
            <div className="space-y-3 py-10">
              <p className="text-sm text-[var(--ark-text-secondary)]">No architecture plan generated yet.</p>
              <button
                type="button"
                onClick={() => setStage('describe')}
                className="text-xs text-[var(--ark-accent)] hover:underline"
              >
                Go to Describe to create a plan
              </button>
            </div>
          ) : (
            <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
              <div className="space-y-6">
                <div className="space-y-2">
                  <h2 className="font-display text-2xl font-light text-[var(--ark-text)]">{plan.title}</h2>
                  <p className="text-sm leading-relaxed text-[var(--ark-text-secondary)]">{plan.summary}</p>
                </div>

                <div className="space-y-2 border-t border-[var(--ark-border)] pt-5">
                  <h3 className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                    Architecture summary
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                    {plan.architectureSummary}
                  </p>
                </div>

                <div className="space-y-2 border-t border-[var(--ark-border)] pt-5">
                  <h3 className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                    User flows
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[var(--ark-text-secondary)]">
                    {plan.userFlows.map((flow) => (
                      <li key={flow} className="flex gap-2">
                        <span className="text-[var(--ark-accent)]">→</span>
                        <span>{flow}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={building}
                    onClick={handleBuildCode}
                    className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium disabled:opacity-45"
                  >
                    {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Code2 className="h-4 w-4" />}
                    {building ? 'Building source code…' : 'Build Source Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage('describe')}
                    className="text-xs text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                  >
                    Edit description
                  </button>
                </div>
              </div>

              <div className="space-y-6 border-t border-[var(--ark-border)] pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                <div className="space-y-2">
                  <h3 className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                    Planned modules
                  </h3>
                  <div className="divide-y divide-[var(--ark-border)]">
                    {plan.files.map((f) => (
                      <div key={f.name} className="py-2.5 text-xs">
                        <p className="font-mono-data text-[var(--ark-text)]">{f.name}</p>
                        <p className="mt-0.5 text-[var(--ark-text-muted)]">{f.purpose}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--ark-border)] pt-4">
                  <h3 className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                    Verification checklist
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[var(--ark-text-secondary)]">
                    {plan.verificationChecks.map((check) => (
                      <li key={check}>• {check}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Stage 3: Editable Source Code */}
      {stage === 'code' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {([
                { id: 'bundle', label: 'bundle.html (editable)' },
                { id: 'html', label: 'index.html' },
                { id: 'css', label: 'styles.css' },
                { id: 'js', label: 'app.js' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFileTab(tab.id)}
                  className={`border-b pb-1 font-mono-data text-[11px] transition-colors ${
                    fileTab === tab.id
                      ? 'border-[var(--ark-accent)] text-[var(--ark-text)]'
                      : 'border-transparent text-[var(--ark-text-muted)] hover:text-[var(--ark-text-secondary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!sourceCode.trim()}
                onClick={handleApproveAndRun}
                className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-medium disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" />
                Approve & Run Preview
              </button>
            </div>
          </div>

          <textarea
            value={
              fileTab === 'bundle'
                ? sourceCode
                : fileTab === 'html'
                  ? splitFiles.html
                  : fileTab === 'css'
                    ? splitFiles.css
                    : splitFiles.js
            }
            onChange={(e) => {
              const val = e.target.value;
              if (fileTab === 'bundle') {
                setSourceCode(val);
              } else if (fileTab === 'css') {
                if (/<style[^>]*>[\s\S]*?<\/style>/i.test(sourceCode)) {
                  setSourceCode(
                    sourceCode.replace(
                      /<style[^>]*>[\s\S]*?<\/style>/i,
                      `<style>\n${val}\n</style>`,
                    ),
                  );
                } else if (/<\/head>/i.test(sourceCode)) {
                  setSourceCode(
                    sourceCode.replace(/<\/head>/i, `<style>\n${val}\n</style>\n</head>`),
                  );
                }
              } else if (fileTab === 'js') {
                if (/<script(?![^>]*src=)[^>]*>[\s\S]*?<\/script>/i.test(sourceCode)) {
                  setSourceCode(
                    sourceCode.replace(
                      /<script(?![^>]*src=)[^>]*>[\s\S]*?<\/script>/i,
                      `<script>\n${val}\n</script>`,
                    ),
                  );
                } else if (/<\/body>/i.test(sourceCode)) {
                  setSourceCode(
                    sourceCode.replace(/<\/body>/i, `<script>\n${val}\n</script>\n</body>`),
                  );
                }
              }
            }}
            readOnly={fileTab === 'html'}
            spellCheck={false}
            rows={18}
            placeholder="Generate source code from the Describe or Plan stage, or paste a self-contained HTML app here…"
            className="w-full rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_82%,transparent)] p-4 font-mono-data text-xs leading-relaxed text-[var(--ark-text)] focus:border-[var(--ark-accent-border)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ark-border)] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[var(--ark-text-muted)]">Engineering helpers:</span>
              {(['explain', 'debug', 'refactor', 'schema'] as ReviewMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={reviewing || (!sourceCode.trim() && !prompt.trim())}
                  onClick={() => handleRunCodeReview(m)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--ark-border)] px-3 py-1 text-[11px] capitalize text-[var(--ark-text-secondary)] hover:border-[var(--ark-accent-border)] hover:text-[var(--ark-text)] disabled:opacity-45"
                >
                  <Wrench className="h-3 w-3" />
                  {m}
                </button>
              ))}
              {reviewing && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ark-accent)]" />}
            </div>
            {fileTab === 'html' && (
              <span className="text-[10px] text-[var(--ark-text-muted)]">
                Structural preview — edit CSS in <strong className="text-[var(--ark-text-secondary)]">styles.css</strong>, JS in <strong className="text-[var(--ark-text-secondary)]">app.js</strong>, or full markup in <strong className="text-[var(--ark-text-secondary)]">bundle.html</strong>.
              </span>
            )}
          </div>

          {architectureNotes.length > 0 && (
            <div className="space-y-1 text-xs text-[var(--ark-text-secondary)]">
              <p className="text-[10px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">Build notes</p>
              {architectureNotes.map((n) => (
                <p key={n}>• {n}</p>
              ))}
            </div>
          )}

          {reviewOutput && (
            <div className="space-y-2 border-l-2 border-[var(--ark-accent-border)] pl-4">
              <p className="text-[10px] tracking-[0.14em] text-[var(--ark-accent)] uppercase">
                Engineering review output
              </p>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-mono-data text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                {reviewOutput}
              </pre>
            </div>
          )}
        </section>
      )}

      {/* Stage 4: Isolated Preview + Real Runtime Telemetry Checks */}
      {stage === 'run' && (
        <section className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
          <div className="space-y-4">
            {!sourceCode.trim() ? (
              <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-[var(--ark-border)] p-8 text-center">
                <Code2 className="h-7 w-7 text-[var(--ark-text-muted)] opacity-60" />
                <p className="mt-2 text-sm text-[var(--ark-text-secondary)]">No source code available yet.</p>
                <button
                  type="button"
                  onClick={() => setStage('describe')}
                  className="mt-2 text-xs text-[var(--ark-accent)] hover:underline"
                >
                  Describe an app to generate code
                </button>
              </div>
            ) : !previewApproved ? (
              <div className="flex min-h-[360px] flex-col items-center justify-center gap-4 rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_60%,transparent)] p-8 text-center">
                <ShieldCheck className="h-8 w-8 text-[var(--ark-accent)]" />
                <div className="max-w-md space-y-1.5">
                  <h2 className="font-display text-xl font-light text-[var(--ark-text)]">
                    Approve before running generated code
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                    Generated apps execute inside an isolated browser sandbox (`sandbox=&quot;allow-scripts&quot;`) with no access to your parent session or server credentials.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleApproveAndRun}
                  className="ark-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium"
                >
                  <Play className="h-4 w-4" />
                  Approve & Run Preview
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[var(--ark-border-strong)] bg-white">
                <iframe
                  ref={iframeRef}
                  key={runId}
                  title={appTitle || 'Sandboxed App Preview'}
                  sandbox="allow-scripts"
                  srcDoc={srcDocWithProbe}
                  className="h-[520px] w-full border-0"
                />
              </div>
            )}
          </div>

          <aside className="space-y-5 border-t border-[var(--ark-border)] pt-6 lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-medium tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Runtime checks
              </h2>
              {previewApproved && (
                <button
                  type="button"
                  onClick={handlePingRuntimeCheck}
                  className="text-xs text-[var(--ark-accent)] hover:underline"
                >
                  Re-check
                </button>
              )}
            </div>

            {!telemetry ? (
              <p className="text-xs leading-relaxed text-[var(--ark-text-muted)]">
                {previewApproved
                  ? 'Waiting for live DOM & error report from the sandbox iframe…'
                  : 'Checks run only after you launch the preview iframe. No results are pre-filled or simulated.'}
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex items-center gap-2">
                  {telemetry.errors.length === 0 ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--ark-accent)]" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  )}
                  <span className="font-medium text-[var(--ark-text)]">
                    {telemetry.errors.length === 0
                      ? '0 uncaught runtime errors reported'
                      : `${telemetry.errors.length} runtime error${telemetry.errors.length === 1 ? '' : 's'} detected`}
                  </span>
                </div>

                <dl className="divide-y divide-[var(--ark-border)]">
                  <div className="flex justify-between py-2">
                    <dt className="text-[var(--ark-text-muted)]">Document title</dt>
                    <dd className="max-w-[140px] truncate text-[var(--ark-text)]">
                      {telemetry.hasTitle ? telemetry.title : 'Missing'}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[var(--ark-text-muted)]">DOM nodes</dt>
                    <dd className="font-mono-data text-[var(--ark-text)]">{telemetry.domElementCount}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[var(--ark-text-muted)]">Interactive elements</dt>
                    <dd className="font-mono-data text-[var(--ark-text)]">{telemetry.interactiveCount}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[var(--ark-text-muted)]">Visible text chars</dt>
                    <dd className="font-mono-data text-[var(--ark-text)]">{telemetry.bodyTextLength}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[var(--ark-text-muted)]">Checked at</dt>
                    <dd className="font-mono-data text-[var(--ark-text-muted)]">{telemetry.checkedAt}</dd>
                  </div>
                </dl>

                {telemetry.errors.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 font-mono-data text-[11px] text-[var(--ark-text)]">
                    {telemetry.errors.map((e, i) => (
                      <p key={`${i}-${e}`}>{e}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-[var(--ark-border)] pt-4">
              <button
                type="button"
                onClick={() => setStage('code')}
                className="text-xs text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]"
              >
                ← Back to Source Code
              </button>
            </div>
          </aside>
        </section>
      )}
    </div>
  );
}
