import { useState, useEffect, useRef } from "react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import {
  Clock,
  Layers,
  Calendar,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  Timer,
  Database,
  Lock,
  CheckCircle2,
  X
} from "lucide-react";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import Dashboard from "./components/Dashboard";
import Scheduler from "./components/Scheduler";
import EventsCore from "./components/EventsCore";
import AskAI from "./components/AskAI";
import ExportHub from "./components/ExportHub";
import FocusSpace from "./components/FocusSpace";
import DatabaseVault from "./components/DatabaseVault";
import DatabaseTeaserModal from "./components/DatabaseTeaserModal";
import FlowPlusModal from "./components/FlowPlusModal";
import AppLogo from "./components/AppLogo";
import { AiQuotaStatus, ChatMessage, FlowAppData } from "./types";
import { auth, googleProvider } from "./firebase";
import {
  clearChatHistoryInFirestore,
  ensureUserWorkspace,
  getDefaultFlowAppData,
  saveChatMessageToFirestore,
  subscribeToUserWorkspace,
  syncWorkspaceDiffToFirestore,
  updateChatMessageAppliedActions,
} from "./services/firestoreSync";

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>("dashboard");
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isFlowPlus, setIsFlowPlus] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [fatalSyncError, setFatalSyncError] = useState<Error | null>(null);

  const [appData, setAppData] = useState<FlowAppData>(() => getDefaultFlowAppData("", null));
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [appliedActions, setAppliedActions] = useState<Record<string, boolean>>({});

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isPersonalizing, setIsPersonalizing] = useState<boolean>(false);
  const [goalInput, setGoalInput] = useState<string>("");
  const [dailyAiUsage, setDailyAiUsage] = useState<number>(0);
  const [serverCheckoutUrl, setServerCheckoutUrl] = useState<string>("");
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);
  const [isDbTeaserOpen, setIsDbTeaserOpen] = useState<boolean>(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);

  const isFlowPlusRef = useRef<boolean>(isFlowPlus);
  isFlowPlusRef.current = isFlowPlus;

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (type: "success" | "error" | "info", message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const appDataRef = useRef<FlowAppData>(appData);
  appDataRef.current = appData;

  const lastSyncedDataRef = useRef<FlowAppData>(appData);
  const knownCompletionDaysRef = useRef<Set<string>>(new Set());
  const chatMessagesRef = useRef<ChatMessage[]>(chatMessages);
  chatMessagesRef.current = chatMessages;

  // Throw fatal Firestore/Sync errors during render so <ErrorBoundary> handles them cleanly
  if (fatalSyncError) {
    throw fatalSyncError;
  }

  // Subscribe to Firebase Auth state and wire up Cloud Firestore listeners per user UID
  useEffect(() => {
    let activeUnsubscribe: (() => void) | null = null;
    let isCancelled = false;
    let activeUid: string | null = null;

    const cleanupWorkspaceListeners = () => {
      if (activeUnsubscribe) {
        activeUnsubscribe();
        activeUnsubscribe = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      cleanupWorkspaceListeners();

      if (!user) {
        activeUid = null;
        setFirebaseUser(null);
        setIsAuthenticated(false);
        setIsFlowPlus(false);
        const resetDefaults = getDefaultFlowAppData("", null);
        setAppData(resetDefaults);
        lastSyncedDataRef.current = resetDefaults;
        knownCompletionDaysRef.current = new Set();
        setChatMessages([]);
        setAppliedActions({});
        setGoalInput("");
        setDailyAiUsage(0);
        setIsUpgradeModalOpen(false);
        setUpgradeReason(null);
        setToast(null);
        setIsSyncing(false);
        setAuthReady(true);
        return;
      }

      activeUid = user.uid;
      setFirebaseUser(user);
      setIsAuthenticated(true);
      setIsFlowPlus(false); // Default to Free tier until subscription check resolves
      setAuthError(null);
      setFatalSyncError(null);
      setIsSyncing(true);

      const initialUserDefaults = getDefaultFlowAppData(user.email || "", user.displayName);
      setAppData(initialUserDefaults);
      lastSyncedDataRef.current = initialUserDefaults;
      knownCompletionDaysRef.current = new Set();
      setChatMessages([]);
      setAppliedActions({});
      setDailyAiUsage(0);
      setIsUpgradeModalOpen(false);
      setIsDbTeaserOpen(false);
      setUpgradeReason(null);
      setServerCheckoutUrl("");
      setGoalInput(initialUserDefaults.activeGoalText);
      setAuthReady(true);

      // Step 3: Verify Flow Plus subscription & server AI quota strictly via backend signed-webhook state
      user
        .getIdToken()
        .then(async (token) => {
          if (isCancelled || activeUid !== user.uid) return;
          const res = await fetch("/api/verify-flow-plus", {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) {
            setIsFlowPlus(false);
            return;
          }
          const data = await res.json();
          if (isCancelled || activeUid !== user.uid) return;
          setIsFlowPlus(data.isFlowPlus === true && data.verified === true && data.status === "active");
          if (typeof data.checkoutUrl === "string") {
            setServerCheckoutUrl(data.checkoutUrl);
          }
          if (data.quota && typeof data.quota.used === "number") {
            setDailyAiUsage(data.quota.used);
          }
        })
        .catch(() => {
          if (isCancelled || activeUid !== user.uid) return;
          setIsFlowPlus(false);
        });

      try {
        await ensureUserWorkspace(user);
        if (isCancelled || activeUid !== user.uid) return;

        const resetFlagKey = `flow_ai_fresh_reset_v1_${user.uid}`;
        let needsFreshChatReset = false;
        try {
          needsFreshChatReset = localStorage.getItem(resetFlagKey) !== "true";
        } catch {
          needsFreshChatReset = false;
        }
        let resetInitiated = false;

        activeUnsubscribe = subscribeToUserWorkspace(user.uid, {
          onWorkspaceDoc: (partial) => {
            setAppData((prev) => {
              const merged: FlowAppData = {
                ...prev,
                ...partial,
                personalization: partial.personalization
                  ? { ...prev.personalization, ...partial.personalization }
                  : prev.personalization,
              };
              return merged;
            });
            lastSyncedDataRef.current = {
              ...lastSyncedDataRef.current,
              ...partial,
              personalization: partial.personalization
                ? { ...lastSyncedDataRef.current.personalization, ...partial.personalization }
                : lastSyncedDataRef.current.personalization,
            };
            if (typeof partial.activeGoalText === "string") {
              setGoalInput(partial.activeGoalText);
            }
            setIsSyncing(false);
          },
          onBacklogTasks: (items) => {
            setAppData((prev) => ({ ...prev, backlogTasks: items }));
            lastSyncedDataRef.current = { ...lastSyncedDataRef.current, backlogTasks: items };
            setIsSyncing(false);
          },
          onDeadlineTasks: (items) => {
            setAppData((prev) => ({ ...prev, deadlineTasks: items }));
            lastSyncedDataRef.current = { ...lastSyncedDataRef.current, deadlineTasks: items };
            setIsSyncing(false);
          },
          onToDoTasks: (items) => {
            setAppData((prev) => ({ ...prev, toDoTasks: items }));
            lastSyncedDataRef.current = { ...lastSyncedDataRef.current, toDoTasks: items };
            setIsSyncing(false);
          },
          onOatsItems: (items) => {
            setAppData((prev) => ({ ...prev, oatsItems: items }));
            lastSyncedDataRef.current = { ...lastSyncedDataRef.current, oatsItems: items };
            setIsSyncing(false);
          },
          onScheduledTasks: (items) => {
            setAppData((prev) => ({ ...prev, scheduledTasks: items }));
            lastSyncedDataRef.current = { ...lastSyncedDataRef.current, scheduledTasks: items };
            setIsSyncing(false);
          },
          onEvents: (items) => {
            setAppData((prev) => ({ ...prev, events: items }));
            lastSyncedDataRef.current = { ...lastSyncedDataRef.current, events: items };
            setIsSyncing(false);
          },
          onCompletionDays: (history, knownKeys) => {
            knownCompletionDaysRef.current = knownKeys;
            setAppData((prev) => ({ ...prev, completionHistory: history }));
            lastSyncedDataRef.current = { ...lastSyncedDataRef.current, completionHistory: history };
          },
          onChatMessages: (messages, appliedKeysMap) => {
            if (needsFreshChatReset && !resetInitiated) {
              resetInitiated = true;
              needsFreshChatReset = false;
              try {
                localStorage.setItem(resetFlagKey, "true");
              } catch {
                // Ignore storage quota/access errors
              }
              if (messages.length > 0) {
                clearChatHistoryInFirestore(
                  user.uid,
                  messages.map((m) => m.id)
                ).catch((err) => {
                  console.warn("Could not clear previous AI chat history:", err);
                });
              }
              setChatMessages([]);
              setAppliedActions({});
              return;
            }
            setChatMessages(messages);
            setAppliedActions(appliedKeysMap);
          },
          onError: (err) => {
            setIsSyncing(false);
            setFatalSyncError(err);
          },
        });
      } catch (err) {
        if (!isCancelled) {
          setIsSyncing(false);
          setFatalSyncError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });

    return () => {
      isCancelled = true;
      cleanupWorkspaceListeners();
      unsubAuth();
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code: unknown }).code)
          : "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setAuthError("Sign-in window was closed before completing. Click below to try again.");
      } else if (code === "auth/popup-blocked") {
        setAuthError("Sign-in popup was blocked by your browser. Allow popups for this site and try again.");
      } else {
        setAuthError(
          error instanceof Error ? error.message : "Could not complete Google Sign-In. Please try again."
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setCurrentTab("dashboard");
    } catch (error) {
      console.error("Failed to sign out:", error);
    }
  };

  // Persist workspace mutations to Cloud Firestore under the authenticated user's UID
  const saveDataToServer = async (nextData: FlowAppData) => {
    if (!firebaseUser) return;
    const prevSnapshot = lastSyncedDataRef.current;
    lastSyncedDataRef.current = nextData;
    setIsSyncing(true);
    try {
      await syncWorkspaceDiffToFirestore(
        firebaseUser.uid,
        prevSnapshot,
        nextData,
        knownCompletionDaysRef.current
      );
    } catch (error) {
      setFatalSyncError(error instanceof Error ? error : new Error(String(error)));
    } finally {
      setIsSyncing(false);
    }
  };

  // Persist AI chat messages & confirmed action state to Firestore
  const handleSaveChatMessage = async (msg: ChatMessage) => {
    if (!firebaseUser) return;
    setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    try {
      await saveChatMessageToFirestore(firebaseUser.uid, msg);
    } catch (error) {
      setFatalSyncError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const handleMarkActionApplied = async (messageId: string, actionKey: string) => {
    if (!firebaseUser) return;
    setAppliedActions((prev) => ({ ...prev, [actionKey]: true }));
    const targetMsg = chatMessagesRef.current.find((m) => m.id === messageId);
    const existingKeys = targetMsg?.appliedActionKeys || [];
    const nextKeys = existingKeys.includes(actionKey)
      ? existingKeys
      : [...existingKeys, actionKey];

    setChatMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, appliedActionKeys: nextKeys } : m))
    );

    if (!targetMsg) return;
    try {
      await updateChatMessageAppliedActions(firebaseUser.uid, messageId, nextKeys);
    } catch (error) {
      setFatalSyncError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const handleClearChatHistory = async () => {
    if (!firebaseUser) return;
    const ids = chatMessagesRef.current.map((m) => m.id);
    setChatMessages([]);
    setAppliedActions({});
    try {
      await clearChatHistoryInFirestore(firebaseUser.uid, ids);
    } catch (error) {
      setFatalSyncError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const getAuthToken = async (): Promise<string | null> => {
    const activeUser = auth.currentUser || firebaseUser;
    if (!activeUser) return null;
    try {
      return await activeUser.getIdToken();
    } catch {
      return null;
    }
  };

  const handleQuotaUpdate = (quota: AiQuotaStatus) => {
    if (typeof quota.used === "number") {
      setDailyAiUsage(quota.used);
    }
    if (quota.isFlowPlus === true) {
      setIsFlowPlus(true);
    }
  };

  const openFlowPlusPaywall = (reason?: string) => {
    if (!isAuthenticated) return; // Never display paywall before authentication
    setIsDbTeaserOpen(false);
    setUpgradeReason(reason || null);
    setIsUpgradeModalOpen(true);
  };

  const handleSelectTab = (tab: string) => {
    if (tab === "database" && !isFlowPlusRef.current) {
      setIsDbTeaserOpen(true);
      return;
    }
    setCurrentTab(tab);
  };

  const handleVerifySubscription = async (): Promise<{
    isFlowPlus: boolean;
    status: "active" | "pending" | "cancelled" | "error";
    message: string;
    checkoutUrl?: string;
  }> => {
    const token = await getAuthToken();
    if (!token) {
      return {
        isFlowPlus: false,
        status: "pending",
        message: "Please sign in with Google to verify your subscription.",
      };
    }

    try {
      const res = await fetch("/api/verify-flow-plus", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json().catch(() => ({}));
      if (typeof data.checkoutUrl === "string") {
        setServerCheckoutUrl(data.checkoutUrl);
      }
      if (data.quota) {
        handleQuotaUpdate(data.quota as AiQuotaStatus);
      }

      if (!res.ok) {
        setIsFlowPlus(false);
        return {
          isFlowPlus: false,
          status: "error",
          message: data.error || "Could not verify payment status right now. Please try again.",
          checkoutUrl: data.checkoutUrl,
        };
      }

      const verifiedActive =
        data.isFlowPlus === true && data.verified === true && data.status === "active";

      if (verifiedActive) {
        setIsFlowPlus(true);
        setIsUpgradeModalOpen(false);
        setUpgradeReason(null);
        showToast("success", "Flow Plus verified! All premium features are now unlocked.");
        return {
          isFlowPlus: true,
          status: "active",
          message: data.message || "Flow Plus subscription verified and active.",
          checkoutUrl: data.checkoutUrl,
        };
      }

      setIsFlowPlus(false);
      return {
        isFlowPlus: false,
        status: data.status === "cancelled" ? "cancelled" : "pending",
        message: data.message || "Payment pending — please complete checkout and refresh.",
        checkoutUrl: data.checkoutUrl,
      };
    } catch {
      setIsFlowPlus(false);
      return {
        isFlowPlus: false,
        status: "error",
        message: "Verification service is temporarily unavailable. Please try again.",
      };
    }
  };

  const handleSubscriptionError = (message: string) => {
    setIsFlowPlus(false);
    showToast("error", message || "Could not verify payment status. Please try again.");
  };

  // Triggers Gemini AI customization of user workspace styles, colors, taglines, quotes and modules
  const triggerAIPersonalise = async (archetype?: string, customGoals?: string) => {
    if (!isAuthenticated) return;

    const currentSnapshot = appDataRef.current;
    const targetArchetype = archetype || currentSnapshot.personalization.archetype;

    // Gate premium design layouts (x_premium / luxury-slate) behind Flow Plus
    if (targetArchetype === "x_premium" && !isFlowPlusRef.current) {
      openFlowPlusPaywall("Premium X luxury layouts are a Flow Plus feature.");
      return;
    }

    const token = await getAuthToken();
    if (!token) return;

    setIsPersonalizing(true);

    const targetGoals = customGoals || goalInput || "Get organized and optimize my schedule.";

    try {
      const response = await fetch("/api/personalize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          archetype: targetArchetype,
          goals: targetGoals,
          currentTasks: currentSnapshot.deadlineTasks
        })
      });

      if (response.ok) {
        const result = await response.json();
        if (result.personalization) {
          const nextData: FlowAppData = {
            ...currentSnapshot,
            personalization: result.personalization,
            isPremiumX: result.isPremiumX || targetArchetype === "x_premium" || currentSnapshot.isPremiumX,
            activeGoalText: targetGoals
          };
          setAppData(nextData);
          setGoalInput(targetGoals);
          await saveDataToServer(nextData);
        }
      }
    } catch (error) {
      console.error("AI personalization generation failed: ", error);
    } finally {
      setIsPersonalizing(false);
    }
  };

  // Set page primary accent color as CSS custom property
  useEffect(() => {
    if (appData.personalization.primaryColor) {
      document.documentElement.style.setProperty(
        "--primary-accent",
        appData.personalization.primaryColor
      );
    }
  }, [appData.personalization.primaryColor]);

  // Compute visual themes classes
  const getThemeWrapperClass = () => {
    switch (appData.personalization.themeStyle) {
      case "organic-mint":
        return "bg-slate-100 text-slate-800 transition-colors duration-500 font-sans selection:bg-emerald-100 selection:text-emerald-900";
      case "tech-mono":
        return "bg-black text-neutral-100 transition-colors duration-500 font-mono selection:bg-cyan-950 selection:text-cyan-400";
      case "luxury-slate":
        return "bg-slate-950 text-amber-50/90 transition-colors duration-500 font-sans selection:bg-amber-950 selection:text-amber-200";
      case "fluid-cosmic":
      default:
        return "bg-zinc-950 text-white transition-colors duration-500 font-sans selection:bg-violet-950 selection:text-violet-300";
    }
  };

  const getSubPanelBg = () => {
    switch (appData.personalization.themeStyle) {
      case "organic-mint":
        return "bg-white border-emerald-100 shadow-lg text-slate-800";
      case "tech-mono":
        return "bg-neutral-950 border-neutral-800 shadow-[0_0_15px_rgba(0,0,0,0.5)] text-neutral-100";
      case "luxury-slate":
        return "bg-amber-950/20 border-amber-900 text-amber-50/90";
      case "fluid-cosmic":
      default:
        return "bg-zinc-900 border-zinc-800 shadow-xl text-white";
    }
  };

  const syncEmail = firebaseUser?.email || appData.accountEmail || "";

  const renderActiveTab = () => {
    switch (currentTab) {
      case "dashboard":
        return (
          <Dashboard
            appData={appData}
            setAppData={setAppData}
            saveDataToServer={saveDataToServer}
            setCurrentTab={handleSelectTab}
            isPro={isFlowPlus}
            dailyAiUsage={dailyAiUsage}
            onOpenUpgrade={() => openFlowPlusPaywall()}
          />
        );
      case "oats":
      case "deadlines":
      case "todos":
        return (
          <Dashboard
            appData={appData}
            setAppData={setAppData}
            saveDataToServer={saveDataToServer}
            setCurrentTab={handleSelectTab}
            isPro={isFlowPlus}
            dailyAiUsage={dailyAiUsage}
            onOpenUpgrade={() => openFlowPlusPaywall()}
          />
        );
      case "scheduling":
        return (
          <Scheduler
            appData={appData}
            setAppData={setAppData}
            saveDataToServer={saveDataToServer}
          />
        );
      case "events":
        return (
          <EventsCore
            appData={appData}
            setAppData={setAppData}
            saveDataToServer={saveDataToServer}
            getAuthToken={getAuthToken}
          />
        );
      case "focus":
        return (
          <FocusSpace
            appData={appData}
            setAppData={setAppData}
            saveDataToServer={saveDataToServer}
          />
        );
      case "database":
        return (
          <DatabaseVault
            appData={appData}
            chatMessages={chatMessages}
            isPro={isFlowPlus}
            onOpenUpgrade={() => openFlowPlusPaywall("Cloud Database Vault is a Flow Plus feature.")}
          />
        );
      case "exporthub":
        return (
          <ExportHub
            appData={appData}
            syncEmail={syncEmail}
          />
        );
      case "ask_ai":
      default:
        return (
          <AskAI
            appData={appData}
            setAppData={setAppData}
            saveDataToServer={saveDataToServer}
            triggerAIPersonalise={triggerAIPersonalise}
            isPersonalizing={isPersonalizing}
            setCurrentTab={handleSelectTab}
            chatMessages={chatMessages}
            appliedActions={appliedActions}
            onSaveChatMessage={handleSaveChatMessage}
            onMarkActionApplied={handleMarkActionApplied}
            onClearChatHistory={handleClearChatHistory}
            isPro={isFlowPlus}
            dailyAiUsage={dailyAiUsage}
            isAuthenticated={isAuthenticated}
            getAuthToken={getAuthToken}
            onQuotaUpdate={handleQuotaUpdate}
            onRequestSignIn={handleGoogleSignIn}
            onOpenUpgrade={() => openFlowPlusPaywall("Upgrade to Flow Plus for unlimited AI prompts.")}
          />
        );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-zinc-950 text-white gap-4">
        <AppLogo size="xl" showText={false} />
        <p className="text-xs text-white/50 font-semibold tracking-wider uppercase animate-pulse">
          Restoring workspace session...
        </p>
      </div>
    );
  }

  return (
    <div id="flow-app-root" className={`min-h-screen flex text-sm overflow-hidden ${getThemeWrapperClass()}`}>

      {!isAuthenticated || !firebaseUser ? (
        <div id="flow-registration-portal" className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-zinc-950 text-white relative">
          <div className="absolute inset-0 bg-radial from-violet-950/20 via-black to-black -z-10 pointer-events-none" />

          <div className="w-full max-w-md bg-zinc-900/60 p-6 sm:p-8 rounded-3xl border border-white/5 space-y-5 sm:space-y-6 text-center shadow-2xl relative overflow-hidden animate-fade-in backdrop-blur-md">
            {/* Ambient visual overlay */}
            <div className="absolute top-[-100px] right-[-100px] w-64 h-64 rounded-full bg-gradient-to-tr from-violet-600/10 via-pink-500/5 to-amber-500/5 blur-xl pointer-events-none" />

            <div className="flex flex-col items-center gap-4 sm:gap-5">
              <AppLogo size="xl" showText={true} />
              <div>
                <p className="text-[9px] sm:text-[10px] font-black text-[#a1b7a4] uppercase tracking-[0.25em] text-center">Autonomous Workspace V2</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs text-white/75 leading-relaxed font-sans">
                Sign in with your <strong>Google account</strong> to launch your private Flow workspace.
              </p>
              <p className="text-[10px] text-white/40 leading-normal">
                Your tasks, themes, personalization settings, and Flow AI chat history sync automatically in real time across your laptop, phone, and tablet.
              </p>
            </div>

            {authError && (
              <div className="bg-red-950/30 border border-red-500/20 text-red-300 rounded-xl p-3 text-xs flex items-center gap-2 text-left animate-fade-in">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                <span className="leading-tight font-medium text-[11px]">{authError}</span>
              </div>
            )}

            <button
              id="google-signin-btn"
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authLoading}
              className="w-full py-3.5 px-4 bg-white hover:bg-neutral-200 disabled:opacity-60 text-zinc-950 font-black text-xs uppercase tracking-widest rounded-xl transition-all shadow-md active:scale-95 cursor-pointer flex items-center justify-center gap-3"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{authLoading ? "Connecting with Google..." : "Continue with Google"}</span>
            </button>

            <div className="flex items-center justify-center gap-3 pt-3 border-t border-white/5 text-[9px] text-white/30">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500/70" />
                Private Per-User Storage
              </span>
              <span>•</span>
              <span>Real-Time Multi-Device Sync</span>
            </div>
          </div>
        </div>
      ) : (
        <>
          <Sidebar
            currentTab={currentTab}
            setCurrentTab={handleSelectTab}
            appData={appData}
            setAppData={setAppData}
            syncEmail={syncEmail}
            userDisplayName={firebaseUser.displayName || undefined}
            userPhotoUrl={firebaseUser.photoURL || undefined}
            onLogout={handleLogout}
            triggerAIPersonalise={triggerAIPersonalise}
            isSyncing={isSyncing}
            isPro={isFlowPlus}
            onOpenUpgrade={() => openFlowPlusPaywall()}
          />

          {/* Main Workspace Frame container */}
          <main id="flow-app-main" className="flex-1 flex flex-col h-screen overflow-hidden relative">

            {/* Customized Dynamic AI Personalized Header */}
            <Header
              appData={appData}
              triggerAIPersonalise={triggerAIPersonalise}
              goalInput={goalInput}
              setGoalInput={setGoalInput}
              isPersonalizing={isPersonalizing}
              syncEmail={syncEmail}
              onLogout={handleLogout}
              isPro={isFlowPlus}
              onOpenUpgrade={() => openFlowPlusPaywall()}
            />

            {/* Display interactive warnings/sync-status overlays */}
            {isPersonalizing && (
              <div className="absolute inset-0 bg-neutral-950 z-50 flex flex-col items-center justify-center gap-4 animate-fade-in">
                <div className="relative flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-tr from-violet-600 via-amber-400 to-emerald-400 animate-spin">
                  <div className="absolute inset-[3px] rounded-full bg-zinc-950 flex items-center justify-center">
                    <span className="font-extrabold text-sm text-white">AI</span>
                  </div>
                </div>
                <div className="text-center">
                  <h4 className="font-bold text-sm tracking-tight text-white mb-1">Evolving Flow Workspace</h4>
                  <p className="text-xs text-white/60">Gemini model 'gemini-3.5-flash' is tailoring layouts &amp; styles...</p>
                </div>
              </div>
            )}

            {/* Content canvas - keeps everything structured inside single glass card viewport */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 space-y-4 pb-20 md:pb-6">
              <div className={`p-3 sm:p-6 lg:p-8 rounded-2xl md:rounded-3xl border ${getSubPanelBg()} transition-all duration-500`}>

                {/* Direct Tab bar shortcut header inside the widget for fast routing click - HIDDEN on mobile because we have a dedicated bottom navbar! */}
                <div className="hidden md:flex items-center gap-3 border-b border-white/5 pb-4 mb-6">
                  <button
                    id="dash-shortcut-back"
                    onClick={() => setCurrentTab("dashboard")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      currentTab === "dashboard" || currentTab === "oats" || currentTab === "deadlines" || currentTab === "todos"
                        ? "bg-white/10 text-white font-heavy"
                        : "text-white/40 hover:text-white"
                    }`}
                  >
                    Board Focal View
                  </button>
                  <button
                    id="sched-shortcut-back"
                    onClick={() => setCurrentTab("scheduling")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      currentTab === "scheduling"
                        ? "bg-white/10 text-white font-heavy"
                        : "text-white/40 hover:text-white"
                    }`}
                  >
                    Scheduling Grid
                  </button>
                  <button
                    id="events-shortcut-back"
                    onClick={() => setCurrentTab("events")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      currentTab === "events"
                        ? "bg-white/10 text-white font-heavy"
                        : "text-white/40 hover:text-white"
                    }`}
                  >
                    Events Scope Audit
                  </button>
                  <button
                    id="focus-shortcut-back"
                    onClick={() => setCurrentTab("focus")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      currentTab === "focus"
                        ? "bg-white/10 text-white font-heavy"
                        : "text-white/40 hover:text-white"
                    }`}
                  >
                    Focus Space
                  </button>
                  <button
                    id="askai-shortcut-back"
                    onClick={() => setCurrentTab("ask_ai")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      currentTab === "ask_ai"
                        ? "bg-white/10 text-white font-heavy"
                        : "text-white/40 hover:text-white"
                    }`}
                  >
                    Ask Flow AI
                  </button>
                  <button
                    id="database-shortcut-back"
                    onClick={() => handleSelectTab("database")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                      currentTab === "database"
                        ? "bg-white/10 text-white font-heavy"
                        : "text-white/40 hover:text-white"
                    }`}
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Cloud Database</span>
                    {!isFlowPlus && <Lock className="w-3 h-3 text-amber-300" />}
                  </button>
                </div>

                {/* Display active node */}
                {renderActiveTab()}

              </div>
            </div>

            {/* Mobile Sticky Bottom Tab Bar */}
            <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/90 border-t border-white/5 backdrop-blur-xl flex justify-around items-center py-2 px-1 pb-safe shadow-[0_-5px_25px_rgba(0,0,0,0.8)]">
              {[
                { id: "dashboard", label: "Board", icon: Layers },
                { id: "scheduling", label: "Schedule", icon: Calendar },
                { id: "events", label: "Events", icon: Clock },
                { id: "focus", label: "Focus", icon: Timer },
                { id: "ask_ai", label: "Ask AI", icon: Sparkles }
              ].map((tab) => {
                const TabIcon = tab.icon;
                const isActive = currentTab === tab.id || (tab.id === "dashboard" && (currentTab === "oats" || currentTab === "deadlines" || currentTab === "todos"));
                return (
                  <button
                    key={tab.id}
                    id={`bottom-tab-${tab.id}`}
                    onClick={() => setCurrentTab(tab.id)}
                    className={`flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-xl transition-all cursor-pointer ${
                      isActive
                        ? "text-white font-black"
                        : "text-white/40 hover:text-white"
                    }`}
                  >
                    <TabIcon className={`w-5 h-5 transition-transform ${isActive ? "scale-110" : "scale-100"}`} style={isActive ? { color: appData.personalization.primaryColor } : {}} />
                    <span className="text-[9px] uppercase tracking-wider font-extrabold">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

          </main>

          <FlowPlusModal
            isOpen={isUpgradeModalOpen}
            onClose={() => {
              setIsUpgradeModalOpen(false);
              setUpgradeReason(null);
            }}
            userId={firebaseUser.uid}
            userEmail={syncEmail}
            isFlowPlus={isFlowPlus}
            reasonMessage={upgradeReason}
            checkoutUrlFromServer={serverCheckoutUrl}
            onVerifySubscription={handleVerifySubscription}
            onSubscriptionError={handleSubscriptionError}
          />

          <DatabaseTeaserModal
            isOpen={isDbTeaserOpen}
            onClose={() => setIsDbTeaserOpen(false)}
            onUpgrade={() => {
              setIsDbTeaserOpen(false);
              openFlowPlusPaywall("Cloud Database Vault is a Flow Plus feature.");
            }}
          />

          {/* Friendly Toast Notifications (only shown when authenticated) */}
          {toast && (
            <div
              id="flow-toast"
              role="status"
              aria-live="polite"
              className={`fixed top-5 right-5 z-[60] max-w-sm px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-md flex items-center gap-2.5 text-xs font-semibold animate-fade-in ${
                toast.type === "success"
                  ? "bg-emerald-950/90 border-emerald-500/40 text-emerald-100"
                  : toast.type === "error"
                  ? "bg-red-950/90 border-red-500/40 text-red-100"
                  : "bg-zinc-900/95 border-white/15 text-white"
              }`}
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 ${
                    toast.type === "error" ? "text-red-400" : "text-amber-300"
                  }`}
                />
              )}
              <span className="leading-snug flex-1">{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-1 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
