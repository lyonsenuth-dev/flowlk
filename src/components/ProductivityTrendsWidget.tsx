import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { TrendingUp, TrendingDown, Minus, Plus, Lock, Crown } from "lucide-react";
import { FlowAppData } from "../types";
import { computeSevenDayTrend, SevenDayPoint, TrendScope } from "../utils/taskCompletionAnalytics";

interface ProductivityTrendsWidgetProps {
  appData: FlowAppData;
  onFocusInbox: () => void;
  isFlowPlus?: boolean;
  onOpenUpgrade?: () => void;
}

type ChartMode = "rate" | "volume";

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SevenDayPoint }>;
  isLightTheme: boolean;
  accentColor: string;
  scope: TrendScope;
}

function TrendChartTooltip({
  active,
  payload,
  isLightTheme,
  accentColor,
  scope,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 shadow-xl text-xs ${
        isLightTheme
          ? "bg-white border-emerald-200/80 text-slate-800"
          : "bg-zinc-950/95 border-white/15 text-white backdrop-blur-md"
      }`}
    >
      <div
        className={`flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b ${
          isLightTheme ? "border-slate-200" : "border-white/10"
        }`}
      >
        <span className="font-semibold">
          {point.isToday ? `${point.fullDate} · Today` : point.fullDate}
        </span>
        <span
          className="font-mono font-bold tabular-nums"
          style={{ color: accentColor }}
        >
          {point.rate}%
        </span>
      </div>

      <div className="space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-6">
          <span className={isLightTheme ? "text-slate-500" : "text-white/60"}>
            Completed
          </span>
          <span className="font-mono font-semibold tabular-nums">
            {point.completed} {point.completed === 1 ? "task" : "tasks"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className={isLightTheme ? "text-slate-500" : "text-white/60"}>
            Remaining
          </span>
          <span className="font-mono font-semibold tabular-nums">
            {point.pending} {point.pending === 1 ? "task" : "tasks"}
          </span>
        </div>
        {scope === "all" && point.completed > 0 && (
          <div
            className={`pt-1 mt-1 border-t text-[10px] ${
              isLightTheme
                ? "border-slate-200 text-slate-500"
                : "border-white/10 text-white/50"
            }`}
          >
            {point.deadlinesCompleted} deadlines · {point.todosCompleted} to-dos
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProductivityTrendsWidget({
  appData,
  onFocusInbox,
  isFlowPlus = false,
  onOpenUpgrade,
}: ProductivityTrendsWidgetProps) {
  const [scope, setScope] = useState<TrendScope>("all");
  const [chartMode, setChartMode] = useState<ChartMode>("rate");
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  const isLightTheme = appData.personalization.themeStyle === "organic-mint";
  const accentColor = appData.personalization.primaryColor || (isLightTheme ? "#10b981" : "#a78bfa");

  const { days, summary } = useMemo(
    () => computeSevenDayTrend(appData, scope),
    [appData, scope]
  );

  const hasAnyWorkspaceTasks =
    appData.deadlineTasks.length > 0 ||
    appData.toDoTasks.length > 0 ||
    summary.totalCompleted7d > 0;

  const gridStroke = isLightTheme ? "rgba(15, 23, 42, 0.08)" : "rgba(255, 255, 255, 0.07)";
  const axisTickColor = isLightTheme ? "#64748b" : "rgba(255, 255, 255, 0.45)";
  const pendingBarColor = isLightTheme ? "rgba(15, 23, 42, 0.12)" : "rgba(255, 255, 255, 0.12)";

  const getInsightLine = () => {
    if (!hasAnyWorkspaceTasks) {
      return "Add deadlines or to-do tasks to start tracking your daily completion velocity.";
    }
    if (summary.totalCompleted7d === 0) {
      return `${summary.openTasksCount} open ${
        summary.openTasksCount === 1 ? "task" : "tasks"
      } queued — check off an item below to record today's completion rate.`;
    }
    const parts: string[] = [];
    if (summary.trendDelta !== null) {
      if (summary.trendDelta > 0) {
        parts.push(`Completion pace is up +${summary.trendDelta} pts compared to earlier this week`);
      } else if (summary.trendDelta < 0) {
        parts.push(`Completion pace dipped ${summary.trendDelta} pts vs. earlier this week`);
      } else {
        parts.push("Completion pace is steady across the week");
      }
    } else if (summary.todayTotal > 0) {
      parts.push(
        `Today stands at ${summary.todayRate}% (${summary.todayCompleted} of ${summary.todayTotal} active)`
      );
    }

    if (summary.openHighDeadlinesCount > 0 && scope !== "todos") {
      parts.push(
        `${summary.openHighDeadlinesCount} high-intensity ${
          summary.openHighDeadlinesCount === 1 ? "deadline remains" : "deadlines remain"
        } open`
      );
    } else if (summary.todayTotal > 0 && summary.todayRate === 100) {
      parts.push("all active tasks for today are complete");
    }

    if (parts.length === 0) {
      parts.push(
        `${summary.totalCompleted7d} ${
          summary.totalCompleted7d === 1 ? "task" : "tasks"
        } completed across ${summary.activeDaysCount} active ${
          summary.activeDaysCount === 1 ? "day" : "days"
        }`
      );
    }

    return `${parts.join(" · ")}.`;
  };

  const scopeOptions: { id: TrendScope; label: string }[] = [
    { id: "all", label: "All Tasks" },
    { id: "deadlines", label: "Deadlines" },
    { id: "todos", label: "To-Dos" },
  ];

  const modeOptions: { id: ChartMode; label: string }[] = [
    { id: "rate", label: "Rate %" },
    { id: "volume", label: "Volume" },
  ];

  return (
    <section
      id="productivity-trends-widget"
      aria-label="7-Day Task Completion Trends"
      className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 transition-colors ${
        isLightTheme
          ? "bg-white border-emerald-200/80 text-slate-900 shadow-sm"
          : "bg-zinc-950/60 border-white/10 text-white"
      }`}
    >
      {/* Header & Interactive Controls */}
      <div
        className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b ${
          isLightTheme ? "border-slate-200/80" : "border-white/10"
        }`}
      >
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm sm:text-base font-bold tracking-tight">
            7-Day Task Completion Trends
          </h3>
          <p
            className={`text-xs leading-relaxed ${
              isLightTheme ? "text-slate-500" : "text-white/55"
            }`}
          >
            Daily completion rate and task throughput across the last 7 days
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Scope Segmented Control */}
          <div
            role="group"
            aria-label="Task scope filter"
            className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
              isLightTheme
                ? "bg-slate-100 border-slate-200/70"
                : "bg-black/40 border-white/10"
            }`}
          >
            {scopeOptions.map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  id={`trend-scope-${opt.id}`}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? isLightTheme
                        ? "bg-white text-slate-900 shadow-sm"
                        : "bg-white/15 text-white"
                      : isLightTheme
                      ? "text-slate-600 hover:text-slate-900"
                      : "text-white/55 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Chart Metric Segmented Control */}
          <div
            role="group"
            aria-label="Chart visualization mode"
            className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
              isLightTheme
                ? "bg-slate-100 border-slate-200/70"
                : "bg-black/40 border-white/10"
            }`}
          >
            {modeOptions.map((opt) => {
              const active = chartMode === opt.id;
              return (
                <button
                  key={opt.id}
                  id={`trend-mode-${opt.id}`}
                  type="button"
                  onClick={() => setChartMode(opt.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? isLightTheme
                        ? "bg-white text-slate-900 shadow-sm"
                        : "bg-white/15 text-white"
                      : isLightTheme
                      ? "text-slate-600 hover:text-slate-900"
                      : "text-white/55 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Flat KPI Summary Strip (Hairline-separated, no nested cards) */}
      <div
        className={`grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-b ${
          isLightTheme ? "border-slate-200/80" : "border-white/10"
        }`}
      >
        <div className="space-y-1">
          <span
            className={`text-xs font-medium block ${
              isLightTheme ? "text-slate-500" : "text-white/50"
            }`}
          >
            7-Day Average
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight">
              {summary.avgRate}%
            </span>
            {summary.trendDelta !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-mono font-semibold tabular-nums ${
                  summary.trendDelta > 0
                    ? "text-emerald-500"
                    : summary.trendDelta < 0
                    ? "text-amber-500"
                    : isLightTheme
                    ? "text-slate-500"
                    : "text-white/50"
                }`}
              >
                {summary.trendDelta > 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : summary.trendDelta < 0 ? (
                  <TrendingDown className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
                {summary.trendDelta > 0
                  ? `+${summary.trendDelta}%`
                  : `${summary.trendDelta}%`}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <span
            className={`text-xs font-medium block ${
              isLightTheme ? "text-slate-500" : "text-white/50"
            }`}
          >
            Today's Completion
          </span>
          <div className="flex items-baseline gap-2">
            <span
              className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight"
              style={{ color: accentColor }}
            >
              {summary.todayRate}%
            </span>
            <span
              className={`text-xs font-mono tabular-nums ${
                isLightTheme ? "text-slate-500" : "text-white/50"
              }`}
            >
              {summary.todayCompleted}/{summary.todayTotal}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <span
            className={`text-xs font-medium block ${
              isLightTheme ? "text-slate-500" : "text-white/50"
            }`}
          >
            Tasks Completed
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight">
              {summary.totalCompleted7d}
            </span>
            <span
              className={`text-xs ${
                isLightTheme ? "text-slate-500" : "text-white/50"
              }`}
            >
              {scope === "all"
                ? `${summary.totalDeadlinesCompleted7d}d · ${summary.totalTodosCompleted7d}t`
                : `${summary.openTasksCount} open`}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <span
            className={`text-xs font-medium block ${
              isLightTheme ? "text-slate-500" : "text-white/50"
            }`}
          >
            Peak Day
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight">
              {summary.bestDay ? `${summary.bestDay.rate}%` : "—"}
            </span>
            <span
              className={`text-xs ${
                isLightTheme ? "text-slate-500" : "text-white/50"
              }`}
            >
              {summary.bestDay
                ? `${summary.bestDay.shortLabel} · ${summary.bestDay.completed} done`
                : "No completions yet"}
            </span>
          </div>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="pt-5 pb-3">
        {!hasAnyWorkspaceTasks ? (
          <div
            className={`h-[240px] sm:h-[260px] flex flex-col items-center justify-center text-center px-4 rounded-xl border border-dashed ${
              isLightTheme
                ? "border-slate-200 bg-slate-50/70"
                : "border-white/10 bg-black/20"
            }`}
          >
            <p className="text-sm font-semibold">
              No tasks tracked in the last 7 days yet
            </p>
            <p
              className={`text-xs mt-1 max-w-md leading-relaxed ${
                isLightTheme ? "text-slate-500" : "text-white/55"
              }`}
            >
              Dispatch a deadline or to-do item from the Workspace Inbox above to start charting your daily completion rate.
            </p>
            <button
              id="trends-empty-add-btn"
              type="button"
              onClick={onFocusInbox}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-zinc-950 bg-white hover:bg-neutral-200 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Task
            </button>
          </div>
        ) : (
          <div className="h-[240px] sm:h-[265px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240}>
              {chartMode === "rate" ? (
                <AreaChart
                  data={days}
                  margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="flowCompletionRateFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={accentColor} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={accentColor} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke={gridStroke}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    dy={8}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(val) => `${val}%`}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <TrendChartTooltip
                        isLightTheme={isLightTheme}
                        accentColor={accentColor}
                        scope={scope}
                      />
                    }
                    cursor={{
                      stroke: isLightTheme
                        ? "rgba(15, 23, 42, 0.2)"
                        : "rgba(255, 255, 255, 0.2)",
                      strokeWidth: 1,
                      strokeDasharray: "4 4",
                    }}
                  />
                  {summary.avgRate > 0 && (
                    <ReferenceLine
                      y={summary.avgRate}
                      stroke={axisTickColor}
                      strokeDasharray="4 4"
                      strokeOpacity={0.65}
                      label={{
                        value: `7d Avg ${summary.avgRate}%`,
                        position: "insideTopRight",
                        fill: axisTickColor,
                        fontSize: 10,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="rate"
                    name="Completion Rate"
                    stroke={accentColor}
                    strokeWidth={2.5}
                    fill="url(#flowCompletionRateFill)"
                    dot={{
                      r: 3.5,
                      fill: isLightTheme ? "#ffffff" : "#09090b",
                      stroke: accentColor,
                      strokeWidth: 2,
                    }}
                    activeDot={{
                      r: 5.5,
                      fill: accentColor,
                      stroke: isLightTheme ? "#ffffff" : "#09090b",
                      strokeWidth: 2,
                    }}
                    animationDuration={350}
                  />
                </AreaChart>
              ) : (
                <BarChart
                  data={days}
                  margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                  barCategoryGap="26%"
                >
                  <CartesianGrid
                    stroke={gridStroke}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    dy={8}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <TrendChartTooltip
                        isLightTheme={isLightTheme}
                        accentColor={accentColor}
                        scope={scope}
                      />
                    }
                    cursor={{
                      fill: isLightTheme
                        ? "rgba(15, 23, 42, 0.04)"
                        : "rgba(255, 255, 255, 0.04)",
                    }}
                  />
                  <Bar
                    dataKey="completed"
                    name="Completed"
                    stackId="tasks"
                    fill={accentColor}
                    radius={[0, 0, 0, 0]}
                    animationDuration={350}
                  />
                  <Bar
                    dataKey="pending"
                    name="Remaining"
                    stackId="tasks"
                    fill={pendingBarColor}
                    radius={[4, 4, 0, 0]}
                    animationDuration={350}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Footer Legend & Productivity Insight */}
      <div
        className={`pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
          isLightTheme ? "border-slate-200/80 text-slate-600" : "border-white/10 text-white/60"
        }`}
      >
        <p className="leading-relaxed">{getInsightLine()}</p>

        {chartMode === "volume" && hasAnyWorkspaceTasks && (
          <div className="flex items-center gap-4 shrink-0 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-sm inline-block"
                style={{ backgroundColor: accentColor }}
              />
              <span>Completed</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-sm inline-block"
                style={{ backgroundColor: pendingBarColor }}
              />
              <span>Remaining</span>
            </span>
          </div>
        )}
      </div>

      {/* Advanced Analytics Gate (Flow Plus) */}
      <div
        className={`mt-3 pt-3 border-t flex flex-col gap-3 ${
          isLightTheme ? "border-slate-200/80" : "border-white/10"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            {isFlowPlus ? (
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span className="font-bold">Advanced Analytics</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                isFlowPlus
                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                  : isLightTheme
                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                  : "bg-amber-500/10 text-amber-300 border border-amber-500/25"
              }`}
            >
              {isFlowPlus ? "Unlocked" : "Flow Plus"}
            </span>
          </div>

          <button
            id="trends-advanced-analytics-btn"
            type="button"
            onClick={() => {
              if (!isFlowPlus) {
                onOpenUpgrade?.();
                return;
              }
              setShowAdvanced((v) => !v);
            }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              isFlowPlus
                ? isLightTheme
                  ? "bg-slate-100 hover:bg-slate-200 text-slate-800"
                  : "bg-white/10 hover:bg-white/15 text-white"
                : "bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white"
            }`}
          >
            {isFlowPlus ? (
              <span>{showAdvanced ? "Hide Breakdown" : "View Breakdown"}</span>
            ) : (
              <>
                <Lock className="w-3 h-3" />
                <span>Unlock Advanced Analytics</span>
              </>
            )}
          </button>
        </div>

        {isFlowPlus && showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
            <div
              className={`rounded-xl border p-3 ${
                isLightTheme ? "bg-slate-50 border-slate-200" : "bg-black/30 border-white/10"
              }`}
            >
              <span className={isLightTheme ? "text-slate-500" : "text-white/50"}>
                Active Days (7d)
              </span>
              <p className="text-base font-bold font-mono mt-0.5">{summary.activeDaysCount} / 7</p>
            </div>
            <div
              className={`rounded-xl border p-3 ${
                isLightTheme ? "bg-slate-50 border-slate-200" : "bg-black/30 border-white/10"
              }`}
            >
              <span className={isLightTheme ? "text-slate-500" : "text-white/50"}>
                High-Intensity Open
              </span>
              <p className="text-base font-bold font-mono mt-0.5">{summary.openHighDeadlinesCount}</p>
            </div>
            <div
              className={`rounded-xl border p-3 ${
                isLightTheme ? "bg-slate-50 border-slate-200" : "bg-black/30 border-white/10"
              }`}
            >
              <span className={isLightTheme ? "text-slate-500" : "text-white/50"}>
                Deadlines vs To-Dos (7d)
              </span>
              <p className="text-base font-bold font-mono mt-0.5">
                {summary.totalDeadlinesCompleted7d}d / {summary.totalTodosCompleted7d}t
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
