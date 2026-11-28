import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  friendlyMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      friendlyMessage: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let rawMessage = error?.message || 'An unexpected error occurred.';
    let isQuotaError = false;

    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          isQuotaError = true;
          rawMessage =
            'Daily database quota has been reached. Your local workspace still works offline, and cloud sync will resume after quota reset.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          rawMessage =
            'Cloud storage access was denied for your current session. Please sign in again with a verified Google account or continue using local storage.';
        } else {
          rawMessage = `Cloud sync encountered an error during ${parsed.operationType || 'a database operation'}. Please reload to continue.`;
        }
      }
    } catch {
      if (rawMessage.toLowerCase().includes('quota exceeded')) {
        isQuotaError = true;
        rawMessage =
          'Daily database quota has been reached. Please try again after the quota resets.';
      }
    }

    return {
      hasError: true,
      friendlyMessage: rawMessage,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('VoiceSahayak ErrorBoundary caught error:', error, errorInfo);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F4] text-[#1A1D21] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E4DDD3] rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="w-6 h-6 text-[#B42318] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h1 className="font-editorial text-xl font-semibold text-[#1A1D21]">
                  {this.state.isQuotaError
                    ? 'Cloud Storage Quota Reached'
                    : 'Something Interrupted Your Session'}
                </h1>
                <p className="text-sm text-[#525866] leading-relaxed">
                  {this.state.friendlyMessage}
                </p>
              </div>
            </div>
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-sm font-medium cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reload VoiceSahayak</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
