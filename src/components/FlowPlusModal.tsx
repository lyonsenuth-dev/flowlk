import React, { useEffect, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Crown,
  Database,
  ExternalLink,
  LayoutTemplate,
  Loader2,
  Mail,
  RefreshCw,
  Sparkles,
  X,
  Zap,
  ChevronDown,
  ChevronUp,
  Clock,
} from "lucide-react";
import {
  FLOW_CONTACT_EMAIL,
  FLOW_PLUS_CHECKOUT_URL,
  FREE_DAILY_AI_LIMIT,
} from "../types";
import {
  getUserWaitlistEmail,
  joinFlowPlusWaitlist,
} from "../services/firestoreSync";

interface FlowPlusModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  userEmail: string;
  isFlowPlus: boolean;
  reasonMessage?: string | null;
  checkoutUrlFromServer?: string;
  onVerifySubscription: () => Promise<{
    isFlowPlus: boolean;
    status: "active" | "pending" | "cancelled" | "error";
    message: string;
    checkoutUrl?: string;
  }>;
  onSubscriptionError: (message: string) => void;
}

function getValidatedCheckoutUrl(candidates: (string | undefined)[]): string {
  for (const raw of candidates) {
    const trimmed = (raw || "").trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      continue;
    }
  }
  return "";
}

export default function FlowPlusModal({
  isOpen,
  onClose,
  userId,
  userEmail,
  isFlowPlus,
  reasonMessage,
  checkoutUrlFromServer,
  onVerifySubscription,
  onSubscriptionError,
}: FlowPlusModalProps) {
  const [step, setStep] = useState<"paywall" | "checkout">("paywall");
  const [embedCheckout, setEmbedCheckout] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [resolvedServerUrl, setResolvedServerUrl] = useState<string>("");

  // Secondary waitlist / contact drawer
  const [showWaitlist, setShowWaitlist] = useState(false);
  const [waitlistEmail, setWaitlistEmail] = useState(userEmail || "");
  const [savedWaitlistEmail, setSavedWaitlistEmail] = useState<string | null>(null);
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);

  const envCheckoutUrl =
    typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env.VITE_FLOW_PLUS_CHECKOUT_URL as string | undefined)
      : undefined;

  const activeCheckoutUrl = getValidatedCheckoutUrl([
    FLOW_PLUS_CHECKOUT_URL,
    envCheckoutUrl,
    resolvedServerUrl,
    checkoutUrlFromServer,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    setStep("paywall");
    setEmbedCheckout(false);
    setIsVerifying(false);
    setPendingMessage(null);
    setWaitlistError(null);
    setWaitlistEmail((prev) => prev || userEmail || "");
  }, [isOpen, userEmail]);

  useEffect(() => {
    if (!isOpen || !showWaitlist || !userId) return;
    let active = true;
    getUserWaitlistEmail(userId)
      .then((existing) => {
        if (!active || !existing) return;
        setSavedWaitlistEmail(existing);
        setWaitlistEmail(existing);
      })
      .catch(() => {
        // Ignore non-fatal waitlist prefetch errors
      });
    return () => {
      active = false;
    };
  }, [isOpen, showWaitlist, userId]);

  if (!isOpen) return null;

  const handleSubscribeClick = async () => {
    // Open the real Pocketsflow checkout URL in a new tab if configured
    if (activeCheckoutUrl) {
      window.open(activeCheckoutUrl, "_blank", "noopener,noreferrer");
    }
    setStep("checkout");
    setPendingMessage("Payment pending — please complete checkout and refresh.");
  };

  const handleVerifyPayment = async () => {
    if (isVerifying) return;
    setIsVerifying(true);
    try {
      const result = await onVerifySubscription();
      if (result.checkoutUrl) {
        setResolvedServerUrl(result.checkoutUrl);
      }
      if (result.status === "error") {
        setPendingMessage("Payment pending — please complete checkout and refresh.");
        onSubscriptionError(
          result.message || "Could not reach payment verification service. Please try again."
        );
      } else if (!result.isFlowPlus) {
        setPendingMessage(
          result.message || "Payment pending — please complete checkout and refresh."
        );
      } else {
        setPendingMessage(null);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not verify payment status right now. Please try again.";
      onSubscriptionError(msg);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || waitlistSubmitting) return;
    setWaitlistSubmitting(true);
    setWaitlistError(null);
    try {
      const saved = await joinFlowPlusWaitlist(userId, waitlistEmail);
      setSavedWaitlistEmail(saved);
    } catch (err) {
      setWaitlistError(
        err instanceof Error
          ? err.message
          : "Could not save your waitlist email. Please try again."
      );
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  return (
    <div
      id="flow-plus-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flow-plus-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={() => {
        if (!isVerifying) onClose();
      }}
    >
      <div
        id="flow-plus-modal-card"
        className="w-full max-w-lg bg-zinc-900 border border-white/10 rounded-3xl p-6 sm:p-7 text-white shadow-2xl relative space-y-5 overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute -top-24 -right-24 w-56 h-56 rounded-full bg-violet-600/15 blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-violet-600 to-amber-500 flex items-center justify-center shadow-lg shrink-0">
              <Crown className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                  Flow Plus
                </span>
                {isFlowPlus && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Active
                  </span>
                )}
              </div>
              <h2
                id="flow-plus-modal-title"
                className="text-sm sm:text-base font-black tracking-tight leading-snug mt-0.5 text-white"
              >
                Upgrade to Flow Plus — Unlock unlimited AI, premium layouts, and advanced analytics.
              </h2>
            </div>
          </div>

          <button
            id="flow-plus-close-btn"
            type="button"
            disabled={isVerifying}
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-white/60 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close Flow Plus modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Context notice if triggered by a specific gated action */}
        {reasonMessage && !isFlowPlus && (
          <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2 relative z-10">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{reasonMessage}</span>
          </div>
        )}

        {/* Active state (ONLY shown after backend verifies active signed webhook) */}
        {isFlowPlus ? (
          <div className="space-y-4 relative z-10">
            <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-2xl p-4 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="text-xs text-emerald-100">
                <p className="font-bold">Flow Plus is verified and active on your account.</p>
                <p className="text-[11px] text-emerald-200/75 mt-0.5">
                  Unlimited AI, premium layouts, advanced analytics, and Cloud Database Vault are unlocked.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-white hover:bg-neutral-200 text-zinc-950 font-black text-xs uppercase tracking-wider transition-all cursor-pointer"
            >
              Return to Workspace
            </button>
          </div>
        ) : step === "checkout" ? (
          <div className="bg-zinc-950/90 border border-violet-500/25 rounded-2xl p-5 space-y-4 relative z-10">
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-widest text-violet-300">
                  Pocketsflow Checkout &amp; Verification
                </p>
                <p className="text-xs font-semibold text-amber-200">
                  {pendingMessage || "Payment pending — please complete checkout and refresh."}
                </p>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Your Flow Plus access unlocks automatically once Pocketsflow confirms payment for{" "}
                  <strong className="text-white/90">{userEmail || "your Google account"}</strong> via our signed webhook.
                </p>
              </div>
            </div>

            {activeCheckoutUrl ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <a
                    id="flow-plus-open-checkout-link"
                    href={activeCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[160px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Checkout</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setEmbedCheckout((v) => !v)}
                    className="py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white font-bold text-xs transition-all cursor-pointer"
                  >
                    {embedCheckout ? "Hide Embed" : "Embed Here"}
                  </button>
                </div>

                {embedCheckout && (
                  <div className="rounded-xl overflow-hidden border border-white/10 bg-black/50">
                    <iframe
                      title="Flow Plus Checkout"
                      src={activeCheckoutUrl}
                      className="w-full h-80 border-0"
                      sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-zinc-900 border border-white/10 rounded-xl p-3 text-[11px] text-white/65 leading-relaxed">
                Checkout link not configured yet. Paste your live Pocketsflow URL into{" "}
                <code className="px-1 py-0.5 rounded bg-black/50 text-amber-300 font-mono text-[10px]">
                  FLOW_PLUS_CHECKOUT_URL
                </code>{" "}
                or set{" "}
                <code className="px-1 py-0.5 rounded bg-black/50 text-amber-300 font-mono text-[10px]">
                  VITE_FLOW_PLUS_CHECKOUT_URL
                </code>{" "}
                to launch live checkout.
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                id="flow-plus-verify-payment-btn"
                type="button"
                disabled={isVerifying}
                onClick={handleVerifyPayment}
                className="flex-1 py-3 px-4 rounded-xl bg-white hover:bg-neutral-200 disabled:opacity-60 text-zinc-950 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking Status...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>I&apos;ve Paid — Refresh Status</span>
                  </>
                )}
              </button>

              <button
                id="flow-plus-back-btn"
                type="button"
                disabled={isVerifying}
                onClick={() => setStep("paywall")}
                className="py-3 px-5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-white/80 hover:text-white font-bold text-xs transition-all cursor-pointer"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Feature Grid (kept intact) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 relative z-10">
              <div className="bg-zinc-950/80 border border-white/10 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-amber-300 font-bold text-xs">
                  <Zap className="w-4 h-4 shrink-0" />
                  <span>Unlimited AI</span>
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Remove the {FREE_DAILY_AI_LIMIT}/day free cap on Flow Agent prompts &amp; workspace personalization.
                </p>
              </div>

              <div className="bg-zinc-950/80 border border-white/10 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-violet-300 font-bold text-xs">
                  <LayoutTemplate className="w-4 h-4 shrink-0" />
                  <span>Premium Layouts</span>
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Unlock the X Premium luxury slate layout and exclusive visual themes.
                </p>
              </div>

              <div className="bg-zinc-950/80 border border-white/10 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-sky-300 font-bold text-xs">
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  <span>Advanced Analytics</span>
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Access deeper velocity insights, scope splits, and momentum tracking.
                </p>
              </div>

              <div className="bg-zinc-950/80 border border-white/10 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
                  <Database className="w-4 h-4 shrink-0" />
                  <span>Cloud Database Vault</span>
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Search, inspect, and export full JSON backups of your synced workspace.
                </p>
              </div>
            </div>

            <p className="text-[11px] text-white/50 relative z-10">
              Basic task entry, deadlines, to-dos, hourly scheduling, events, Focus Space, and {FREE_DAILY_AI_LIMIT} AI prompts per day always stay free.
            </p>

            {/* Primary Actions */}
            <div className="flex flex-col sm:flex-row gap-2.5 relative z-10">
              <button
                id="subscribe-to-flow-plus-btn"
                type="button"
                onClick={handleSubscribeClick}
                className="flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white font-black text-xs uppercase tracking-wider shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Subscribe to Flow Plus</span>
              </button>

              <button
                id="flow-plus-not-now-btn"
                type="button"
                onClick={onClose}
                className="py-3 px-5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white font-bold text-xs transition-all cursor-pointer"
              >
                Not now
              </button>
            </div>

            {/* Secondary Waitlist / Direct Contact toggle */}
            <div className="pt-2 border-t border-white/5 relative z-10">
              <button
                type="button"
                onClick={() => setShowWaitlist((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] text-white/45 hover:text-white/75 transition-colors cursor-pointer py-1"
              >
                <span>Prefer to join the waitlist or email us?</span>
                {showWaitlist ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {showWaitlist && (
                <div className="mt-2.5 bg-zinc-950/90 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
                  <form onSubmit={handleJoinWaitlist} className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="flow-plus-waitlist-email"
                      type="email"
                      required
                      value={waitlistEmail}
                      onChange={(e) => setWaitlistEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="flex-1 bg-zinc-900 border border-white/10 focus:border-violet-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                    <button
                      id="flow-plus-waitlist-submit"
                      type="submit"
                      disabled={waitlistSubmitting}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 disabled:opacity-60 text-zinc-950 font-black text-xs uppercase tracking-wider transition-all cursor-pointer shrink-0"
                    >
                      {waitlistSubmitting
                        ? "Saving..."
                        : savedWaitlistEmail
                        ? "Updated"
                        : "Join Waitlist"}
                    </button>
                  </form>

                  {waitlistError && (
                    <p className="text-[11px] text-red-400">{waitlistError}</p>
                  )}

                  {savedWaitlistEmail && !waitlistError && (
                    <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Saved to waitlist: {savedWaitlistEmail}</span>
                    </p>
                  )}

                  <a
                    id="flow-plus-contact-link"
                    href={`mailto:${FLOW_CONTACT_EMAIL}?subject=${encodeURIComponent("Flow Plus Inquiry")}`}
                    className="inline-flex items-center gap-1.5 text-[11px] text-violet-300 hover:text-violet-200 font-semibold underline underline-offset-2"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Contact: {FLOW_CONTACT_EMAIL}</span>
                  </a>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
