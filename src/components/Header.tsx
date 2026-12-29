import React from "react";
import { 
  Sparkles, 
  Leaf, 
  Terminal, 
  Crown, 
  RefreshCw, 
  Info,
  CalendarDays
} from "lucide-react";
import { FlowAppData } from "../types";

interface HeaderProps {
  appData: FlowAppData;
  triggerAIPersonalise: (archetype?: string, customGoal?: string) => void;
  goalInput: string;
  setGoalInput: (val: string) => void;
  isPersonalizing: boolean;
  syncEmail?: string;
  onLogout?: () => void;
  isPro?: boolean;
  onOpenUpgrade?: () => void;
}

export default function Header({
  appData,
  triggerAIPersonalise,
  goalInput,
  setGoalInput,
  isPersonalizing,
  syncEmail,
  onLogout,
  isPro = false,
  onOpenUpgrade
}: HeaderProps) {
  
  const completedDeadlines = appData.deadlineTasks.filter(t => t.completed).length;
  const totalDeadlines = appData.deadlineTasks.length;

  const completedTodos = appData.toDoTasks.filter(t => t.completed).length;
  const totalTodos = appData.toDoTasks.length;

  const completionPercent = totalDeadlines + totalTodos > 0
    ? Math.round(((completedDeadlines + completedTodos) / (totalDeadlines + totalTodos)) * 100)
    : 0;

  // Render info badge based on active archetype
  const getArchetypeBadge = () => {
    switch (appData.personalization.archetype) {
      case "eco":
        return {
          label: "Eco Core",
          icon: Leaf,
          css: "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
          desc: "Green optimization metric: Active. Energy footprint reduced."
        };
      case "tech":
        return {
          label: "Tech Mono",
          icon: Terminal,
          css: "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20",
          desc: "Compiler telemetry active. Focus time: 3.4 hrs."
        };
      case "x_premium":
        return {
          label: "Premium X",
          icon: Crown,
          css: "bg-amber-500/10 text-amber-400 border border-amber-500/20",
          desc: "Luxury priority sync enabled. Web tracking widgets unlocked."
        };
      case "standard":
      default:
        return {
          label: "Standard Flow",
          icon: Sparkles,
          css: "bg-violet-500/10 text-violet-400 border border-violet-500/20",
          desc: "Daily balance mode. Work life sync standard."
        };
    }
  };

  const badge = getArchetypeBadge();
  const IconBadge = badge.icon;

  const todayStr = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  const handleSubmitPersonalization = (e: React.FormEvent) => {
    e.preventDefault();
    triggerAIPersonalise(appData.personalization.archetype, goalInput);
  };

  return (
    <header id="flow-app-header" className="relative p-3.5 sm:p-6 border-b border-white/5 bg-gradient-to-b from-white/[0.02] to-transparent flex flex-col md:flex-row md:items-center justify-between gap-4">
      
      {/* Intro Greetings & Customized Message */}
      <div className="flex-1 space-y-1 sm:space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider ${badge.css}`}>
              <IconBadge className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
              {badge.label}
            </span>
            {isPro && (
              <span className="flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <Crown className="w-3 h-3" />
                Flow Plus
              </span>
            )}
            <span className="text-[10px] sm:text-xs text-white/45 flex items-center gap-1">
              <CalendarDays className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
              {todayStr}
            </span>
          </div>

          <div className="flex items-center gap-1.5 md:hidden">
            {!isPro && onOpenUpgrade && (
              <button
                id="mobile-upgrade-flow-plus-btn"
                type="button"
                onClick={onOpenUpgrade}
                className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-violet-600 to-amber-500 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
              >
                Upgrade
              </button>
            )}
            {onLogout && (
              <button
                id="mobile-logout-btn"
                onClick={onLogout}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-red-950/40 border border-white/10 text-[10px] font-bold text-white/70 hover:text-red-300 transition-all cursor-pointer truncate max-w-[140px]"
                title={syncEmail ? `Signed in as ${syncEmail} — Tap to sign out` : "Sign Out"}
              >
                Sign Out
              </button>
            )}
          </div>
        </div>

        <h2 className="text-base sm:text-xl md:text-2xl font-black tracking-tight bg-gradient-to-r from-white via-white/90 to-white/75 text-transparent bg-clip-text leading-tight">
          {appData.personalization.welcomeMessage}
        </h2>
        
        {/* Dynamic quote or insight */}
        <p className="text-[10px] sm:text-xs text-white/50 italic max-w-2xl leading-relaxed">
          "{appData.personalization.personalizedQuote}"
        </p>
      </div>

      {/* The Classic Circular Emblem Engine + Quick Goals */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 shrink-0 mt-2 md:mt-0">
        
        {/* Curved Circular Emblem representation */}
        <div className="flex items-center gap-3 bg-white/[0.02] border border-white/5 p-2 rounded-xl sm:bg-transparent sm:border-0 sm:p-0">
          <div className="relative group cursor-pointer shrink-0" title={`${completionPercent}% Unified Goal Lock`}>
            
            {/* Pulsing ring outer */}
            <div 
              className="absolute -inset-1 sm:-inset-2 rounded-full opacity-35 blur-sm sm:blur-md animate-pulse transition-all duration-700"
              style={{
                background: `radial-gradient(circle, ${appData.personalization.primaryColor} 0%, transparent 80%)`
              }}
            ></div>
            
            {/* Animated decorative ring */}
            <div 
              className="absolute -inset-0.5 sm:-inset-1 rounded-full border border-dashed opacity-45 animate-spin-slow"
              style={{ borderColor: appData.personalization.primaryColor }}
            ></div>

            {/* Fluid organic circular core representational logo */}
            <div 
              className="relative w-10 h-10 sm:w-14 sm:w-16 sm:h-14 sm:h-16 rounded-full flex flex-col items-center justify-center text-center shadow-lg transition-transform duration-500 group-hover:scale-105"
              style={{ 
                background: `radial-gradient(circle, #18181b 30%, ${appData.personalization.primaryColor}33 100%)`,
                border: `1.5px solid ${appData.personalization.primaryColor}`
              }}
            >
              {/* SVG segment indicator of total locked tasks */}
              <svg className="absolute inset-0 w-full h-full -rotate-90">
                <circle
                  cx="50%"
                  cy="50%"
                  r="40%"
                  fill="transparent"
                  stroke={appData.personalization.primaryColor}
                  strokeWidth="2"
                  className="transition-all duration-1000 ease-out"
                  opacity="0.85"
                />
              </svg>
              
              <span className="text-xs sm:text-[14px] font-black tracking-tighter text-white" style={{ color: appData.personalization.primaryColor }}>
                {completionPercent}%
              </span>
            </div>
          </div>
          
          <div className="sm:hidden">
            <p className="text-[10px] font-black text-white/90">Unified Lock-in Status</p>
            <p className="text-[9px] text-white/50">{completionPercent}% of deadlines & to-dos secured</p>
          </div>
        </div>

        {/* AI Goal customization input form - lets user prompt custom layout changes */}
        <div className="bg-white/[0.03] border border-white/5 p-2 sm:p-3 rounded-xl">
          <form onSubmit={handleSubmitPersonalization} className="space-y-1 sm:space-y-1.5 w-full sm:min-w-[220px]">
            <div className="flex items-center justify-between">
              <label htmlFor="goal-personalize-input" className="text-[9px] uppercase tracking-wider font-bold text-white/50 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-yellow-400" />
                Define AI Target / Goal
              </label>
              {isPersonalizing && (
                <span className="text-[8px] text-amber-400 animate-pulse font-bold">Writing...</span>
              )}
            </div>
            
            <div className="flex gap-1">
              <input
                id="goal-personalize-input"
                type="text"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder="e.g. green energy goals"
                className="bg-black/40 border border-white/10 hover:border-white/20 focus:border-violet-500 rounded-lg text-[10px] sm:text-[11px] px-2 py-1 flex-1 outline-none text-white transition-all min-w-0"
              />
              <button
                id="goal-personalize-submit"
                type="submit"
                disabled={isPersonalizing}
                className="bg-white text-zinc-950 font-black rounded-lg px-2 py-1 text-[9px] sm:text-[10px] uppercase hover:bg-neutral-200 transition-all flex items-center justify-center cursor-pointer shrink-0"
              >
                {isPersonalizing ? "Sync" : "Empower"}
              </button>
            </div>
          </form>
        </div>

      </div>

    </header>
  );
}
