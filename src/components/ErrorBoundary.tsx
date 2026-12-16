import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-[#EDE3D2] flex items-center justify-center p-6">
          <div className="max-w-lg w-full raclib-glass border border-[#B7A78C]/60 rounded-2xl p-8 space-y-4 shadow-sm">
            <p className="text-xs font-medium tracking-wider uppercase text-[#8A3B2B]">Application Notice</p>
            <h1 className="font-display text-2xl font-semibold text-[#343A25]">Something interrupted this session</h1>
            <p className="text-sm text-[#5C5142] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 bg-[#343A25] text-[#EDE3D2] text-sm font-medium rounded-xl hover:bg-[#232818] transition-colors"
            >
              Reload RACLIB
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
