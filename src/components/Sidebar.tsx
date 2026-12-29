import { 
  Sparkles, 
  Clock, 
  CheckSquare, 
  Layers, 
  Calendar, 
  TrendingUp, 
  Smartphone, 
  User, 
  LogOut,
  Atom,
  HelpCircle,
  Mail,
  Timer,
  Database,
  Lock,
  Crown
} from "lucide-react";
import { FlowAppData } from "../types";
import AppLogo from "./AppLogo";

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  appData: FlowAppData;
  setAppData: (data: FlowAppData | ((prev: FlowAppData) => FlowAppData)) => void;
  syncEmail: string;
  userDisplayName?: string;
  userPhotoUrl?: string;
  onLogout: () => void;
  triggerAIPersonalise: (archetype?: string, customGoal?: string) => void;
  isSyncing: boolean;
  isPro: boolean;
  onOpenUpgrade: () => void;
}

export default function Sidebar({
  currentTab,
  setCurrentTab,
  appData,
  setAppData,
  syncEmail,
  userDisplayName,
  userPhotoUrl,
  onLogout,
  triggerAIPersonalise,
  isSyncing,
  isPro,
  onOpenUpgrade
}: SidebarProps) {

  const toggleXPremium = () => {
    if (!isPro) {
      onOpenUpgrade();
      return;
    }
    const nextPremium = !appData.isPremiumX;
    const targetArchetype = nextPremium ? "x_premium" : "standard";
    triggerAIPersonalise(targetArchetype, appData.activeGoalText);
  };

  const menuItems = [
    { id: "dashboard", label: "Main Workspace", icon: Layers, desc: "Flow focal overview", locked: false },
    { id: "ask_ai", label: "Flow AI Agent", icon: Sparkles, desc: isPro ? "Unlimited AI assistant" : "5 free prompts / day", locked: false },
    { id: "oats", label: "OATS (Web Items)", icon: Atom, desc: "Tracked from Gmail, Slack", locked: false },
    { id: "deadlines", label: "Deadline Center", icon: Clock, desc: "High intensity priorities", locked: false },
    { id: "todos", label: "To-Do Lists", icon: CheckSquare, desc: "Actionable item clusters", locked: false },
    { id: "scheduling", label: "Hourly Timeline", icon: Calendar, desc: "Drag-to-task planner", locked: false },
    { id: "events", label: "5-Month Events", icon: Sparkles, desc: "AI-evaluated prospects", locked: false },
    { id: "focus", label: "Focus Space", icon: Timer, desc: "Pomodoro & ambient sound", locked: false },
    { id: "database", label: "Cloud Database", icon: Database, desc: isPro ? "Records & JSON export" : "Flow Plus database vault", locked: !isPro },
    { id: "exporthub", label: "Local ZIP & Gmail", icon: Mail, desc: "Download full app project", locked: false },
  ];

  // Visual Theme configuration based on style preset
  const getSidebarStyle = () => {
    switch (appData.personalization.themeStyle) {
      case "organic-mint":
        return {
          bg: "bg-radial from-slate-55 to-emerald-50 text-slate-800 border-r border-emerald-100",
          itemActive: "bg-emerald-100 text-emerald-800 font-semibold",
          itemHover: "hover:bg-emerald-50 text-slate-600",
          accentText: "text-emerald-700",
          cardBg: "bg-white border border-emerald-100 shadow-sm"
        };
      case "tech-mono":
        return {
          bg: "bg-slate-950 text-slate-200 border-r border-neutral-800 font-mono",
          itemActive: "bg-neutral-800 text-cyan-400 font-bold border-l-2 border-cyan-400",
          itemHover: "hover:bg-neutral-900 text-neutral-400",
          accentText: "text-cyan-400",
          cardBg: "bg-neutral-905 border border-neutral-800"
        };
      case "luxury-slate":
        return {
          bg: "bg-neutral-900 text-neutral-100 border-r border-amber-900/30",
          itemActive: "bg-gradient-to-r from-amber-950 to-neutral-800 text-amber-300 font-semibold border-l-2 border-amber-500",
          itemHover: "hover:bg-neutral-800 text-neutral-400",
          accentText: "text-amber-400",
          cardBg: "bg-neutral-950 border border-amber-900/40 shadow-xl"
        };
      case "fluid-cosmic":
      default:
        return {
          bg: "bg-zinc-900 text-zinc-100 border-r border-zinc-800",
          itemActive: "bg-violet-950 text-violet-300 font-semibold border-l-2 border-violet-500",
          itemHover: "hover:bg-zinc-800 text-zinc-400",
          accentText: "text-violet-400",
          cardBg: "bg-zinc-950 border border-zinc-800"
        };
    }
  };

  const style = getSidebarStyle();

  return (
    <aside id="flow-app-sidebar" className={`hidden md:flex w-72 lg:w-80 flex-col h-screen overflow-hidden shrink-0 ${style.bg} transition-all duration-300`}>
      {/* Brand & Emblem Logo */}
      <div className="p-6 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AppLogo size="sm" showText={false} />
          <div>
            <h1 className="font-sans font-black text-lg tracking-tight flex items-center gap-1.5 leading-none uppercase text-white">
              Flow 
              <span className="text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/15">V2</span>
            </h1>
            <p className="text-[10px] font-medium opacity-60">Personal Life Manager</p>
          </div>
        </div>

        {/* Sync Indicator */}
        <div className="flex items-center gap-1">
          <span className={`w-2 h-2 rounded-full ${isSyncing ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`}></span>
          <span className="text-[9px] font-semibold opacity-55 uppercase tracking-wider">{isSyncing ? 'Syncing' : 'Live'}</span>
        </div>
      </div>

      {/* Authenticated Google Account Sync */}
      <div className="p-4 border-b border-white/5">
        <span className="block text-[10px] uppercase tracking-wider font-semibold opacity-60 mb-2">
          Google Cloud Sync
        </span>
        <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-xl px-2.5 py-2">
          {userPhotoUrl ? (
            <img
              src={userPhotoUrl}
              alt={userDisplayName || "Google user"}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover shrink-0 border border-white/15"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-violet-500/20 border border-violet-500/30 flex items-center justify-center shrink-0">
              <User className="w-3.5 h-3.5 text-violet-300" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate leading-tight">
              {userDisplayName || syncEmail.split("@")[0] || "Signed In"}
            </p>
            <p className="text-[10px] opacity-60 truncate leading-tight">{syncEmail}</p>
          </div>
        </div>
        <p className="text-[9px] opacity-40 mt-1.5 leading-normal">
          Signed in with Google. Tasks, settings &amp; AI chat sync automatically across devices.
        </p>

        {/* Flow+ Plan Status & Upgrade CTA */}
        <div className="mt-2.5 pt-2.5 border-t border-white/5 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
              isPro
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-white/5 text-white/60 border-white/10"
            }`}
          >
            {isPro ? <Crown className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5 text-amber-400" />}
            <span>{isPro ? "Flow Plus" : "Free Plan"}</span>
          </span>

          {!isPro && (
            <button
              id="sidebar-upgrade-flow-plus-btn"
              type="button"
              onClick={onOpenUpgrade}
              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer shrink-0"
            >
              Upgrade
            </button>
          )}
        </div>
      </div>

      {/* Menu Options - Structured exactly as sketch plan! */}
      <div className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
        <span className="block text-[10px] font-bold uppercase tracking-widest opacity-40 px-3 pb-2">Core Columns</span>
        
        {menuItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              id={`sidebar-tab-${item.id}`}
              onClick={() => setCurrentTab(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left transition-all text-xs cursor-pointer ${
                isActive ? style.itemActive : style.itemHover
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <IconComponent className="w-4 h-4 opacity-80 shrink-0" />
                <div className="leading-tight min-w-0">
                  <p className="font-semibold truncate">{item.label}</p>
                  <p className="text-[10px] opacity-60 font-medium truncate">{item.desc}</p>
                </div>
              </div>
              {item.locked && (
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Flow+ locked" />
              )}
            </button>
          );
        })}
      </div>

      {/* Archetype Quick Switcher to let user see fluid adaptability */}
      <div className="p-3 bg-white/5 m-3 rounded-xl border border-white/5">
        <span className="block text-[9px] font-bold uppercase tracking-widest opacity-50 mb-1.5">AI Adaptive Archetype</span>
        <div className="grid grid-cols-4 gap-1">
          {(["standard", "eco", "tech", "x_premium"] as const).map((arch) => {
            const isLockedLayout = arch === "x_premium" && !isPro;
            return (
              <button
                key={arch}
                id={`archetype-switch-${arch}`}
                onClick={() => {
                  if (isLockedLayout) {
                    onOpenUpgrade();
                    return;
                  }
                  triggerAIPersonalise(arch, appData.activeGoalText);
                }}
                className={`text-[9px] capitalize py-1.5 rounded-lg font-bold border transition-all cursor-pointer flex items-center justify-center gap-0.5 ${
                  appData.personalization.archetype === arch
                    ? "bg-white/10 border-white/20 text-white font-black"
                    : "bg-transparent border-transparent text-neutral-400 hover:text-white"
                }`}
                title={isLockedLayout ? "Requires Flow Plus" : `Switch to ${arch} layout`}
              >
                {isLockedLayout && <Lock className="w-2.5 h-2.5 text-amber-400" />}
                <span>{arch === "x_premium" ? "X" : arch}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Promotional Flow Plus widget */}
      <div className="p-4 border-t border-white/5">
        <div className={`p-4 rounded-xl ${style.cardBg} relative overflow-hidden transition-all duration-300`}>
          {/* Circular abstract art background inside trial box */}
          <div className="absolute right-[-15px] bottom-[-15px] w-20 h-20 rounded-full bg-gradient-to-tr from-violet-600/20 to-amber-500/20 blur-sm pointer-events-none"></div>

          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 rounded text-[8px] font-black tracking-widest uppercase bg-gradient-to-r from-amber-400 to-amber-600 text-black shadow-sm flex items-center gap-1">
                {isPro ? <Crown className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                {isPro ? "Flow Plus Active" : "Flow Plus"}
              </span>
            </div>
            <h4 className="font-bold text-xs tracking-tight">
              {isPro ? "Premium X Layouts" : "Upgrade to Flow Plus"}
            </h4>
            <p className="text-[10px] opacity-80 mt-1 mb-3.5 leading-snug">
              Unlock unlimited AI, premium layouts, and advanced analytics across your workspace.
            </p>
            <button
              id="try-x-button"
              onClick={toggleXPremium}
              className={`w-full py-1.5 px-3 rounded-lg text-[11px] font-black tracking-wide uppercase transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer ${
                isPro && appData.isPremiumX
                  ? "bg-slate-700 hover:bg-slate-600 text-white"
                  : "bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-900 font-bold"
              }`}
            >
              {isPro ? <Sparkles className="w-3.5 h-3.5" /> : <Crown className="w-3.5 h-3.5" />}
              {isPro
                ? appData.isPremiumX
                  ? "Deactivate X Layout"
                  : "Activate X Layout"
                : "Subscribe to Flow Plus"}
            </button>
          </div>
        </div>
        
        {/* Footnote matching sketch design style */}
        <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-white/5">
          <div className="text-center text-[9px] opacity-40 flex items-center justify-center gap-1.5 truncate">
            <User className="w-3.5 h-3.5 text-violet-400 shrink-0" />
            <span className="font-bold text-white truncate">{syncEmail}</span>
          </div>
          <button
            id="sidebar-logout-btn"
            onClick={onLogout}
            className="w-full py-2 bg-red-950/20 hover:bg-red-950/50 text-red-400 border border-red-500/15 rounded-xl text-[10px] uppercase tracking-widest font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
