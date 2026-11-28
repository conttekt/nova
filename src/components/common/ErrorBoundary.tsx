import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import i18n from '@/src/i18n';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || i18n.t('states.unexpectedError'),
    };
  }

  override componentDidCatch(_error: Error, _info: React.ErrorInfo): void {
    // Handled cleanly via fallback UI without leaking sensitive details
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--nv-surface)] p-6 text-center text-[var(--nv-on-surface)]">
          <div className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-6 shadow-lg space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/15 text-[var(--nv-danger)]">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-extrabold">{i18n.t('states.errorTitle')}</h1>
            <p className="text-sm text-[var(--nv-on-surface-variant)]">
              {this.state.message || i18n.t('states.unexpectedError')}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--nv-primary-container)] px-5 text-sm font-semibold text-white cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{i18n.t('states.reloadApp')}</span>
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-5 text-sm font-semibold text-[var(--nv-on-surface)] cursor-pointer"
              >
                <span>{i18n.t('states.retry')}</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.assign('/chats')}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-5 text-sm font-semibold text-[var(--nv-on-surface)] cursor-pointer"
              >
                {i18n.t('states.returnHome')}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
