import { DailyCompletionEntry, DeadlineTask, FlowAppData, ToDoTask } from "../types";

export type TrendScope = "all" | "deadlines" | "todos";

export interface SevenDayPoint {
  dateKey: string;
  shortLabel: string;
  fullDate: string;
  isToday: boolean;
  completed: number;
  pending: number;
  total: number;
  rate: number;
  deadlinesCompleted: number;
  todosCompleted: number;
}

export interface SevenDaySummary {
  avgRate: number;
  todayRate: number;
  todayCompleted: number;
  todayTotal: number;
  totalCompleted7d: number;
  totalDeadlinesCompleted7d: number;
  totalTodosCompleted7d: number;
  activeDaysCount: number;
  bestDay: SevenDayPoint | null;
  trendDelta: number | null;
  openTasksCount: number;
  openHighDeadlinesCount: number;
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function extractDateKeyFromId(id: string): string | null {
  const match = id.match(/(?:^|-)(\d{13})$/);
  if (!match) return null;
  const ms = Number(match[1]);
  if (!Number.isFinite(ms)) return null;
  const dt = new Date(ms);
  const year = dt.getFullYear();
  if (year < 2024 || year > 2035) return null;
  return toLocalDateKey(dt);
}

export function getTaskCreatedDateKey(task: { id: string; createdAt?: string }, fallbackKey: string): string {
  if (task.createdAt) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(task.createdAt)) return task.createdAt;
    const parsed = new Date(task.createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalDateKey(parsed);
    }
  }
  return extractDateKeyFromId(task.id) || fallbackKey;
}

export function getTaskCompletedDateKey(
  task: { id: string; completed: boolean; completedAt?: string; createdAt?: string },
  fallbackKey: string
): string | null {
  if (!task.completed) return null;
  if (task.completedAt) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(task.completedAt)) return task.completedAt;
    const parsed = new Date(task.completedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalDateKey(parsed);
    }
  }
  return fallbackKey;
}

export function buildTodayCompletionSnapshot(
  deadlineTasks: DeadlineTask[],
  toDoTasks: ToDoTask[],
  now: Date = new Date()
): { dateKey: string; entry: DailyCompletionEntry } {
  const todayKey = toLocalDateKey(now);

  const countForList = <T extends { id: string; completed: boolean; completedAt?: string; createdAt?: string }>(list: T[]) => {
    let completed = 0;
    let total = 0;
    for (const item of list) {
      const createdKey = getTaskCreatedDateKey(item, todayKey);
      const completedKey = getTaskCompletedDateKey(item, todayKey);
      if (completedKey === todayKey) {
        completed += 1;
      }
      if (createdKey <= todayKey && (!completedKey || completedKey >= todayKey)) {
        total += 1;
      }
    }
    return { completed, total: Math.max(total, completed) };
  };

  const dStats = countForList(deadlineTasks);
  const tStats = countForList(toDoTasks);

  return {
    dateKey: todayKey,
    entry: {
      completed: dStats.completed + tStats.completed,
      total: dStats.total + tStats.total,
      deadlinesCompleted: dStats.completed,
      deadlinesTotal: dStats.total,
      todosCompleted: tStats.completed,
      todosTotal: tStats.total,
    },
  };
}

export function computeSevenDayTrend(
  appData: FlowAppData,
  scope: TrendScope = "all",
  now: Date = new Date()
): { days: SevenDayPoint[]; summary: SevenDaySummary } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toLocalDateKey(today);
  const history = appData.completionHistory || {};

  const days: SevenDayPoint[] = [];

  for (let offset = 6; offset >= 0; offset--) {
    const dayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const dateKey = toLocalDateKey(dayDate);
    const isToday = offset === 0;

    const shortLabel = isToday
      ? "Today"
      : dayDate.toLocaleDateString("en-US", { weekday: "short" });
    const fullDate = dayDate.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });

    let deadlinesCompleted = 0;
    let deadlinesTotal = 0;
    for (const d of appData.deadlineTasks) {
      const createdKey = getTaskCreatedDateKey(d, todayKey);
      const completedKey = getTaskCompletedDateKey(d, todayKey);
      if (completedKey === dateKey) deadlinesCompleted += 1;
      if (createdKey <= dateKey && (!completedKey || completedKey >= dateKey)) {
        deadlinesTotal += 1;
      }
    }
    deadlinesTotal = Math.max(deadlinesTotal, deadlinesCompleted);

    let todosCompleted = 0;
    let todosTotal = 0;
    for (const t of appData.toDoTasks) {
      const createdKey = getTaskCreatedDateKey(t, todayKey);
      const completedKey = getTaskCompletedDateKey(t, todayKey);
      if (completedKey === dateKey) todosCompleted += 1;
      if (createdKey <= dateKey && (!completedKey || completedKey >= dateKey)) {
        todosTotal += 1;
      }
    }
    todosTotal = Math.max(todosTotal, todosCompleted);

    // Merge stored historical snapshot for past days so deleted/archived tasks remain reflected
    const stored = !isToday ? history[dateKey] : undefined;
    if (stored) {
      if (typeof stored.deadlinesCompleted === "number") {
        deadlinesCompleted = Math.max(deadlinesCompleted, stored.deadlinesCompleted);
      }
      if (typeof stored.deadlinesTotal === "number") {
        deadlinesTotal = Math.max(deadlinesTotal, stored.deadlinesTotal, deadlinesCompleted);
      }
      if (typeof stored.todosCompleted === "number") {
        todosCompleted = Math.max(todosCompleted, stored.todosCompleted);
      }
      if (typeof stored.todosTotal === "number") {
        todosTotal = Math.max(todosTotal, stored.todosTotal, todosCompleted);
      }
    }

    let completed = 0;
    let total = 0;

    if (scope === "deadlines") {
      completed = deadlinesCompleted;
      total = deadlinesTotal;
    } else if (scope === "todos") {
      completed = todosCompleted;
      total = todosTotal;
    } else {
      completed = deadlinesCompleted + todosCompleted;
      total = deadlinesTotal + todosTotal;
      if (stored) {
        completed = Math.max(completed, stored.completed);
        total = Math.max(total, stored.total, completed);
      }
    }

    const pending = Math.max(0, total - completed);
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

    days.push({
      dateKey,
      shortLabel,
      fullDate,
      isToday,
      completed,
      pending,
      total,
      rate,
      deadlinesCompleted,
      todosCompleted,
    });
  }

  const activeDays = days.filter((d) => d.total > 0);
  const avgRate =
    activeDays.length > 0
      ? Math.round(activeDays.reduce((acc, d) => acc + d.rate, 0) / activeDays.length)
      : 0;

  const todayPoint = days[days.length - 1];
  const totalCompleted7d = days.reduce((acc, d) => acc + d.completed, 0);
  const totalDeadlinesCompleted7d = days.reduce((acc, d) => acc + d.deadlinesCompleted, 0);
  const totalTodosCompleted7d = days.reduce((acc, d) => acc + d.todosCompleted, 0);

  const completedDays = days.filter((d) => d.completed > 0);
  const bestDay =
    completedDays.length > 0
      ? completedDays.reduce((best, cur) => {
          if (cur.rate > best.rate) return cur;
          if (cur.rate === best.rate && cur.completed >= best.completed) return cur;
          return best;
        }, completedDays[0])
      : null;

  // Compare recent 3 days vs earlier 4 days (using days that had active tasks)
  const earlierActive = days.slice(0, 4).filter((d) => d.total > 0);
  const recentActive = days.slice(4).filter((d) => d.total > 0);
  let trendDelta: number | null = null;
  if (earlierActive.length > 0 && recentActive.length > 0) {
    const earlierAvg = earlierActive.reduce((s, d) => s + d.rate, 0) / earlierActive.length;
    const recentAvg = recentActive.reduce((s, d) => s + d.rate, 0) / recentActive.length;
    trendDelta = Math.round(recentAvg - earlierAvg);
  }

  const openDeadlines = appData.deadlineTasks.filter((d) => !d.completed);
  const openTodos = appData.toDoTasks.filter((t) => !t.completed);
  const openTasksCount =
    scope === "deadlines"
      ? openDeadlines.length
      : scope === "todos"
      ? openTodos.length
      : openDeadlines.length + openTodos.length;

  const openHighDeadlinesCount = openDeadlines.filter((d) => d.intensity === "high").length;

  return {
    days,
    summary: {
      avgRate,
      todayRate: todayPoint.rate,
      todayCompleted: todayPoint.completed,
      todayTotal: todayPoint.total,
      totalCompleted7d,
      totalDeadlinesCompleted7d,
      totalTodosCompleted7d,
      activeDaysCount: activeDays.length,
      bestDay,
      trendDelta,
      openTasksCount,
      openHighDeadlinesCount,
    },
  };
}
