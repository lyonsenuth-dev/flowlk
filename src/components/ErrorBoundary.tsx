import React, { Component, ErrorInfo, ReactNode } from "react";
import { ShieldAlert, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
  isPermissionError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  public declare readonly props: Props;
  public declare setState: (state: Partial<State>) => void;

  public state: State = {
    hasError: false,
    errorMessage: "",
    isQuotaError: false,
    isPermissionError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error.message || "Unexpected application error.";
    const isQuota = raw.toLowerCase().includes("quota exceeded");
    let display = raw;
    let isPerm = raw.toLowerCase().includes("missing or insufficient permissions");

    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === "string") {
        display = parsed.error;
        if (parsed.error.toLowerCase().includes("permission")) {
          isPerm = true;
        }
      }
    } catch {
      // Plain error string
    }

    return {
      hasError: true,
      errorMessage: display,
      isQuotaError: isQuota,
      isPermissionError: isPerm,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught workspace error:", error, errorInfo);
  }

  private handleReload = () => {
    this.setState({
      hasError: false,
      errorMessage: "",
      isQuotaError: false,
      isPermissionError: false,
    });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-zinc-900 border border-white/10 rounded-3xl p-6 space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-black tracking-tight">
                {this.state.isQuotaError
                  ? "Daily Firestore Quota Reached"
                  : this.state.isPermissionError
                  ? "Workspace Access Restricted"
                  : "Something went wrong"}
              </h2>
              <p className="text-xs text-white/65 leading-relaxed">
                {this.state.isQuotaError
                  ? "Your free daily Firestore quota has been reached and will reset at midnight Pacific time."
                  : this.state.errorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-zinc-950 font-bold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
