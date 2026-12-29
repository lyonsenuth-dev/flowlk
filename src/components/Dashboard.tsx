import React, { useState } from "react";
import { 
  Atom, 
  Clock, 
  CheckSquare, 
  CalendarDays, 
  Plus, 
  Trash2, 
  TrendingUp, 
  Plane, 
  AlertCircle,
  HelpCircle,
  Award,
  Sparkles,
  Zap,
  Leaf,
  Inbox,
  ArrowRight,
  CheckCircle,
  Database,
  Lock,
  Crown
} from "lucide-react";
import { FlowAppData, OatsItem, DeadlineTask, ToDoTask, FREE_DAILY_AI_LIMIT } from "../types";
import ProductivityTrendsWidget from "./ProductivityTrendsWidget";
import { buildTodayCompletionSnapshot } from "../utils/taskCompletionAnalytics";

interface DashboardProps {
  appData: FlowAppData;
  setAppData: (data: FlowAppData | ((prev: FlowAppData) => FlowAppData)) => void;
  saveDataToServer: (current: FlowAppData) => void;
  setCurrentTab: (tab: string) => void;
  isPro?: boolean;
  dailyAiUsage?: number;
  onOpenUpgrade?: () => void;
}

export default function Dashboard({
  appData,
  setAppData,
  saveDataToServer,
  setCurrentTab,
  isPro = false,
  dailyAiUsage = 0,
  onOpenUpgrade
}: DashboardProps) {
  
  // Local states for instant creation
  const [todoInput, setTodoInput] = useState("");
  const [todoCategory, setTodoCategory] = useState("Work");

  const [deadlineInput, setDeadlineInput] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineIntensity, setDeadlineIntensity] = useState<'high' | 'medium' | 'low'>("medium");

  const [oatsInput, setOatsInput] = useState("");
  const [oatsSource, setOatsSource] = useState("Gmail");

  // Central Workspace Inbox Router States
  const [inboxText, setInboxText] = useState("");
  const [routeTarget, setRouteTarget] = useState<"deadline" | "oats" | "backlog" | "todo" | "goal">("deadline");
  const [inboxDate, setInboxDate] = useState("");
  const [inboxIntensity, setInboxIntensity] = useState<'high' | 'medium' | 'low'>("medium");
  const [inboxSource, setInboxSource] = useState("Gmail");
  const [inboxCategory, setInboxCategory] = useState("Work");
  const [inboxPriority, setInboxPriority] = useState<'high' | 'medium' | 'low'>("medium");
  const [inboxFeedback, setInboxFeedback] = useState<string | null>(null);

  // Dynamic live target goal states
  const [localGoalText, setLocalGoalText] = useState(appData.activeGoalText || "");

  const withUpdatedCompletionHistory = (
    deadlines: DeadlineTask[],
    todos: ToDoTask[],
    base: FlowAppData
  ): FlowAppData => {
    const { dateKey, entry } = buildTodayCompletionSnapshot(deadlines, todos);
    return {
      ...base,
      deadlineTasks: deadlines,
      toDoTasks: todos,
      completionHistory: {
        ...(base.completionHistory || {}),
        [dateKey]: entry,
      },
    };
  };

  // TO-DO Actions
  const handleToggleTodo = (id: string) => {
    const nowIso = new Date().toISOString();
    const nextTodos = appData.toDoTasks.map((t) =>
      t.id === id
        ? {
            ...t,
            completed: !t.completed,
            completedAt: !t.completed ? nowIso : undefined,
          }
        : t
    );
    const nextState = withUpdatedCompletionHistory(appData.deadlineTasks, nextTodos, appData);
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!todoInput.trim()) return;

    const newTask: ToDoTask = {
      id: "t-" + Date.now(),
      title: todoInput.trim(),
      category: todoCategory,
      completed: false,
      createdAt: new Date().toISOString(),
    };

    const nextTodos = [...appData.toDoTasks, newTask];
    const nextState = withUpdatedCompletionHistory(appData.deadlineTasks, nextTodos, appData);
    
    setAppData(nextState);
    saveDataToServer(nextState);
    setTodoInput("");
  };

  const handleDeleteTodo = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextTodos = appData.toDoTasks.filter(t => t.id !== id);
    const nextState = withUpdatedCompletionHistory(appData.deadlineTasks, nextTodos, appData);
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  // DEADLINE Actions
  const handleToggleDeadline = (id: string) => {
    const nowIso = new Date().toISOString();
    const nextDeadlines = appData.deadlineTasks.map((d) =>
      d.id === id
        ? {
            ...d,
            completed: !d.completed,
            completedAt: !d.completed ? nowIso : undefined,
          }
        : d
    );
    const nextState = withUpdatedCompletionHistory(nextDeadlines, appData.toDoTasks, appData);
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  const handleAddDeadline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deadlineInput.trim() || !deadlineDate.trim()) return;

    const newTask: DeadlineTask = {
      id: "d-" + Date.now(),
      title: deadlineInput.trim(),
      dueDate: deadlineDate.trim(),
      intensity: deadlineIntensity,
      completed: false,
      createdAt: new Date().toISOString(),
    };

    const nextDeadlines = [...appData.deadlineTasks, newTask];
    const nextState = withUpdatedCompletionHistory(nextDeadlines, appData.toDoTasks, appData);

    setAppData(nextState);
    saveDataToServer(nextState);
    setDeadlineInput("");
    setDeadlineDate("");
  };

  const handleDeleteDeadline = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextDeadlines = appData.deadlineTasks.filter(d => d.id !== id);
    const nextState = withUpdatedCompletionHistory(nextDeadlines, appData.toDoTasks, appData);
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  // OATS ACTIONS
  const handleAddOats = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oatsInput.trim()) return;

    const newItem: OatsItem = {
      id: "o-" + Date.now(),
      sourceApp: oatsSource,
      title: oatsInput.trim(),
      importance: "medium"
    };

    const nextState = {
      ...appData,
      oatsItems: [...appData.oatsItems, newItem]
    };

    setAppData(nextState);
    saveDataToServer(nextState);
    setOatsInput("");
  };

  const handleDeleteOats = (id: string) => {
    const nextState = {
      ...appData,
      oatsItems: appData.oatsItems.filter(o => o.id !== id)
    };
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  // Synchronise database loaded Active Goal to local input state
  React.useEffect(() => {
    if (appData.activeGoalText) {
      setLocalGoalText(appData.activeGoalText);
    }
  }, [appData.activeGoalText]);

  const handleUpdateDirectGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const nextVal = localGoalText.trim() || "";
    const nextState = {
      ...appData,
      activeGoalText: nextVal
    };
    setAppData(nextState);
    saveDataToServer(nextState);
    setInboxFeedback("Decentralized workspace goal successfully cached and saved!");
    setTimeout(() => setInboxFeedback(null), 4000);
  };

  // Central Inbox Processing & Routing
  const handleInboxRoute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inboxText.trim()) return;

    let updatedAppData = { ...appData };
    const cleanText = inboxText.trim();
    const nowId = "route-" + Date.now();

    const nowIso = new Date().toISOString();
    if (routeTarget === "deadline") {
      const newD: DeadlineTask = {
        id: nowId,
        title: cleanText,
        dueDate: inboxDate.trim() || "Soon",
        intensity: inboxIntensity,
        completed: false,
        createdAt: nowIso,
      };
      updatedAppData = withUpdatedCompletionHistory(
        [...appData.deadlineTasks, newD],
        appData.toDoTasks,
        updatedAppData
      );
      setInboxFeedback(`Workspace Inbox Dispatched: "${cleanText}" successfully sent to Target: Deadline Center!`);
    } else if (routeTarget === "oats") {
      const newO: OatsItem = {
        id: nowId,
        sourceApp: inboxSource,
        title: cleanText,
        importance: "medium"
      };
      updatedAppData.oatsItems = [...appData.oatsItems, newO];
      setInboxFeedback(`Workspace Inbox Dispatched: "${cleanText}" successfully routed to Target: OATS (Platform: ${inboxSource})!`);
    } else if (routeTarget === "backlog") {
      const newB = {
        id: nowId,
        title: cleanText,
        priority: inboxPriority
      };
      updatedAppData.backlogTasks = [...appData.backlogTasks, newB];
      setInboxFeedback(`Workspace Inbox Dispatched: "${cleanText}" sent to Scheduling Backlog. Open Scheduling Grid to drag & drop it onto the calendar slot!`);
    } else if (routeTarget === "todo") {
      const newT: ToDoTask = {
        id: nowId,
        title: cleanText,
        category: inboxCategory,
        completed: false,
        createdAt: nowIso,
      };
      updatedAppData = withUpdatedCompletionHistory(
        appData.deadlineTasks,
        [...appData.toDoTasks, newT],
        updatedAppData
      );
      setInboxFeedback(`Workspace Inbox Dispatched: "${cleanText}" successfully routed to Target: Actions Matrix!`);
    } else if (routeTarget === "goal") {
      updatedAppData.activeGoalText = cleanText;
      setLocalGoalText(cleanText);
      setInboxFeedback(`Workspace Inbox Dispatched: Direct priority goal updated to "${cleanText}"!`);
    }

    setAppData(updatedAppData);
    saveDataToServer(updatedAppData);
    setInboxText("");
    
    setTimeout(() => {
      setInboxFeedback(null);
    }, 6000);
  };

  // Batch lock-in CTA matching "Let's Lock in, [user]" trigger on sketch page 3!
  const lockInAllHighDeadlines = () => {
    const nowIso = new Date().toISOString();
    const nextDeadlines = appData.deadlineTasks.map((d) =>
      d.intensity === "high"
        ? { ...d, completed: true, completedAt: d.completedAt || nowIso }
        : d
    );
    const nextState = withUpdatedCompletionHistory(nextDeadlines, appData.toDoTasks, appData);
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  const focusWorkspaceInbox = () => {
    const inputEl = document.getElementById("central-inbox-text") as HTMLInputElement | null;
    if (inputEl) {
      inputEl.scrollIntoView({ behavior: "smooth", block: "center" });
      inputEl.focus();
    }
  };

  // Generate sorting intensity weights: High first, then Medium, then Low
  const sortedDeadlines = [...appData.deadlineTasks].sort((a, b) => {
    const weights = { high: 3, medium: 2, low: 1 };
    return weights[b.intensity] - weights[a.intensity];
  });

  return (
    <div id="dashboard-focal" className="space-y-4 sm:space-y-8 animate-fade-in">
      
      {/* Dynamic Smart AI Highlight Message (Personalization indicator) */}
      <div id="ai-insight-box" className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border bg-gradient-to-r from-zinc-950/80 via-zinc-950/55 to-zinc-900 border-violet-500/10 shadow-lg relative overflow-hidden flex items-start gap-3 sm:gap-4">
        {/* Ambient indicator lights */}
        <div className="absolute top-2 right-2 flex items-center gap-1 bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold text-violet-400">
          <Sparkles className="w-2.5 h-2.5 text-violet-400 animate-spin-slow" />
          <span>Active Flow AI Insights</span>
        </div>

        {/* Small avatar or symbol representing lead intelligence */}
        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-violet-600/10 border border-violet-500/30 flex items-center justify-center shrink-0 mt-1">
          <Award className="w-4 h-4 sm:w-5 sm:h-5 text-violet-400" />
        </div>
        
        <div>
          <h4 className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-white/50">Dynamic Adaptation Core</h4>
          <p className="text-[11px] sm:text-xs font-semibold text-white/85 mt-1 leading-normal max-w-4xl pr-8">
            {appData.personalization.aiInsight}
          </p>
        </div>
      </div>

      {/* Bentogrid Control Area: Large Integrated Master Inbox Command Console */}
      <div className="bg-gradient-to-b from-zinc-900 via-zinc-950 to-zinc-900/95 p-4 sm:p-8 rounded-2xl sm:rounded-3xl border border-white/10 space-y-4 sm:space-y-6 shadow-2xl relative overflow-hidden">
        {/* Glow effect */}
        <div className="absolute top-0 right-1/4 w-80 h-32 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 w-64 h-64 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-white/5 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex items-center justify-center p-1.5 sm:p-2 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-400 shrink-0">
                <Inbox className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" />
              </span>
              <div>
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">Central Workspace Command & Inbox</h2>
                <p className="text-[10px] sm:text-[11px] text-white/50 leading-tight">Your direct gateway to dispatch entries into Deadlines, OATS tracking, Active Goals, and Action Lists instantly.</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-black/40 p-1 border border-white/5 rounded-xl text-[8px] sm:text-[10px] font-bold text-white/40 self-start md:self-auto shrink-0">
            <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded bg-white/5 text-white">V2 Autonomous Router</span>
          </div>
        </div>

        {/* Big high-contrast input area */}
        <form onSubmit={handleInboxRoute} className="space-y-4 sm:space-y-6">
          <div className="space-y-1.5 sm:space-y-2">
            <label htmlFor="central-inbox-text" className="text-[9px] sm:text-[10px] uppercase font-bold tracking-widest text-[#a78bfa] block">Workspace Dispatch Item Name / Title</label>
            <div className="relative group">
              <input
                id="central-inbox-text"
                type="text"
                value={inboxText}
                onChange={(e) => setInboxText(e.target.value)}
                placeholder="Type here to add any task, e.g. 'Complete physics exam prep'..."
                className="w-full bg-black/50 border border-white/10 hover:border-white/25 focus:border-violet-500/60 rounded-xl sm:rounded-2xl py-3 sm:py-4.5 px-4 sm:px-5 text-xs sm:text-sm text-white outline-none placeholder:text-white/25 transition-all shadow-inner leading-relaxed font-bold"
                required
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-mono text-white/20 select-none hidden md:block">
                Press Enter to Route
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <span className="text-[10px] uppercase font-bold tracking-widest text-white/50 block">Deploy Destination Box</span>
            
            {/* Quick target switches styled like beautiful premium segmented tab selectors */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
              {[
                { value: "deadline", label: "📅 Deadline Center", desc: "For urgent submissions" },
                { value: "oats", label: "📬 OATS (External)", desc: "Synced platforms / items" },
                { value: "todo", label: "✓ To-Do Lists Matrix", desc: "Standard project lists" },
                { value: "backlog", label: "⏱ Scheduling Backlog", desc: "For Hourly grid planner" },
                { value: "goal", label: "🎯 Core Workspace Goal", desc: "Active focus benchmark" }
              ].map((tgt) => {
                const isSelected = routeTarget === tgt.value;
                return (
                  <button
                    key={tgt.value}
                    id={`route-selector-${tgt.value}`}
                    type="button"
                    onClick={() => {
                      setRouteTarget(tgt.value as any);
                    }}
                    className={`py-3 px-4 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected 
                        ? "bg-violet-950/45 border-violet-500/50 shadow-[0_0_15px_rgba(139,92,246,0.15)] text-white" 
                        : "bg-black/20 border-white/5 hover:border-white/15 text-neutral-400 hover:text-white"
                    }`}
                  >
                    <p className="text-[11px] font-black tracking-wide leading-none">{tgt.label}</p>
                    <p className="text-[9px] opacity-55 mt-1 font-medium leading-tight">{tgt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conditional Input Parameters Block (collapses/expands based on selection) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-black/30 p-5 rounded-2xl border border-white/5 transition-all duration-300">
            {routeTarget === "deadline" && (
              <>
                <div className="space-y-2 col-span-2">
                  <label htmlFor="inbox-deadline-date" className="text-[10px] uppercase tracking-wider font-extrabold text-white/40 block">Due Date Details</label>
                  <input
                    id="inbox-deadline-date"
                    type="text"
                    value={inboxDate}
                    onChange={(e) => setInboxDate(e.target.value)}
                    placeholder="e.g. 25th Apr, Tonight 8 PM, or Tomorrow Noon"
                    className="w-full bg-zinc-900 border border-white/10 focus:border-violet-500/50 rounded-xl py-2.5 px-3.5 text-xs text-white outline-none font-bold"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="inbox-deadline-intensity" className="text-[10px] uppercase tracking-wider font-extrabold text-white/40 block">Task Intensity Weight</label>
                  <select
                    id="inbox-deadline-intensity"
                    value={inboxIntensity}
                    onChange={(e) => setInboxIntensity(e.target.value as any)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl py-2.5 px-3.5 text-xs text-white outline-none font-bold cursor-pointer"
                  >
                    <option value="high">🔥 High Intensity (Heavy load)</option>
                    <option value="medium">⚡ Medium Intensity (Standard task)</option>
                    <option value="low">🌱 Low Intensity (Quick focus)</option>
                  </select>
                </div>
              </>
            )}

            {routeTarget === "oats" && (
              <>
                <div className="space-y-2 col-span-2">
                  <label htmlFor="inbox-oats-source" className="text-[10px] uppercase tracking-wider font-extrabold text-white/40 block">Source Platform / External Application</label>
                  <select
                    id="inbox-oats-source"
                    value={inboxSource}
                    onChange={(e) => setInboxSource(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl py-2.5 px-3.5 text-xs text-white outline-none font-bold cursor-pointer"
                  >
                    <option value="Gmail">📬 Synced Gmail Inbox Message</option>
                    <option value="Slack">💬 Slack Team Channel Ping</option>
                    <option value="Github">💻 GitHub Code Pull Request</option>
                    <option value="Calendar">📅 Google Calendar Invitation</option>
                    <option value="Figma">🎨 Figma Creative Review Hub</option>
                  </select>
                </div>
                <div className="text-[11px] text-white/50 flex items-center justify-start p-2 gap-2 mt-4 md:mt-0 font-medium col-span-1">
                  <span>🔄 Synchronizes in your OATS external app list.</span>
                </div>
              </>
            )}

            {routeTarget === "backlog" && (
              <>
                <div className="space-y-2 col-span-2">
                  <label htmlFor="inbox-backlog-prio" className="text-[10px] uppercase tracking-wider font-extrabold text-white/40 block">Hourly Allocation Priority Weight</label>
                  <select
                    id="inbox-backlog-prio"
                    value={inboxPriority}
                    onChange={(e) => setInboxPriority(e.target.value as any)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl py-2.5 px-3.5 text-xs text-white outline-none font-bold cursor-pointer"
                  >
                    <option value="high">🔴 High priority backlog</option>
                    <option value="medium">🟡 Medium priority backlog</option>
                    <option value="low">🟢 Low priority backlog</option>
                  </select>
                </div>
                <div className="text-[11px] text-violet-300 font-bold flex items-center justify-start p-2 gap-2 mt-4 md:mt-0 col-span-1 leading-normal">
                  <span>✨ Dispatches to the Hourly Plan Backlog where you can drag and drop it!</span>
                </div>
              </>
            )}

            {routeTarget === "todo" && (
              <>
                <div className="space-y-2 col-span-2">
                  <label htmlFor="inbox-todo-cat" className="text-[10px] uppercase tracking-wider font-extrabold text-white/40 block">Scope Category Group</label>
                  <select
                    id="inbox-todo-cat"
                    value={inboxCategory}
                    onChange={(e) => setInboxCategory(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl py-2.5 px-3.5 text-xs text-white outline-none font-bold cursor-pointer"
                  >
                    <option value="Work">💼 Work Project Agenda Items</option>
                    <option value="Personal">🏠 Personal & Family Action items</option>
                    <option value="Eco">🌱 Eco & Sustainability Milestones</option>
                  </select>
                </div>
                <div className="text-[11px] text-white/50 flex items-center justify-start p-2 gap-1.5 mt-4 md:mt-0 col-span-1">
                  <span>✓ Enters your checklists action matrix.</span>
                </div>
              </>
            )}

            {routeTarget === "goal" && (
              <div className="col-span-3 text-center text-xs text-[#a78bfa] font-bold py-2 leading-relaxed">
                🎯 Overwrites your central Workspace Core Goal. This shapes customized AI layouts, tagline metrics, and action list focus weights immediately!
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-1.5 text-[10px] text-white/40 select-none">
              <span>🎯 Real-Time Persistent Sync Activated</span>
            </div>
            <button
              id="dispatch-inbox-target-btn"
              type="submit"
              className="w-full sm:w-auto bg-white hover:bg-neutral-200 text-zinc-950 font-black text-xs uppercase tracking-widest px-8 py-3.5 rounded-xl transition-all shadow-xl active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Dispatch Dynamic Route</span>
              <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-1 text-zinc-950" />
            </button>
          </div>
        </form>
      </div>

      {/* Action feedback banner if active */}
      {inboxFeedback && (
        <div id="inbox-feedback-alert" className="p-3.5 bg-gradient-to-r from-emerald-950 to-zinc-900 text-emerald-400 border border-emerald-500/20 rounded-xl text-xs flex items-center gap-2.5 animate-fade-in font-medium">
          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{inboxFeedback}</span>
        </div>
      )}

      {/* 7-Day Task Completion Trends Widget (Recharts) */}
      <ProductivityTrendsWidget
        appData={appData}
        onFocusInbox={focusWorkspaceInbox}
        isFlowPlus={isPro}
        onOpenUpgrade={onOpenUpgrade}
      />

      {/* Grid columns matching sketches precisely: OATS, Deadlines, To-Dos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Column 1: OATS Tracker (3 cols) */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-zinc-950/60 p-5 rounded-2xl border border-white/5 space-y-4">
            
            <div className="flex items-center justify-between">
              <h3 id="oats-list-header" className="font-bold text-xs uppercase tracking-widest text-violet-400 flex items-center gap-1.5 leading-none">
                <Atom className="w-4 h-4 text-violet-400 shrink-0" />
                OATS (External Items)
              </h3>
              <span className="text-[10px] opacity-40">Other Apps</span>
            </div>
            
            <p className="text-[11px] text-white/60 leading-normal">
              Items auto-tracked from your connected platforms. Custom goals refine these listings.
            </p>

            <div id="oats-items-list" className="space-y-2">
              {/* If Premium X is active, append realistic luxurious Web Tracked Items like Stock indexes / flight radars */}
              {appData.isPremiumX && (
                <>
                  <div className="bg-gradient-to-r from-amber-950/20 to-zinc-900/40 p-2.5 rounded-xl border border-amber-500/10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 bg-amber-500/10 rounded-lg text-amber-400">
                        <TrendingUp className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-white">Stock Markets Tracking</p>
                        <p className="text-[10px] text-zinc-400">NASDAQ-100 $NVDA Active Target</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                      $127.42 (+3.1%)
                    </span>
                  </div>

                  <div className="bg-gradient-to-r from-amber-950/20 to-zinc-900/40 p-2.5 rounded-xl border border-amber-500/10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 bg-amber-500/10 rounded-lg text-amber-400">
                        <Plane className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-white">Flight Radar Live</p>
                        <p className="text-[10px] text-zinc-400">AA-789 Airline Transit State</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
                      15m delayed
                    </span>
                  </div>
                </>
              )}

              {/* Eco special active widgets */}
              {appData.personalization.archetype === "eco" && (
                <div className="bg-gradient-to-r from-emerald-950/20 to-zinc-900/40 p-2.5 rounded-xl border border-emerald-500/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-400">
                      <Leaf className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">Carbon Footprint Saved</p>
                      <p className="text-[10px] text-zinc-400">Cloud host efficiency metrics</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                    +14.8 kg CO2
                  </span>
                </div>
              )}

              {/* Default List */}
              {appData.oatsItems.length === 0 ? (
                <div className="text-center py-6 opacity-35 text-[11px]">No tracked items. Use form above to add context.</div>
              ) : (
                appData.oatsItems.map((item) => (
                  <div key={item.id} className="bg-neutral-900/80 p-2.5 rounded-xl border border-white/5 hover:border-white/10 transition-all flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold uppercase tracking-widest bg-zinc-800 text-white px-1.5 py-0.5 rounded">
                        {item.sourceApp}
                      </span>
                      <p className="text-xs font-medium text-white/90 truncate max-w-[130px]">{item.title}</p>
                    </div>
                    
                    <button
                      id={`delete-oats-${item.id}`}
                      onClick={() => handleDeleteOats(item.id)}
                      className="text-white/20 hover:text-red-400 p-1 hover:bg-white/5 rounded transition-all"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>

          </div>
        </div>

        {/* Column 2: Deadline Center (4 cols) - Matches sketch exactly */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-zinc-950/60 p-5 rounded-2xl border border-white/5 space-y-4 flex flex-col h-full min-h-[480px]">
            
            <div className="flex items-center justify-between pb-1">
              <h3 id="deadlines-list-header" className="font-bold text-xs uppercase tracking-widest text-[#f87171] flex items-center gap-1.5 leading-none">
                <Clock className="w-4 h-4 text-red-400 shrink-0" />
                Deadline Center
              </h3>
              <span className="text-[10px] opacity-40">Urgent Agenda</span>
            </div>

            {/* List Ordered From High Intensity to Low Intensity, as requested! */}
            <div id="deadline-items-list" className="space-y-2.5 flex-1 overflow-y-auto pr-1">
              {sortedDeadlines.length === 0 ? (
                <div className="text-center py-10 opacity-35 text-[11px]">No deadlines active. Under control!</div>
              ) : (
                sortedDeadlines.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      item.completed 
                        ? "bg-emerald-950/20 border-emerald-500/20 opacity-70"
                        : item.intensity === "high"
                        ? "bg-red-950/20 border-red-500/20 hover:border-red-500/40"
                        : item.intensity === "medium"
                        ? "bg-amber-950/20 border-amber-500/20 hover:border-amber-500/40"
                        : "bg-slate-900/60 border-white/5 hover:border-white/15"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 max-w-[80%]">
                      <input
                        id={`complete-deadline-check-${item.id}`}
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => handleToggleDeadline(item.id)}
                        className="w-3.5 h-3.5 accent-violet-500 cursor-pointer"
                      />
                      <div className="truncate">
                        <p className={`text-xs font-bold leading-tight truncate ${item.completed ? 'line-through text-white/40' : 'text-white'}`}>
                          {item.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[9px] font-mono text-white/50">{item.dueDate}</span>
                          <span className={`text-[8px] font-black uppercase tracking-wider ${
                            item.intensity === "high" ? "text-red-400" : item.intensity === "medium" ? "text-amber-400" : "text-emerald-400"
                          }`}>
                            ({item.intensity})
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      id={`delete-deadline-${item.id}`}
                      onClick={(e) => handleDeleteDeadline(item.id, e)}
                      className="text-white/20 hover:text-red-400 p-1 hover:bg-white/5 rounded transition-all"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Let's Lock in, Lead Architect CTA (Bottom of center column on Page 3 sketch!) */}
            <div className="pt-3 border-t border-white/5">
              <button
                id="lock-in-cta-button"
                onClick={lockInAllHighDeadlines}
                className="w-full py-2 bg-gradient-to-r from-red-600 to-violet-600 hover:from-red-500 hover:to-violet-500 text-white font-heavy text-xs uppercase tracking-widest rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-4 h-4 text-yellow-300 animate-bounce" />
                Let's Lock in, Developer
              </button>
            </div>
          </div>
        </div>

        {/* Column 3: To-Do Lists (4 cols) - Matches sketch exactly */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-zinc-950/60 p-5 rounded-2xl border border-white/5 space-y-4 flex flex-col h-full min-h-[480px]">
            
            <div className="flex items-center justify-between pb-1">
              <h3 id="todo-list-header" className="font-bold text-xs uppercase tracking-widest text-[#34d399] flex items-center gap-1.5 leading-none">
                <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                To-Do Lists
              </h3>
              <span className="text-[10px] opacity-40">Actions Matrix</span>
            </div>

            {/* To-Do Items Grid lists */}
            <div id="todo-items-list" className="space-y-2 flex-1 overflow-y-auto pr-1">
              {appData.toDoTasks.length === 0 ? (
                <div className="text-center py-10 opacity-35 text-[11px]">No active to-dos. Relax!</div>
              ) : (
                appData.toDoTasks.map((item) => (
                  <div
                    key={item.id}
                    id={`todo-card-${item.id}`}
                    onClick={() => handleToggleTodo(item.id)}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      item.completed
                        ? "bg-white/[0.01] border-white/5 opacity-40 hover:opacity-60"
                        : "bg-neutral-900 border-white/5 hover:border-emerald-500/20"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 max-w-[85%]">
                      <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                        item.completed ? "bg-emerald-500/20 border-emerald-400" : "border-white/20"
                      }`}>
                        {item.completed && <Award className="w-2.5 h-2.5 text-emerald-400" />}
                      </div>
                      <div className="truncate">
                        <p className={`text-xs font-semibold leading-tight truncate ${item.completed ? 'line-through text-white/40' : 'text-white'}`}>
                          {item.title}
                        </p>
                        <span className="text-[8px] font-bold uppercase tracking-wider text-white/40 bg-white/5 px-1 rounded mt-0.5 inline-block">
                          {item.category}
                        </span>
                      </div>
                    </div>

                    <button
                      id={`delete-todo-${item.id}`}
                      onClick={(e) => handleDeleteTodo(item.id, e)}
                      className="text-white/20 hover:text-red-400 p-1 hover:bg-white/5 rounded transition-all"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* What's next helper segment with quick navigation to scheduling planner on bottom center Page 3! */}
            <div className="pt-3 border-t border-white/5 flex items-center justify-between">
              <span className="text-[10px] text-white/50 italic font-bold">Good job, What's next?</span>
              <button
                id="scheduler-goto-button"
                onClick={() => setCurrentTab("scheduling")}
                className="text-[10px] font-black uppercase text-emerald-400 hover:text-emerald-300 transition-all cursor-pointer flex items-center gap-1"
              >
                Plan In Timeline &rarr;
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* Flow+ Cloud Database & AI Limit Quick Strip */}
      <div className="bg-zinc-950/70 p-4 sm:p-5 rounded-2xl border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 relative ${
            isPro
              ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
              : "bg-violet-500/10 border-violet-500/25 text-violet-300"
          }`}>
            <Database className="w-4 h-4" />
            {!isPro && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-zinc-900 border border-amber-400/50 flex items-center justify-center">
                <Lock className="w-2.5 h-2.5 text-amber-300" />
              </span>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-white">
                Cloud Database Vault
              </h4>
              {isPro ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  <Crown className="w-2.5 h-2.5" /> Flow Plus Unlocked
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/25">
                  <Lock className="w-2.5 h-2.5" /> Flow Plus Only
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/55 mt-0.5">
              AI Agent Quota:{" "}
              {isPro ? (
                <strong className="text-emerald-300">Unlimited • Flow Plus Active</strong>
              ) : (
                <>
                  <strong className="text-violet-300">
                    {Math.max(0, FREE_DAILY_AI_LIMIT - dailyAiUsage)}/{FREE_DAILY_AI_LIMIT} AI today
                  </strong>{" "}
                  • Flow Plus unlocks unlimited AI, premium layouts, advanced analytics &amp; JSON Vault
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            id="dashboard-open-vault-btn"
            type="button"
            onClick={() => setCurrentTab("database")}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            {!isPro && <Lock className="w-3 h-3 text-amber-300" />}
            <span>{isPro ? "Open Database Vault" : "Open Vault"}</span>
          </button>

          {!isPro && onOpenUpgrade && (
            <button
              id="dashboard-upgrade-flow-plus-btn"
              type="button"
              onClick={onOpenUpgrade}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade to Flow Plus</span>
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
