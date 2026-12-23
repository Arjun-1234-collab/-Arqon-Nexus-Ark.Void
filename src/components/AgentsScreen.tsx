import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { executeAgentStep, generateAgentPlan } from '../lib/aiClient';
import type { AgentStep, AgentStepStatus, AgentWorkflow } from '../types/arkvoid';

interface AgentsScreenProps {
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

const HISTORY_KEY = 'arkvoid_agent_runs_v1';

function loadRunHistory(): AgentWorkflow[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRunHistory(items: AgentWorkflow[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

function statusMeta(status: AgentStepStatus): { label: string; dotClass: string; textClass: string } {
  switch (status) {
    case 'running':
      return { label: 'Running', dotClass: 'bg-[var(--ark-accent)]', textClass: 'text-[var(--ark-accent)]' };
    case 'succeeded':
    case 'completed':
      return { label: 'Succeeded', dotClass: 'bg-emerald-500', textClass: 'text-emerald-600 dark:text-emerald-400' };
    case 'awaiting-approval':
      return { label: 'Awaiting Approval', dotClass: 'bg-amber-500', textClass: 'text-amber-600 dark:text-amber-300' };
    case 'blocked-integration-required':
      return { label: 'Integration Required', dotClass: 'bg-amber-500', textClass: 'text-amber-600 dark:text-amber-400' };
    case 'failed':
      return { label: 'Failed', dotClass: 'bg-rose-500', textClass: 'text-rose-600 dark:text-rose-400' };
    case 'skipped':
      return { label: 'Skipped', dotClass: 'bg-[var(--ark-text-muted)]', textClass: 'text-[var(--ark-text-muted)]' };
    default:
      return { label: 'Planned', dotClass: 'bg-[var(--ark-border-strong)]', textClass: 'text-[var(--ark-text-secondary)]' };
  }
}

export function AgentsScreen({ pendingPrompt, onConsumePendingPrompt }: AgentsScreenProps) {
  const [goal, setGoal] = useState('');
  const [history, setHistory] = useState<AgentWorkflow[]>(loadRunHistory);
  const [active, setActive] = useState<AgentWorkflow | null>(() => loadRunHistory()[0] ?? null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [planning, setPlanning] = useState(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (pendingPrompt) {
      setGoal(pendingPrompt);
      onConsumePendingPrompt?.();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  useEffect(() => {
    saveRunHistory(history);
  }, [history]);

  const commitWorkflow = (next: AgentWorkflow) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    setActive(stamped);
    setHistory((prev) => {
      const rest = prev.filter((item) => item.id !== stamped.id);
      return [stamped, ...rest].slice(0, 12);
    });
  };

  const handlePlanWorkflow = async () => {
    if (!goal.trim() || planning) return;
    setPlanning(true);
    setError(null);
    try {
      const plan = await generateAgentPlan(goal.trim());
      const workflow: AgentWorkflow = {
        id: `run-${Date.now()}`,
        goal: goal.trim(),
        summary: plan.summary,
        steps: plan.steps.map((s, i) => ({
          ...s,
          id: `step-${i}-${Date.now()}`,
          status: s.requiresApproval ? 'awaiting-approval' : 'planned',
        })),
        createdAt: new Date().toISOString(),
      };
      commitWorkflow(workflow);
      setExpandedIds({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not plan workflow.');
    } finally {
      setPlanning(false);
    }
  };

  const updateStepInWorkflow = (wf: AgentWorkflow, stepId: string, patch: Partial<AgentStep>): AgentWorkflow => ({
    ...wf,
    steps: wf.steps.map((st) => (st.id === stepId ? { ...st, ...patch } : st)),
  });

  const runSingleStep = async (wf: AgentWorkflow, step: AgentStep, approved: boolean): Promise<AgentWorkflow> => {
    const startedWf = updateStepInWorkflow(wf, step.id, { status: 'running' });
    commitWorkflow(startedWf);

    const priorContext = startedWf.steps
      .filter((s) => s.id !== step.id && s.output && (s.status === 'succeeded' || s.status === 'completed'))
      .slice(-3)
      .map((s) => `[${s.title}]: ${s.output?.slice(0, 800)}`)
      .join('\n\n');

    try {
      const res = await executeAgentStep({
        goal: startedWf.goal,
        stepTitle: step.title,
        stepDescription: step.description,
        tool: step.tool,
        approved,
        requiresApproval: step.requiresApproval,
        priorContext: priorContext || undefined,
      });

      const finishedWf = updateStepInWorkflow(startedWf, step.id, {
        status: res.status,
        output: res.output,
        evidence: res.evidence,
        durationMs: res.durationMs,
        executedAt: new Date().toLocaleTimeString(),
      });
      commitWorkflow(finishedWf);
      setExpandedIds((prev) => ({ ...prev, [step.id]: true }));
      return finishedWf;
    } catch (err) {
      const failedWf = updateStepInWorkflow(startedWf, step.id, {
        status: 'failed',
        output: err instanceof Error ? err.message : 'Unexpected step error.',
        evidence: 'Execution failed before completion.',
        executedAt: new Date().toLocaleTimeString(),
      });
      commitWorkflow(failedWf);
      setExpandedIds((prev) => ({ ...prev, [step.id]: true }));
      return failedWf;
    }
  };

  const handleRunSafeSteps = async () => {
    if (!active || runningBatch) return;
    setRunningBatch(true);
    setError(null);
    let current = active;
    try {
      for (const st of current.steps) {
        if (st.status === 'awaiting-approval') {
          // Stop safely at the human approval checkpoint
          break;
        }
        if (st.status === 'planned' || st.status === 'pending') {
          current = await runSingleStep(current, st, false);
        }
      }
    } finally {
      setRunningBatch(false);
    }
  };

  const handleSkipStep = (stepId: string) => {
    if (!active) return;
    commitWorkflow(
      updateStepInWorkflow(active, stepId, {
        status: 'skipped',
        output: 'Skipped by user.',
        executedAt: new Date().toLocaleTimeString(),
      }),
    );
  };

  const handleDeleteRun = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (active?.id === id) setActive(next[0] ?? null);
      return next;
    });
  };

  const hasRunnableSafeSteps = Boolean(
    active?.steps.some((s) => s.status === 'planned' || s.status === 'pending'),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-8">
      <header className="space-y-2 border-b border-[var(--ark-border)] pb-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="font-mono-data text-[10px] tracking-[0.22em] text-[var(--ark-accent)] uppercase">
              Agents · Live Execution Spine
            </p>
            <h1 className="mt-1 font-display text-3xl font-light tracking-tight text-[var(--ark-text)] sm:text-4xl">
              Autonomous workflows with approval gates
            </h1>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-[var(--ark-text-secondary)]">
            Every step calls a real server tool or reasoning engine. External side effects pause for approval or clearly show <strong className="font-medium text-[var(--ark-text)]">Integration Required</strong> when unattached.
          </p>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-[var(--ark-text)]">
          {error}
        </div>
      )}

      {/* Open 2-column spatial layout — left objective & history, right vertical spine */}
      <div className="grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12">
        <aside className="space-y-8">
          <div className="space-y-3">
            <label
              htmlFor="agent-goal"
              className="block text-[11px] font-medium tracking-[0.14em] text-[var(--ark-text-secondary)] uppercase"
            >
              Objective
            </label>
            <textarea
              id="agent-goal"
              rows={4}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Inspect ARK.VOID platform capabilities, compute a launch timeline estimate, research best practices for WebGL accessibility, and draft a launch email…"
              className="w-full resize-none rounded-2xl border border-[var(--ark-border)] bg-[color-mix(in_srgb,var(--ark-bg-elevated)_72%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
            />
            <button
              type="button"
              disabled={!goal.trim() || planning}
              onClick={handlePlanWorkflow}
              className="ark-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium disabled:opacity-45"
            >
              {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {planning ? 'Decomposing objective…' : 'Plan workflow'}
            </button>
          </div>

          <div className="space-y-3 border-t border-[var(--ark-border)] pt-6">
            <div className="flex items-center justify-between">
              <span className="text-[11px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
                Saved runs ({history.length})
              </span>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[var(--ark-text-muted)]">
                Workflow runs you create are stored locally in your browser so you can resume them anytime.
              </p>
            ) : (
              <div className="divide-y divide-[var(--ark-border)]">
                {history.map((run) => {
                  const isActive = active?.id === run.id;
                  const doneCount = run.steps.filter((s) => s.status === 'succeeded' || s.status === 'completed').length;
                  return (
                    <div
                      key={run.id}
                      className={`group flex items-start justify-between gap-2 py-3 ${
                        isActive ? 'text-[var(--ark-text)]' : 'text-[var(--ark-text-secondary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActive(run)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className={`truncate text-xs ${isActive ? 'font-medium text-[var(--ark-accent)]' : ''}`}>
                          {run.goal}
                        </p>
                        <p className="mt-0.5 font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                          {doneCount}/{run.steps.length} succeeded
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label="Delete run"
                        onClick={() => handleDeleteRun(run.id)}
                        className="opacity-50 hover:text-rose-400 hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right: Vertical Orchestration Spine (zero card boxes!) */}
        <section className="border-t border-[var(--ark-border)] pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          {!active ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center text-center">
              <Sparkles className="h-7 w-7 text-[var(--ark-accent)] opacity-50" />
              <p className="mt-3 font-display text-lg font-light text-[var(--ark-text)]">
                Describe an objective to start an orchestration spine
              </p>
              <p className="mt-1 max-w-md text-xs text-[var(--ark-text-muted)]">
                Plans break objectives into inspectable steps with explicit approval gates before consequential or external actions.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--ark-border)] pb-5">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h2 className="font-display text-2xl font-light text-[var(--ark-text)]">
                    {active.goal}
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                    {active.summary}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={runningBatch || !hasRunnableSafeSteps}
                    onClick={handleRunSafeSteps}
                    className="ark-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium disabled:opacity-40"
                  >
                    {runningBatch ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    Run safe steps
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reset: AgentWorkflow = {
                        ...active,
                        steps: active.steps.map((s) => ({
                          ...s,
                          status: s.requiresApproval ? 'awaiting-approval' : 'planned',
                          output: undefined,
                          evidence: undefined,
                          durationMs: undefined,
                        })),
                      };
                      commitWorkflow(reset);
                    }}
                    title="Reset run state"
                    className="rounded-full border border-[var(--ark-border)] p-2 text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Continuous Vertical Hairline Timeline */}
              <ol className="relative space-y-7 border-l border-[var(--ark-border-strong)] pl-7">
                {active.steps.map((step) => {
                  const meta = statusMeta(step.status);
                  const expanded = Boolean(expandedIds[step.id]);
                  return (
                    <li key={step.id} className="relative space-y-2.5">
                      <span
                        className={`absolute -left-[33px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[var(--ark-bg)] ${meta.dotClass}`}
                        aria-hidden="true"
                      />

                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="font-display text-base font-medium text-[var(--ark-text)]">
                            {step.title}
                          </h3>
                          <p className="font-mono-data text-[10px] tracking-[0.08em] text-[var(--ark-text-muted)]">
                            tool: {step.tool || 'reasoning'}
                            {step.durationMs ? ` · ${step.durationMs} ms` : ''}
                            {step.executedAt ? ` · ${step.executedAt}` : ''}
                          </p>
                        </div>

                        <span className={`inline-flex items-center gap-1.5 font-mono-data text-[10px] tracking-[0.12em] uppercase ${meta.textClass}`}>
                          {step.status === 'succeeded' || step.status === 'completed' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : step.status === 'awaiting-approval' ? (
                            <ShieldAlert className="h-3 w-3" />
                          ) : step.status === 'blocked-integration-required' || step.status === 'failed' ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : null}
                          {meta.label}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                        {step.description}
                      </p>

                      {/* Action Row */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {step.status === 'awaiting-approval' && (
                          <button
                            type="button"
                            disabled={runningBatch}
                            onClick={() => void runSingleStep(active, step, true)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-500/12 px-3.5 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-200"
                          >
                            <ShieldAlert className="h-3 w-3" />
                            Approve & execute
                          </button>
                        )}
                        {(step.status === 'planned' || step.status === 'pending' || step.status === 'failed') && (
                          <button
                            type="button"
                            disabled={runningBatch}
                            onClick={() => void runSingleStep(active, step, false)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ark-border-strong)] px-3.5 py-1 text-[11px] text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
                          >
                            <Play className="h-3 w-3" />
                            {step.status === 'failed' ? 'Retry step' : 'Execute step'}
                          </button>
                        )}
                        {(step.status === 'planned' || step.status === 'awaiting-approval') && (
                          <button
                            type="button"
                            disabled={runningBatch}
                            onClick={() => handleSkipStep(step.id)}
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-[var(--ark-text-muted)] hover:text-[var(--ark-text)]"
                          >
                            <SkipForward className="h-3 w-3" />
                            Skip
                          </button>
                        )}
                        {step.output && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedIds((prev) => ({ ...prev, [step.id]: !expanded }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--ark-accent)] hover:underline"
                          >
                            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            {expanded ? 'Hide result' : 'View result'}
                          </button>
                        )}
                      </div>

                      {/* Real execution output & evidence trace */}
                      {step.output && expanded && (
                        <div className="mt-2 space-y-2 border-l border-[var(--ark-border)] pl-4">
                          {step.evidence && (
                            <p className="font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                              Evidence: {step.evidence}
                            </p>
                          )}
                          <pre className="max-h-64 overflow-auto whitespace-pre-wrap font-mono-data text-[11px] leading-relaxed text-[var(--ark-text-secondary)]">
                            {step.output}
                          </pre>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
