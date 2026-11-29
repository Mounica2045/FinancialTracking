import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let friendly = 'An unexpected error occurred while loading FinTrack.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message);
        if (parsed?.error) {
          friendly = `Database access issue (${parsed.operationType || 'operation'}): ${parsed.error}`;
        }
      } catch {
        friendly = error.message;
      }
    }
    return { hasError: true, errorMessage: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('FinTrack ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-gutter-lg">
          <div className="w-full max-w-md bg-surface-container border border-error/40 rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-error/15 border border-error/30 flex items-center justify-center text-on-error-container shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  error
                </span>
              </div>
              <div>
                <h1 className="font-title text-title-lg text-on-surface">Something went wrong</h1>
                <p className="font-body text-body-sm text-on-surface-variant">
                  FinTrack encountered a runtime error.
                </p>
              </div>
            </div>
            <p className="font-body text-body-md text-on-error-container bg-error-container/40 border border-error/30 rounded-md p-3 break-words">
              {this.state.errorMessage}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container transition-colors"
              >
                Reload Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
