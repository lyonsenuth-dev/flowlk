import React, { useState, useRef, useEffect } from "react";
import { 
  Send, 
  Sparkles, 
  User, 
  Globe, 
  Search, 
  ExternalLink,
  RotateCcw,
  Bot,
  Zap,
  Brain,
  Cpu,
  CheckCircle2,
  Calendar,
  Clock,
  ListTodo,
  BookOpen,
  Check,
  Copy,
  ChevronDown,
  Settings,
  HelpCircle,
  FileText,
  Sliders,
  AlertCircle,
  Lock,
  Crown
} from "lucide-react";
import { AiQuotaStatus, FlowAppData, ChatMessage, FlowActionPayload, FREE_DAILY_AI_LIMIT, ToDoTask, DeadlineTask, ScheduledTask, FlowEvent, OatsItem } from "../types";
import { buildTodayCompletionSnapshot } from "../utils/taskCompletionAnalytics";

interface AskAIProps {
  appData: FlowAppData;
  setAppData: (data: FlowAppData | ((prev: FlowAppData) => FlowAppData)) => void;
  saveDataToServer?: (data: FlowAppData) => void;
  triggerAIPersonalise: (archetype?: string, customGoal?: string) => void;
  isPersonalizing: boolean;
  setCurrentTab?: (tab: string) => void;
  chatMessages: ChatMessage[];
  appliedActions: Record<string, boolean>;
  onSaveChatMessage: (msg: ChatMessage) => void;
  onMarkActionApplied: (messageId: string, actionKey: string) => void;
  onClearChatHistory: () => void;
  isPro?: boolean;
  dailyAiUsage?: number;
  isAuthenticated?: boolean;
  getAuthToken?: () => Promise<string | null>;
  onQuotaUpdate?: (quota: AiQuotaStatus) => void;
  onRequestSignIn?: () => void;
  onOpenUpgrade?: () => void;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: "msg-welcome",
  sender: "bot",
  text: "Hey! How can I help you today?",
  timestamp: Date.now(),
  model: "gemini-3.5-flash"
};

export default function AskAI({
  appData,
  setAppData,
  saveDataToServer,
  triggerAIPersonalise,
  isPersonalizing,
  setCurrentTab,
  chatMessages,
  appliedActions,
  onSaveChatMessage,
  onMarkActionApplied,
  onClearChatHistory,
  isPro = false,
  dailyAiUsage = 0,
  isAuthenticated = false,
  getAuthToken,
  onQuotaUpdate,
  onRequestSignIn,
  onOpenUpgrade,
}: AskAIProps) {
  // Model state:
  // - gemini-3.5-flash for general tasks & Search Grounding (with googleSearch tool)
  // - gemini-3.1-pro-preview for particularly complex tasks
  // - gemini-3.1-flash-lite for tasks that should happen fast
  const [selectedModel, setSelectedModel] = useState<"gemini-3.5-flash" | "gemini-3.1-pro-preview" | "gemini-3.1-flash-lite">("gemini-3.5-flash");
  
  // Search Grounding toggle
  const [enableSearch, setEnableSearch] = useState<boolean>(false);

  // Role / Persona selection
  const [currentRole, setCurrentRole] = useState<"autonomous_os" | "deep_thinker" | "fast_organizer">("autonomous_os");

  // Custom system instruction drawer/state
  const [showRoleSettings, setShowRoleSettings] = useState<boolean>(false);
  const [customRoleInstruction, setCustomRoleInstruction] = useState<string>("");

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [limitReachedError, setLimitReachedError] = useState<string | null>(null);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);

  const remainingQuota = isPro ? null : Math.max(0, FREE_DAILY_AI_LIMIT - (dailyAiUsage || 0));
  const isQuotaExhausted = !isPro && remainingQuota !== null && remainingQuota <= 0;

  const messages = chatMessages.length > 0 ? chatMessages : [WELCOME_MESSAGE];
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isLoading]);

  // When Search Grounding is toggled ON, ensure model is gemini-3.5-flash as instructed
  const handleToggleSearch = () => {
    const nextState = !enableSearch;
    setEnableSearch(nextState);
    if (nextState) {
      // Prompt specifically requests: Use gemini-3.5-flash (with googleSearch tool)
      setSelectedModel("gemini-3.5-flash");
    }
  };

  const handleSelectModel = (model: "gemini-3.5-flash" | "gemini-3.1-pro-preview" | "gemini-3.1-flash-lite") => {
    setSelectedModel(model);
    // If selecting a model other than gemini-3.5-flash, turn off search grounding
    if (model !== "gemini-3.5-flash" && enableSearch) {
      setEnableSearch(false);
    }
  };

  const handleClearHistory = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    setConfirmClear(false);
    onClearChatHistory();
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Helper to extract JSON flow-action blocks from message text
  const extractFlowActions = (text: string): { cleanText: string; actions: FlowActionPayload[] } => {
    const regex = /```flow-action\s*([\s\S]*?)\s*```/g;
    const actions: FlowActionPayload[] = [];
    let match;

    while ((match = regex.exec(text)) !== null) {
      try {
        const parsed = JSON.parse(match[1]);
        if (parsed.action && parsed.title) {
          actions.push(parsed);
        }
      } catch (err) {
        console.warn("Could not parse flow-action block:", err);
      }
    }

    const cleanText = text.replace(regex, "").trim();
    return { cleanText, actions };
  };

  // Human-in-the-loop action confirmation handler
  const handleConfirmAction = (messageId: string, actionKey: string, actionPayload: FlowActionPayload) => {
    const { action, title, details, data } = actionPayload;

    let updated: FlowAppData = { ...appData };

    if (action === "schedule") {
      const dayIdx = typeof data?.dayIndex === "number" ? data.dayIndex : 1;
      const hourSlot = typeof data?.hour === "number" ? data.hour : 14;
      const newScheduled: ScheduledTask = {
        id: `sched-${Date.now()}`,
        title: title,
        dayIndex: dayIdx,
        hour: hourSlot
      };
      updated.scheduledTasks = [...appData.scheduledTasks, newScheduled];
    } else if (action === "deadline") {
      const newDeadline: DeadlineTask = {
        id: `dl-${Date.now()}`,
        title: title,
        dueDate: data?.dueDate || "Next week",
        intensity: data?.intensity || "high",
        completed: false,
        createdAt: new Date().toISOString(),
      };
      updated.deadlineTasks = [...appData.deadlineTasks, newDeadline];
      const snap = buildTodayCompletionSnapshot(updated.deadlineTasks, updated.toDoTasks);
      updated.completionHistory = { ...(appData.completionHistory || {}), [snap.dateKey]: snap.entry };
    } else if (action === "todo") {
      const newTodo: ToDoTask = {
        id: `td-${Date.now()}`,
        title: title,
        category: data?.category || "General",
        completed: false,
        createdAt: new Date().toISOString(),
      };
      updated.toDoTasks = [...appData.toDoTasks, newTodo];
      const snap = buildTodayCompletionSnapshot(updated.deadlineTasks, updated.toDoTasks);
      updated.completionHistory = { ...(appData.completionHistory || {}), [snap.dateKey]: snap.entry };
    } else if (action === "event") {
      const newEvent: FlowEvent = {
        id: `ev-${Date.now()}`,
        title: title,
        date: data?.date || new Date().toISOString().slice(0, 10),
        description: details || "Planned by Flow Agent",
        evaluatedScope: data?.evaluatedScope || "General"
      };
      updated.events = [...appData.events, newEvent];
    } else if (action === "oats") {
      const newOats: OatsItem = {
        id: `oats-${Date.now()}`,
        title: title,
        sourceApp: data?.sourceApp || "Flow",
        value: data?.value || "Active Target",
        importance: data?.intensity || "medium"
      };
      updated.oatsItems = [...appData.oatsItems, newOats];
    }

    setAppData(updated);
    if (saveDataToServer) {
      saveDataToServer(updated);
    }
    onMarkActionApplied(messageId, actionKey);
  };

  // Fetch helper with jittered exponential backoff for transient errors / rate limits
  const fetchFlowAgentWithBackoff = async (
    payload: Record<string, unknown>,
    token: string
  ): Promise<Response> => {
    const maxAttempts = 3;
    const baseDelayMs = 800;

    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetch("/api/flow-agent", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        // Never retry auth errors or server-enforced daily quota exhaustion
        if (res.status === 401 || res.status === 403) {
          return res;
        }
        if (res.status === 429) {
          const clone = res.clone();
          const body = await clone.json().catch(() => ({}));
          if (body?.code === "QUOTA_EXCEEDED") {
            return res;
          }
        }

        const isRetryable = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
        if (!isRetryable || attempt === maxAttempts - 1) {
          return res;
        }
      } catch (err) {
        lastError = err;
        if (attempt === maxAttempts - 1) {
          throw err;
        }
      }

      const delayMs = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      setRetryStatus(`Connection busy — retrying (${attempt + 2}/${maxAttempts})...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    throw lastError || new Error("Flow Agent request failed after retries.");
  };

  // Send message to authenticated, server-quota-enforced /api/flow-agent endpoint
  const handleSendMessage = async (customPrompt?: string) => {
    const promptToSend = (customPrompt || input).trim();
    if (!promptToSend || isLoading) return;

    // Prompt Google Sign-In first if user is not authenticated
    if (!isAuthenticated || !getAuthToken) {
      if (onRequestSignIn) onRequestSignIn();
      return;
    }

    // Stop cleanly without looping if daily Free quota is already exhausted
    if (isQuotaExhausted) {
      setLimitReachedError(
        `You've used all ${FREE_DAILY_AI_LIMIT} free AI prompts today. Upgrade to Flow Plus for unlimited AI.`
      );
      return;
    }

    const token = await getAuthToken();
    if (!token) {
      if (onRequestSignIn) onRequestSignIn();
      return;
    }

    setLimitReachedError(null);
    setRetryStatus(null);

    const userMessage: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      text: promptToSend,
      timestamp: Date.now()
    };

    const updatedMessages = [...chatMessages, userMessage];
    onSaveChatMessage(userMessage);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetchFlowAgentWithBackoff(
        {
          messages: updatedMessages.map(m => ({
            role: m.sender === "user" ? "user" : "model",
            text: m.text
          })),
          model: selectedModel,
          enableSearch: enableSearch,
          role: currentRole,
          customSystemInstruction: customRoleInstruction
        },
        token
      );

      const data = await res.json().catch(() => ({}));

      if (data?.quota && onQuotaUpdate) {
        onQuotaUpdate(data.quota as AiQuotaStatus);
      }

      if (res.status === 401) {
        if (onRequestSignIn) onRequestSignIn();
        return;
      }

      if (res.status === 429 && data?.code === "QUOTA_EXCEEDED") {
        setLimitReachedError(
          data.error ||
            `You've used all ${FREE_DAILY_AI_LIMIT} free AI prompts today. Upgrade to Flow Plus for unlimited AI.`
        );
        return;
      }

      if (!res.ok) {
        throw new Error(data?.error || `Server returned error: ${res.status}`);
      }

      const botMessage: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: "bot",
        text: data.text || "No response received.",
        timestamp: Date.now(),
        model: data.model || selectedModel,
        sources: data.sources || [],
        searchQueries: data.searchQueries || []
      };

      onSaveChatMessage(botMessage);

    } catch (err: any) {
      console.error("Flow Agent request failed:", err);
      const errorMessage: ChatMessage = {
        id: `bot-err-${Date.now()}`,
        sender: "bot",
        text: err?.message || "Failed to connect to the AI service. Please check your connection and try again.",
        timestamp: Date.now(),
        model: selectedModel
      };
      onSaveChatMessage(errorMessage);
    } finally {
      setRetryStatus(null);
      setIsLoading(false);
    }
  };

  // Markdown renderer for assistant messages
  const renderFormattedMarkdown = (text: string) => {
    // Check if there is an intent badge
    let intentBadge = null;
    let mainContent = text;

    if (text.startsWith("[Intent: Knowledge Request]")) {
      intentBadge = (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-500/15 text-sky-400 border border-sky-500/30 mb-2">
          <Globe className="w-3 h-3" /> Knowledge Request
        </span>
      );
      mainContent = text.replace("[Intent: Knowledge Request]", "").trim();
    } else if (text.startsWith("[Intent: Task Request]")) {
      intentBadge = (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-violet-500/15 text-violet-300 border border-violet-500/30 mb-2">
          <Zap className="w-3 h-3 text-amber-400" /> Task Request
        </span>
      );
      mainContent = text.replace("[Intent: Task Request]", "").trim();
    } else if (text.startsWith("[Intent: Hybrid Request]")) {
      intentBadge = (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 mb-2">
          <Sparkles className="w-3 h-3 text-yellow-300" /> Hybrid Request
        </span>
      );
      mainContent = text.replace("[Intent: Hybrid Request]", "").trim();
    }

    const lines = mainContent.split("\n");

    return (
      <div className="space-y-1.5">
        {intentBadge}
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (trimmed.startsWith("###")) {
            return (
              <h4 key={idx} className="text-xs font-black uppercase tracking-wider text-violet-300 mt-2.5 mb-1 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-400"></span>
                {trimmed.replace("###", "").trim()}
              </h4>
            );
          }
          if (trimmed.startsWith("##")) {
            return (
              <h3 key={idx} className="text-xs sm:text-sm font-extrabold text-white mt-3 mb-1 border-b border-white/10 pb-1">
                {trimmed.replace("##", "").trim()}
              </h3>
            );
          }
          if (trimmed.startsWith("#")) {
            return (
              <h2 key={idx} className="text-sm font-black text-white mt-3 mb-1">
                {trimmed.replace("#", "").trim()}
              </h2>
            );
          }
          if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
            const itemText = trimmed.slice(2);
            return (
              <li key={idx} className="ml-4 list-disc text-white/85 my-0.5 text-xs leading-relaxed">
                {renderInlineStyles(itemText)}
              </li>
            );
          }
          if (/^\d+\.\s/.test(trimmed)) {
            const numMatch = trimmed.match(/^(\d+)\.\s(.*)/);
            if (numMatch) {
              return (
                <div key={idx} className="ml-2 flex items-start gap-1.5 text-xs text-white/85 my-0.5 leading-relaxed">
                  <span className="font-mono font-bold text-violet-400 shrink-0">{numMatch[1]}.</span>
                  <div>{renderInlineStyles(numMatch[2])}</div>
                </div>
              );
            }
          }
          if (trimmed === "") {
            return <div key={idx} className="h-1.5" />;
          }
          return (
            <p key={idx} className="text-xs text-white/90 leading-relaxed font-sans">
              {renderInlineStyles(trimmed)}
            </p>
          );
        })}
      </div>
    );
  };

  const renderInlineStyles = (text: string) => {
    // Basic bold and code tags
    const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i} className="text-violet-200 font-bold">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={i} className="px-1.5 py-0.5 rounded bg-black/40 text-amber-300 font-mono text-[11px] border border-white/5">{part.slice(1, -1)}</code>;
      }
      return part;
    });
  };

  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <div id="flow-agent-chatbot" className="bg-zinc-950/70 p-3 sm:p-5 lg:p-6 rounded-2xl md:rounded-3xl border border-white/5 flex flex-col h-[750px] max-w-5xl mx-auto shadow-2xl relative overflow-hidden backdrop-blur-md">
      
      {/* Top Header Control Bar */}
      <div className="flex flex-col gap-3 pb-3 border-b border-white/5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Agent Identity Title */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-violet-500/20">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">Flow Agent</h3>
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Ready
                </span>
              </div>
              <p className="text-[10px] text-white/50 hidden sm:block">Your general-purpose AI assistant</p>
            </div>
          </div>

          {/* Action Tools & Model Pill Toggles */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Server-Enforced AI Quota Badge */}
            <div
              id="ask-ai-quota-badge"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-black border ${
                isPro
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
                  : isQuotaExhausted
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/35"
                  : "bg-violet-500/10 text-violet-200 border-violet-500/25"
              }`}
              title={
                isPro
                  ? "Verified Flow Plus — Unlimited AI quota"
                  : `${dailyAiUsage} used, ${remainingQuota} remaining today (resets daily UTC)`
              }
            >
              {isPro ? (
                <>
                  <Crown className="w-3 h-3 text-emerald-300" />
                  <span>Unlimited Quota</span>
                </>
              ) : (
                <>
                  {isQuotaExhausted ? (
                    <Lock className="w-3 h-3 text-amber-300" />
                  ) : (
                    <Sparkles className="w-3 h-3 text-violet-300" />
                  )}
                  <span>
                    {remainingQuota}/{FREE_DAILY_AI_LIMIT} AI today
                  </span>
                </>
              )}
            </div>
            
            {/* Google Search Grounding Toggle */}
            <button
              id="btn-toggle-search-grounding"
              onClick={handleToggleSearch}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer border ${
                enableSearch
                  ? "bg-sky-500/20 text-sky-300 border-sky-400/40 shadow-sm shadow-sky-500/15"
                  : "bg-white/5 text-white/50 border-white/5 hover:text-white hover:bg-white/10"
              }`}
              title="Toggle Google Search Grounding for live internet accuracy"
            >
              <Globe className={`w-3.5 h-3.5 ${enableSearch ? "text-sky-400 animate-pulse" : "text-white/40"}`} />
              <span>Search Grounding</span>
              {enableSearch && <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>}
            </button>

            {/* Role Config Modal Toggle */}
            <button
              id="btn-role-settings"
              onClick={() => setShowRoleSettings(!showRoleSettings)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                showRoleSettings
                  ? "bg-violet-600/30 text-violet-300 border-violet-400/40"
                  : "bg-white/5 text-white/50 border-white/5 hover:text-white"
              }`}
              title="Configure Chatbot Roles & System Directives"
            >
              <Sliders className="w-3 h-3" />
              <span>Roles</span>
            </button>

            {/* Clear History */}
            <button
              id="btn-clear-chat"
              onClick={handleClearHistory}
              className={`px-2 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1 text-[10px] font-bold ${
                confirmClear
                  ? "bg-red-500/20 text-red-300 border-red-500/40"
                  : "bg-white/5 hover:bg-white/10 text-white/40 hover:text-red-400 border-white/5"
              }`}
              title={confirmClear ? "Click again to confirm clearing chat history" : "Reset conversation"}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {confirmClear && <span>Confirm Clear</span>}
            </button>
          </div>
        </div>

        {/* Model Selector Pill Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] uppercase tracking-wider font-bold text-white/40 mr-1">Active Model:</span>
            
            {/* gemini-3.5-flash (General & Search) */}
            <button
              id="model-select-3-5-flash"
              onClick={() => handleSelectModel("gemini-3.5-flash")}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wide uppercase transition-all cursor-pointer flex items-center gap-1.5 border ${
                selectedModel === "gemini-3.5-flash"
                  ? "bg-violet-600 text-white border-violet-400 shadow-md shadow-violet-600/30"
                  : "bg-white/5 text-white/50 border-white/5 hover:text-white hover:bg-white/10"
              }`}
            >
              <Brain className="w-3 h-3 text-amber-300" />
              <span>gemini-3.5-flash</span>
              <span className="text-[8px] opacity-75 font-normal">(General)</span>
            </button>

            {/* gemini-3.1-pro-preview (Complex Tasks) */}
            <button
              id="model-select-3-1-pro"
              onClick={() => handleSelectModel("gemini-3.1-pro-preview")}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wide uppercase transition-all cursor-pointer flex items-center gap-1.5 border ${
                selectedModel === "gemini-3.1-pro-preview"
                  ? "bg-indigo-600 text-white border-indigo-400 shadow-md shadow-indigo-600/30"
                  : "bg-white/5 text-white/50 border-white/5 hover:text-white hover:bg-white/10"
              }`}
            >
              <Cpu className="w-3 h-3 text-cyan-300" />
              <span>gemini-3.1-pro-preview</span>
              <span className="text-[8px] opacity-75 font-normal">(Complex)</span>
            </button>

            {/* gemini-3.1-flash-lite (Fast Tasks) */}
            <button
              id="model-select-3-1-lite"
              onClick={() => handleSelectModel("gemini-3.1-flash-lite")}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wide uppercase transition-all cursor-pointer flex items-center gap-1.5 border ${
                selectedModel === "gemini-3.1-flash-lite"
                  ? "bg-amber-600 text-white border-amber-400 shadow-md shadow-amber-600/30"
                  : "bg-white/5 text-white/50 border-white/5 hover:text-white hover:bg-white/10"
              }`}
            >
              <Zap className="w-3 h-3 text-yellow-300" />
              <span>gemini-3.1-flash-lite</span>
              <span className="text-[8px] opacity-75 font-normal">(Fast)</span>
            </button>
          </div>

          {/* Search indicator badge */}
          {enableSearch && (
            <div className="flex items-center gap-1.5 text-[9px] font-bold text-sky-400 bg-sky-950/40 border border-sky-500/20 px-2 py-0.5 rounded-md">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping"></span>
              <span>Google Search Grounding Connected</span>
            </div>
          )}
        </div>
      </div>

      {/* Role Configuration Drawer (if toggled) */}
      {showRoleSettings && (
        <div className="bg-zinc-900 border border-violet-500/20 rounded-2xl p-4 my-2 text-xs space-y-3 animate-fade-in shadow-xl">
          <div className="flex items-center justify-between">
            <h4 className="font-black uppercase tracking-wider text-violet-300 text-[11px] flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5" />
              Chatbot Role & System Instructions
            </h4>
            <button
              onClick={() => setShowRoleSettings(false)}
              className="text-white/40 hover:text-white text-xs cursor-pointer font-bold"
            >
              ✕ Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                id: "autonomous_os",
                name: "Flow Assistant",
                desc: "Balanced general-purpose helper for questions, writing, and planning.",
                icon: Bot
              },
              {
                id: "deep_thinker",
                name: "Deep Thinker",
                desc: "Detailed analysis and step-by-step reasoning (gemini-3.1-pro-preview).",
                icon: Brain
              },
              {
                id: "fast_organizer",
                name: "Fast Helper",
                desc: "Low-latency concise answers and quick organization (gemini-3.1-flash-lite).",
                icon: Zap
              }
            ].map(r => {
              const RoleIcon = r.icon;
              const isSelected = currentRole === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => {
                    setCurrentRole(r.id as any);
                    if (r.id === "deep_thinker") setSelectedModel("gemini-3.1-pro-preview");
                    if (r.id === "fast_organizer") setSelectedModel("gemini-3.1-flash-lite");
                  }}
                  className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-violet-950/60 border-violet-400 text-white shadow-md"
                      : "bg-white/5 border-white/5 text-white/60 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-black text-[11px]">
                    <RoleIcon className="w-3.5 h-3.5 text-violet-400" />
                    <span>{r.name}</span>
                  </div>
                  <p className="text-[10px] opacity-70 mt-1 leading-snug">{r.desc}</p>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-white/50 uppercase tracking-wider mb-1">
              Custom Instructions (Optional):
            </label>
            <input
              type="text"
              value={customRoleInstruction}
              onChange={(e) => setCustomRoleInstruction(e.target.value)}
              placeholder="e.g. Keep responses short with clear bullet points..."
              className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
            />
          </div>
        </div>
      )}

      {/* Main Messages Scrollable Thread */}
      <div className="flex-1 overflow-y-auto space-y-4 py-3 pr-2 scrollbar-thin scrollbar-thumb-white/10">
        {messages.map((msg) => {
          const isUser = msg.sender === "user";
          const { cleanText, actions } = !isUser ? extractFlowActions(msg.text) : { cleanText: msg.text, actions: [] };

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 sm:gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
            >
              {/* Avatar Icon */}
              <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                isUser 
                  ? "bg-zinc-800 border-zinc-700 text-white" 
                  : "bg-gradient-to-tr from-violet-900/60 to-indigo-900/60 border-violet-500/30 text-violet-300 shadow-md"
              }`}>
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4 text-violet-300" />}
              </div>

              {/* Message Bubble Container */}
              <div className={`max-w-[88%] sm:max-w-[82%] space-y-2`}>
                <div className={`p-3.5 sm:p-4 rounded-2xl text-xs ${
                  isUser
                    ? "bg-violet-600 text-white rounded-tr-none shadow-md font-sans"
                    : "bg-zinc-900/90 border border-white/10 text-white/90 rounded-tl-none shadow-lg backdrop-blur-sm"
                }`}>
                  
                  {/* Assistant Message Header Tag (Model + Timestamp) */}
                  {!isUser && (
                    <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-2.5 text-[9px] text-white/40">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-violet-400">{msg.model || selectedModel}</span>
                        <span>•</span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <button
                        onClick={() => handleCopyText(msg.id, msg.text)}
                        className="hover:text-white cursor-pointer transition-colors flex items-center gap-1"
                        title="Copy message"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Render Message Body */}
                  {isUser ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                  ) : (
                    renderFormattedMarkdown(cleanText)
                  )}

                  {/* Interactive Action Proposal Cards (Human-in-the-Loop Safety) */}
                  {!isUser && actions.length > 0 && (
                    <div className="mt-3.5 pt-3 border-t border-white/10 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-400">
                        <Zap className="w-3.5 h-3.5" />
                        <span>Actionable Task Proposal (Confirmation Required):</span>
                      </div>

                      {actions.map((act, aIdx) => {
                        const actionKey = `${msg.id}-action-${aIdx}`;
                        const isConfirmed = appliedActions[actionKey];

                        return (
                          <div
                            key={aIdx}
                            className={`p-3 rounded-xl border transition-all ${
                              isConfirmed
                                ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
                                : "bg-black/40 border-amber-500/30 hover:border-amber-500/50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-violet-500/20 text-violet-300">
                                    {act.action}
                                  </span>
                                  <h5 className="font-bold text-white text-xs">{act.title}</h5>
                                </div>
                                {act.details && (
                                  <p className="text-[11px] text-white/70">{act.details}</p>
                                )}
                                
                                {/* Specific Action Parameters Details */}
                                <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] text-white/50">
                                  {typeof act.data?.dayIndex === "number" && (
                                    <span className="flex items-center gap-1">
                                      <Calendar className="w-3 h-3 text-sky-400" />
                                      {dayNames[act.data.dayIndex] || "Day"}
                                    </span>
                                  )}
                                  {typeof act.data?.hour === "number" && (
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-3 h-3 text-amber-400" />
                                      {act.data.hour}:00
                                    </span>
                                  )}
                                  {act.data?.dueDate && (
                                    <span>Due: <strong className="text-white/80">{act.data.dueDate}</strong></span>
                                  )}
                                  {act.data?.category && (
                                    <span className="px-1.5 py-0.2 rounded bg-white/10 text-white/80">{act.data.category}</span>
                                  )}
                                </div>
                              </div>

                              {/* Confirmation Button */}
                              <div>
                                {isConfirmed ? (
                                  <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-400 py-1.5 px-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Applied</span>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => handleConfirmAction(msg.id, actionKey, act)}
                                    className="py-1.5 px-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider rounded-lg transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-1 shrink-0"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Confirm & Apply</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Search Grounding Sources Cards */}
                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3.5 pt-2.5 border-t border-white/10 space-y-2">
                      <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider text-sky-400">
                        <Search className="w-3 h-3" />
                        <span>Google Search Grounding Sources:</span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src, sIdx) => (
                          <a
                            key={sIdx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-950/40 hover:bg-sky-900/50 text-[10px] font-medium text-sky-200 border border-sky-500/30 transition-all hover:border-sky-400"
                            title={src.title}
                          >
                            <Globe className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                            <span className="truncate max-w-[160px] sm:max-w-[220px]">{src.title}</span>
                            <ExternalLink className="w-2.5 h-2.5 text-sky-400/60 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              </div>
            </div>
          );
        })}

        {/* Loading Indicator */}
        {isLoading && (
          <div className="flex items-start gap-2.5 animate-fade-in">
            <div className="w-8 h-8 rounded-xl bg-violet-900/60 border border-violet-500/30 flex items-center justify-center text-violet-300">
              <Bot className="w-4 h-4 animate-pulse" />
            </div>
            <div className="bg-zinc-900 border border-white/10 p-3.5 rounded-2xl rounded-tl-none flex items-center gap-3">
              <div className="flex space-x-1">
                <div className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "0ms" }}></div>
                <div className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "150ms" }}></div>
                <div className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: "300ms" }}></div>
              </div>
              <span className="text-xs text-white/60">
                {retryStatus
                  ? retryStatus
                  : enableSearch
                  ? "Flow Agent executing Google Search Grounding & analyzing intent..."
                  : `Flow Agent reasoning via ${selectedModel}...`}
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Inline Quota Limit Banner (Free tier reached 5/5 today) */}
      {(isQuotaExhausted || limitReachedError) && !isPro && (
        <div
          id="flow-agent-quota-banner"
          className="my-2 p-3.5 rounded-2xl bg-gradient-to-r from-violet-950/70 via-zinc-900 to-amber-950/40 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 animate-fade-in"
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-xs font-black text-white">
                Daily free AI limit reached (0/{FREE_DAILY_AI_LIMIT} remaining today)
              </p>
              <p className="text-[11px] text-white/65">
                {limitReachedError || "Upgrade to Flow Plus for unlimited daily Flow Agent prompts."}
              </p>
            </div>
          </div>

          {onOpenUpgrade && (
            <button
              id="flow-agent-upgrade-btn"
              type="button"
              onClick={onOpenUpgrade}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg transition-all cursor-pointer shrink-0"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade to Flow Plus</span>
            </button>
          )}
        </div>
      )}

      {/* Suggested Quick Prompts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 pt-2 border-t border-white/5 shrink-0">
        {[
          "Help me plan my week",
          "Brainstorm ideas for a new project",
          "Explain a tricky topic simply",
          "Draft a quick email or note"
        ].map((suggest, i) => (
          <button
            key={i}
            onClick={() => handleSendMessage(suggest)}
            disabled={isLoading || isQuotaExhausted}
            className="text-[10px] text-white/50 hover:text-white bg-white/5 hover:bg-white/10 p-1.5 rounded-lg text-left truncate transition-all cursor-pointer border border-transparent hover:border-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
            title={suggest}
          >
            &ldquo;{suggest}&rdquo;
          </button>
        ))}
      </div>

      {/* Input Form Box */}
      <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }} className="flex gap-2 pt-2 shrink-0">
        <div className="relative flex-1">
          <input
            id="flow-chat-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isQuotaExhausted
                ? "Daily free limit reached — upgrade to Flow Plus to keep chatting"
                : enableSearch
                ? "Ask anything with live Google Search Grounding (gemini-3.5-flash)..."
                : `Ask Flow Agent anything (using ${selectedModel})...`
            }
            disabled={isLoading || isQuotaExhausted}
            className="bg-zinc-900 border border-white/10 hover:border-white/20 focus:border-violet-500 rounded-xl pl-4 pr-10 py-3 text-xs text-white outline-none w-full transition-all placeholder:text-white/35 disabled:opacity-50"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            {enableSearch ? (
              <Globe className="w-4 h-4 text-sky-400 animate-pulse" />
            ) : (
              <Sparkles className="w-4 h-4 text-violet-400" />
            )}
          </div>
        </div>

        <button
          id="flow-chat-submit-btn"
          type="submit"
          disabled={isLoading || !input.trim() || isQuotaExhausted}
          className="bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white px-5 rounded-xl flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 font-black text-xs uppercase tracking-wider gap-1.5 shadow-md shadow-violet-600/20 active:scale-95 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>

    </div>
  );
}
