import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import {
  registerWithEmail,
  sendResetEmail,
  signInWithEmail,
  signInWithGooglePopup,
} from '../firebase';
import { validateEmail } from '../utils/routing';
import type { ScreenId } from '../types/arkvoid';

interface AuthScreenProps {
  onSuccess: () => void;
  onNavigate: (screen: ScreenId) => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

function mapAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in popup was closed before finishing.';
  if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in popup. Allow popups and try again.';
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not yet enabled in the Firebase Console for this project. Use Google Sign-In now, or enable Email/Password under Firebase Console > Authentication > Sign-in method.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Email or password did not match an existing account.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account already exists for that email address.';
  }
  if (code === 'auth/weak-password') {
    return 'Choose a stronger password with at least 6 characters.';
  }
  return error instanceof Error ? error.message : 'Authentication could not be completed.';
}

/**
 * Floating smoked-glass identity vessel layered cleanly inside the
 * persistent ArkUniverse3D spatial environment.
 */
export function AuthScreen({ onSuccess, onNavigate }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await signInWithGooglePopup();
      onSuccess();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!validateEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && !displayName.trim()) {
      setError('Enter your display name.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
        onSuccess();
      } else if (mode === 'signup') {
        await registerWithEmail(email.trim(), password, displayName.trim());
        onSuccess();
      } else {
        await sendResetEmail(email.trim());
        setNotice('Password recovery link sent if an account exists for that email.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between px-6 py-6 sm:px-12">
      {/* Minimal return header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.14em] uppercase text-[var(--ark-text-secondary)] transition-colors hover:text-[var(--ark-text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Horizon</span>
        </button>
        <span className="font-display text-[13px] font-semibold tracking-[0.26em] text-[var(--ark-text)]">
          ARK.VOID
        </span>
      </div>

      {/* Centered floating smoked-glass vessel */}
      <div className="mx-auto my-auto w-full max-w-[440px] py-10">
        <div
          className="rounded-3xl border border-[var(--ark-border-strong)] p-8 sm:p-10"
          style={{
            background: 'color-mix(in srgb, var(--ark-bg-elevated) 84%, transparent)',
            boxShadow: '0 36px 90px -30px rgba(0, 0, 0, 0.72)',
          }}
        >
          <div className="mb-8">
            <p className="mb-2 text-[11px] font-medium tracking-[0.18em] uppercase text-[var(--ark-text-muted)]">
              Identity &amp; Sync
            </p>
            <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-[var(--ark-text)]">
              {mode === 'signin'
                ? 'Sign in to ARK.VOID'
                : mode === 'signup'
                  ? 'Create your account'
                  : 'Reset password'}
            </h1>
            <p className="mt-2 text-sm text-[var(--ark-text-secondary)]">
              Keep preferences, threads, projects, and memory privately synced.
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[var(--ark-accent)] px-5 py-3 text-sm font-semibold text-[var(--ark-accent-contrast)] transition-opacity hover:opacity-92 disabled:opacity-60"
          >
            <UserCheck className="h-4 w-4" />
            <span>Continue with Google</span>
          </button>

          <div className="my-6 flex items-center gap-4 text-[10.5px] tracking-[0.16em] uppercase text-[var(--ark-text-muted)]">
            <div className="h-px flex-1 bg-[var(--ark-border)]" />
            <span>or email</span>
            <div className="h-px flex-1 bg-[var(--ark-border)]" />
          </div>

          {/* Hairline underline tabs */}
          <div className="mb-6 flex gap-6 border-b border-[var(--ark-border)]">
            {(['signin', 'signup', 'reset'] as AuthMode[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setError('');
                  setNotice('');
                }}
                className={`relative pb-3 text-xs font-medium tracking-[0.04em] transition-colors whitespace-nowrap ${
                  mode === tab
                    ? 'text-[var(--ark-text)]'
                    : 'text-[var(--ark-text-muted)] hover:text-[var(--ark-text-secondary)]'
                }`}
              >
                {tab === 'signin' ? 'Sign in' : tab === 'signup' ? 'Create account' : 'Recovery'}
                {mode === tab && (
                  <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[var(--ark-accent)]" />
                )}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-[var(--ark-text-secondary)]">
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full rounded-xl border border-[var(--ark-border-strong)] bg-transparent px-4 py-2.5 text-sm text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-[var(--ark-text-secondary)]">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--ark-text-muted)]" />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-xl border border-[var(--ark-border-strong)] bg-transparent py-2.5 pl-10 pr-4 text-sm text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-[var(--ark-text-secondary)]">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--ark-text-muted)]" />
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-[var(--ark-border-strong)] bg-transparent py-2.5 pl-10 pr-4 text-sm text-[var(--ark-text)] placeholder:text-[var(--ark-text-muted)] focus:border-[var(--ark-accent-border)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs leading-relaxed text-red-200">
                {error}
              </div>
            )}

            {notice && (
              <div role="status" className="rounded-xl border border-[var(--ark-accent-border)] bg-[var(--ark-accent-soft)] px-4 py-2.5 text-xs leading-relaxed text-[var(--ark-text)]">
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--ark-border-strong)] px-4 py-2.5 text-sm font-medium text-[var(--ark-text)] transition-colors hover:border-[var(--ark-accent-border)] hover:bg-[var(--ark-accent-soft)] disabled:opacity-60"
            >
              <span>
                {busy
                  ? 'Authenticating…'
                  : mode === 'signin'
                    ? 'Sign in with email'
                    : mode === 'signup'
                      ? 'Create account'
                      : 'Send recovery link'}
              </span>
            </button>
          </form>

          <div className="mt-7 flex items-center justify-between gap-3 border-t border-[var(--ark-border)] pt-5 text-xs">
            <button
              type="button"
              onClick={onSuccess}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--ark-text-secondary)] hover:text-[var(--ark-text)]"
            >
              <span>Continue locally</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <div className="flex items-center gap-1.5 text-[var(--ark-text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--ark-accent)]" />
              <span>Owner-isolated</span>
            </div>
          </div>
        </div>
      </div>

      <div className="text-center text-[11px] tracking-[0.14em] uppercase text-[var(--ark-text-muted)]">
        Arqon Nexus
      </div>
    </div>
  );
}
