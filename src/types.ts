export interface BacklogTask {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
}

export interface DeadlineTask {
  id: string;
  title: string;
  dueDate: string;     // e.g. "25th Apr"
  intensity: 'high' | 'medium' | 'low';
  completed: boolean;
  createdAt?: string;
  completedAt?: string;
}

export interface ToDoTask {
  id: string;
  title: string;
  completed: boolean;
  category: string;    // e.g. "History project", "Homemade Cake"
  createdAt?: string;
  completedAt?: string;
}

export interface DailyCompletionEntry {
  completed: number;
  total: number;
  deadlinesCompleted?: number;
  deadlinesTotal?: number;
  todosCompleted?: number;
  todosTotal?: number;
}

export interface OatsItem {
  id: string;
  sourceApp: string;   // e.g. "Gmail", "Slack", "Github", "Flight Radar" or "Stocks"
  title: string;
  value?: string;      // e.g. "$NVDA +2.4%" or "LH224 Delayed"
  importance: 'high' | 'medium' | 'low';
  url?: string;
}

export interface ScheduledTask {
  id: string;
  title: string;
  dayIndex: number;    // 0 = Mon, 1 = Tue, 2 = Wed, 3 = Thu, 4 = Fri, 5 = Sat, 6 = Sun
  hour: number;        // 1 to 24 (hourly slot)
}

export interface FlowEvent {
  id: string;
  title: string;
  date: string;        // e.g. "2026-07-15"
  description: string;
  evaluatedScope: string; // e.g. "Work", "Life", "Finance"
}

export interface UserPersonalization {
  archetype: 'standard' | 'eco' | 'tech' | 'x_premium';
  welcomeMessage: string;
  primaryColor: string;
  themeStyle: 'fluid-cosmic' | 'organic-mint' | 'tech-mono' | 'luxury-slate';
  enabledModules: string[]; // e.g. ["oats", "deadlines", "todos", "scheduling", "events", "stocks"]
  aiInsight: string;
  personalizedQuote: string;
}

export const FREE_DAILY_AI_LIMIT = 5;
export const PRO_DAILY_AI_LIMIT = 100;
export const FLOW_CONTACT_EMAIL = "lyonsenuth@gmail.com";

// Paste your live Pocketsflow checkout link here (must start with https://)
export const FLOW_PLUS_CHECKOUT_URL = "";

export interface AiQuotaStatus {
  used: number;
  limit: number | null;
  remaining: number | null;
  isFlowPlus: boolean;
  dateKey: string;
}

// Full State returned by the sync API
export interface FlowAppData {
  backlogTasks: BacklogTask[];
  deadlineTasks: DeadlineTask[];
  toDoTasks: ToDoTask[];
  oatsItems: OatsItem[];
  scheduledTasks: ScheduledTask[];
  events: FlowEvent[];
  personalization: UserPersonalization;
  accountEmail: string;
  isPremiumX: boolean;
  isPro?: boolean;
  activeGoalText: string;
  completionHistory?: Record<string, DailyCompletionEntry>;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: number;
  model?: string;
  sources?: { title: string; url: string }[];
  searchQueries?: string[];
  appliedActionId?: string;
  appliedActionKeys?: string[];
}

export interface FlowActionPayload {
  action: 'schedule' | 'deadline' | 'todo' | 'event' | 'oats';
  title: string;
  details?: string;
  data: {
    dayIndex?: number;
    hour?: number;
    dueDate?: string;
    intensity?: 'high' | 'medium' | 'low';
    category?: string;
    sourceApp?: string;
    value?: string;
    date?: string;
    evaluatedScope?: string;
  };
}

