import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Power,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { signOutAccount } from '../firebase';
import { fetchServerCapabilities, testAiProvider, toggleAiProvider } from '../lib/aiClient';
import type { ProviderSummary, ProviderTestResult, ScreenId, ServerCapabilities } from '../types/arkvoid';

interface SettingsScreenProps {
  user: User | null;
  capabilities: ServerCapabilities | null;
  onNavigate: (screen: ScreenId) => void;
  onExportAllData: () => void;
  onClearLocalData: () => void;
}

export function SettingsScreen({
  user,
  capabilities,
  onNavigate,
  onExportAllData,
  onClearLocalData,
}: SettingsScreenProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [liveProviders, setLiveProviders] = useState<ProviderSummary[] | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestResult>>({});
  const [diagError, setDiagError] = useState<string | null>(null);

  const providers = liveProviders ?? capabilities?.providers ?? [];

  const refreshProviders = async () => {
    try {
      const cap = await fetchServerCapabilities();
      if (Array.isArray(cap.providers)) {
        setLiveProviders(cap.providers);
      }
    } catch {
      // ignore refresh errors
    }
  };

  const handleTestProvider = async (id: string) => {
    setDiagError(null);
    setTestingId(id);
    try {
      const result = await testAiProvider(id);
      setTestResults((prev) => ({ ...prev, [id]: result }));
      await refreshProviders();
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleProvider = async (provider: ProviderSummary) => {
    setDiagError(null);
    const nextEnabled = provider.enabled === false;
    setTogglingId(provider.id);
    try {
      await toggleAiProvider(provider.id, nextEnabled);
      await refreshProviders();
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : 'Could not update provider status.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1040px] space-y-12 pb-16">
      <div className="border-b border-[var(--ark-border)] pb-8">
        <p className="ark-eyebrow mb-3">System &amp; Ownership</p>
        <h1 className="font-display text-[clamp(2rem,3.6vw,3rem)] font-medium tracking-[-0.03em] text-[var(--ark-text)]">
          Account &amp; Security
        </h1>
        <p className="mt-3 text-[15px] text-[var(--ark-text-secondary)]">
          Manage your active session, multi-provider AI connections, data exports, and platform security boundaries.
        </p>
      </div>

      {/* Account section */}
      <section className="flex flex-wrap items-center justify-between gap-6 border-b border-[var(--ark-border)] pb-8">
        <div className="flex items-center gap-5">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Account'}
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-full object-cover ring-1 ring-[var(--ark-border-strong)]"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] font-display text-xl font-medium text-[var(--ark-accent)]">
              {(user?.displayName || user?.email || 'G').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="font-display text-lg font-medium text-[var(--ark-text)]">
              {user ? user.displayName || 'Authenticated Member' : 'Local Workspace Session'}
            </h2>
            <p className="mt-1 text-sm text-[var(--ark-text-secondary)]">
              {user
                ? `${user.email || 'Signed in'} · Verified cloud sync`
                : 'Workspace data is persisted locally until you sign in.'}
            </p>
          </div>
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => void signOutAccount()}
            className="ark-btn inline-flex items-center gap-2 border border-[var(--ark-border-strong)] px-5 py-2.5 text-xs font-medium text-[var(--ark-text)] hover:bg-[var(--ark-surface-hover)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="ark-btn inline-flex items-center gap-2 bg-[var(--ark-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--ark-accent-contrast)] hover:opacity-90"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign in with Google</span>
          </button>
        )}
      </section>

      {/* AI Providers & Connections Diagnostics */}
      <section className="space-y-5 border-b border-[var(--ark-border)] pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-[var(--ark-accent)]" />
            <h2 className="font-display text-lg font-medium text-[var(--ark-text)]">
              AI Providers &amp; Connections
            </h2>
          </div>
          <span className="font-mono-data text-[10px] tracking-[0.14em] text-[var(--ark-text-muted)] uppercase">
            Keys stored server-side only
          </span>
        </div>

        {diagError && (
          <p className="border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200" style={{ borderRadius: 'var(--ark-radius-sm)' }}>
            {diagError}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {providers.map((p) => {
            const enabled = p.enabled !== false;
            const test = testResults[p.id];
            const isTesting = testingId === p.id;
            const isToggling = togglingId === p.id;

            return (
              <div
                key={p.id}
                className={`ark-surface flex flex-col justify-between gap-3 border p-4 transition-opacity ${
                  enabled ? 'border-[var(--ark-border)]' : 'border-[var(--ark-border)] opacity-65'
                }`}
                style={{ borderRadius: 'var(--ark-radius-sm)' }}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-medium text-[var(--ark-text)]">
                        {p.label}
                      </span>
                      {p.isDefault && (
                        <span className="font-mono-data text-[9px] tracking-wider text-[var(--ark-accent)] uppercase">
                          Default
                        </span>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                        !enabled
                          ? 'text-[var(--ark-text-muted)]'
                          : p.configured
                            ? 'text-emerald-400'
                            : 'text-amber-300'
                      }`}
                    >
                      {!enabled ? (
                        'Disabled'
                      ) : p.configured ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Configured
                        </>
                      ) : (
                        <>
                          <KeyRound className="h-3 w-3" /> Key needed
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--ark-text-secondary)]">
                    {p.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 font-mono-data text-[10px] text-[var(--ark-text-muted)]">
                    {p.requiredEnvVar && <span>Env: {p.requiredEnvVar}</span>}
                    {typeof p.requestCount === 'number' && p.requestCount > 0 && (
                      <span>{p.requestCount} req{p.errorCount ? ` · ${p.errorCount} err` : ''}</span>
                    )}
                    {typeof p.lastLatencyMs === 'number' && (
                      <span>{p.lastLatencyMs}ms</span>
                    )}
                  </div>

                  {p.billingNote && (
                    <p className="text-[11px] text-[var(--ark-text-muted)]">{p.billingNote}</p>
                  )}

                  {test && (
                    <div
                      className={`mt-1.5 flex items-start gap-1.5 border px-2.5 py-1.5 text-[11px] ${
                        test.ok
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                      }`}
                      style={{ borderRadius: 'var(--ark-radius-sm)' }}
                    >
                      {test.ok ? (
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                      ) : (
                        <XCircle className="mt-0.5 h-3 w-3 shrink-0" />
                      )}
                      <span>
                        {test.message}
                        {typeof test.latencyMs === 'number' ? ` (${test.latencyMs}ms)` : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--ark-border)] pt-3">
                  <button
                    type="button"
                    disabled={isTesting}
                    onClick={() => void handleTestProvider(p.id)}
                    className="ark-btn inline-flex items-center gap-1.5 border border-[var(--ark-border-strong)] px-3 py-1.5 text-[11px] font-medium text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)] disabled:opacity-50"
                  >
                    {isTesting ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Activity className="h-3 w-3" />
                    )}
                    <span>Test connection</span>
                  </button>

                  <button
                    type="button"
                    disabled={isToggling}
                    onClick={() => void handleToggleProvider(p)}
                    className={`ark-btn inline-flex items-center gap-1.5 border px-3 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                      enabled
                        ? 'border-[var(--ark-border)] text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]'
                        : 'border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] text-[var(--ark-accent)]'
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    <span>{enabled ? 'Disable' : 'Enable'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs leading-relaxed text-[var(--ark-text-muted)]">
          API keys are never rendered or entered in the browser UI. Add <span className="font-mono-data">OPENAI_API_KEY</span>, <span className="font-mono-data">ANTHROPIC_API_KEY</span>, <span className="font-mono-data">DEEPSEEK_API_KEY</span>, or <span className="font-mono-data">GEMINI_API_KEY</span> in Settings &gt; Secrets to unlock live cloud providers.
        </p>
      </section>

      {/* Verified service boundaries */}
      <section className="space-y-5 border-b border-[var(--ark-border)] pb-8">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 text-[var(--ark-accent)]" />
          <h2 className="font-display text-lg font-medium text-[var(--ark-text)]">
            Verified service boundaries
          </h2>
        </div>

        <dl className="divide-y divide-[var(--ark-border)] text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 py-4">
            <dt className="text-[var(--ark-text-secondary)]">Server AI Gateway</dt>
            <dd className="font-mono-data text-xs text-[var(--ark-text)]">
              {capabilities?.aiConfigured ? 'Configured server-side' : 'Native local engine active'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-4">
            <dt className="text-[var(--ark-text-secondary)]">Vision &amp; Live Frame Analysis</dt>
            <dd className="font-mono-data text-xs text-[var(--ark-text)]">
              {capabilities?.visionConfigured ? 'Configured (explicit frame-per-turn)' : 'Needs cloud vision API key'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-4">
            <dt className="text-[var(--ark-text-secondary)]">Cloud Database</dt>
            <dd className="font-mono-data text-xs text-[var(--ark-text)]">
              Firestore · {capabilities?.firebaseProjectId || 'provisioned'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-4">
            <dt className="text-[var(--ark-text-secondary)]">Sandboxed Code Preview</dt>
            <dd className="font-mono-data text-xs text-[var(--ark-text)]">
              Explicit approval required
            </dd>
          </div>
        </dl>
      </section>

      {/* Data export & reset */}
      <section className="space-y-5">
        <h2 className="font-display text-lg font-medium text-[var(--ark-text)]">
          Data export &amp; reset
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onExportAllData}
            className="ark-btn inline-flex items-center gap-2 border border-[var(--ark-border-strong)] px-5 py-2.5 text-xs font-medium text-[var(--ark-text)] hover:border-[var(--ark-accent-border)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export full workspace JSON</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="ark-btn inline-flex items-center gap-2 border border-rose-500/40 px-5 py-2.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear local cache</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearLocalData();
                  setConfirmReset(false);
                }}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Confirm clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-[var(--ark-border)] px-4 py-2.5 text-xs text-[var(--ark-text-secondary)]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
