import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ARK.VOID UI boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--ark-bg)] p-6 text-[var(--ark-text)]">
          <div className="ark-surface max-w-md p-6">
            <div className="mb-3 flex items-center gap-2.5 text-[var(--ark-accent)]">
              <AlertTriangle className="h-5 w-5" />
              <h1 className="font-display text-lg font-semibold text-[var(--ark-text)]">
                Workspace Interrupted
              </h1>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-[var(--ark-text-secondary)]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--ark-accent)] px-4 py-2 text-sm font-medium text-[var(--ark-accent-contrast)] transition-opacity hover:opacity-90"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Recover workspace</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
