import { Component, type ErrorInfo, type ReactNode } from 'react';
import i18n from '../../lib/i18n.ts';
import { Button } from './Button.tsx';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('LIFEOS ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6">
          <div className="w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
            <h1 className="text-xl font-semibold text-[var(--text-primary)]">
              {i18n.t('pages.errorTitle')}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {i18n.t('pages.errorDesc')}
            </p>
            <div className="pt-2">
              <Button onClick={() => window.location.reload()}>
                {i18n.t('pages.reloadPage')}
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
