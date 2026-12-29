import { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import {
  BacklogTask,
  ChatMessage,
  DailyCompletionEntry,
  DeadlineTask,
  FlowAppData,
  FlowEvent,
  OatsItem,
  ScheduledTask,
  ToDoTask,
  UserPersonalization,
} from "../types";

const VALID_ARCHETYPES = ["standard", "eco", "tech", "x_premium"] as const;
const VALID_THEMES = ["fluid-cosmic", "organic-mint", "tech-mono", "luxury-slate"] as const;

function sanitizeId(id: string): string {
  const cleaned = (id || "").replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 128);
  return cleaned || `id-${Date.now()}`;
}

function sanitizeStr(val: unknown, maxLen: number, fallback = ""): string {
  const str = typeof val === "string" ? val.trim() : fallback;
  return str.slice(0, maxLen);
}

function sanitizeNonEmptyStr(val: unknown, maxLen: number, fallback: string): string {
  const s = sanitizeStr(val, maxLen);
  return s.length > 0 ? s : fallback.slice(0, maxLen);
}

function sanitizeColor(val: unknown): string {
  if (typeof val === "string" && /^#[0-9a-fA-F]{3,8}$/.test(val.trim())) {
    return val.trim();
  }
  return "#a78bfa";
}

function sanitizeArchetype(val: unknown): UserPersonalization["archetype"] {
  if (typeof val === "string" && (VALID_ARCHETYPES as readonly string[]).includes(val)) {
    return val as UserPersonalization["archetype"];
  }
  return "standard";
}

function sanitizeTheme(val: unknown): UserPersonalization["themeStyle"] {
  if (typeof val === "string" && (VALID_THEMES as readonly string[]).includes(val)) {
    return val as UserPersonalization["themeStyle"];
  }
  return "fluid-cosmic";
}

function sanitizeModules(val: unknown): string[] {
  if (!Array.isArray(val)) return ["oats", "deadlines", "todos", "scheduling", "events"];
  return val
    .filter((m): m is string => typeof m === "string" && m.trim().length > 0)
    .map((m) => m.trim().slice(0, 40))
    .slice(0, 15);
}

function timestampToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === "object" && val !== null && "toDate" in val && typeof (val as { toDate: () => Date }).toDate === "function") {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === "string") return val;
  return undefined;
}

export function getDefaultFlowAppData(email: string, displayName?: string | null): FlowAppData {
  const name = displayName?.trim() || email.split("@")[0] || "Creator";
  return {
    backlogTasks: [],
    deadlineTasks: [],
    toDoTasks: [],
    oatsItems: [],
    scheduledTasks: [],
    events: [],
    personalization: {
      archetype: "standard",
      welcomeMessage: `Welcome Back, ${name}! Your clean workspace is ready.`,
      primaryColor: "#a78bfa",
      themeStyle: "fluid-cosmic",
      enabledModules: ["oats", "deadlines", "todos", "scheduling", "events"],
      aiInsight:
        "Your workspace is synced with Cloud Firestore. Add items in the Central Inbox or ask Flow Agent to plan your schedule!",
      personalizedQuote: "Simplicity is the soul of efficient output.",
    },
    accountEmail: email,
    isPremiumX: false,
    isPro: false,
    activeGoalText: "Get organized and start scheduling",
    completionHistory: {},
  };
}

/**
 * Ensures the parent `/users/{uid}` document exists before any subcollection
 * operations run (required by Master Gate rules).
 */
export async function ensureUserWorkspace(user: User): Promise<void> {
  const uid = user.uid;
  const userRef = doc(db, "users", uid);
  const path = `users/${uid}`;

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    const email = sanitizeNonEmptyStr(user.email, 200, "user@flow.app");
    const displayName = sanitizeStr(user.displayName || email.split("@")[0] || "Creator", 120);

    if (!snap.exists()) {
      const defaults = getDefaultFlowAppData(email, displayName);
      await setDoc(userRef, {
        ownerId: uid,
        accountEmail: email,
        displayName,
        isPremiumX: defaults.isPremiumX,
        isPro: false,
        activeGoalText: defaults.activeGoalText,
        archetype: defaults.personalization.archetype,
        welcomeMessage: sanitizeNonEmptyStr(defaults.personalization.welcomeMessage, 400, "Welcome Back!"),
        primaryColor: sanitizeColor(defaults.personalization.primaryColor),
        themeStyle: defaults.personalization.themeStyle,
        enabledModules: sanitizeModules(defaults.personalization.enabledModules),
        aiInsight: sanitizeStr(defaults.personalization.aiInsight, 1500),
        personalizedQuote: sanitizeStr(defaults.personalization.personalizedQuote, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Seed one initial milestone event if brand new workspace
      const initialEventId = "e1";
      const eventRef = doc(db, "users", uid, "events", initialEventId);
      await setDoc(eventRef, {
        id: initialEventId,
        ownerId: uid,
        title: "First Milestones Focus",
        date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        description: "Establish main goals & build initial momentum.",
        evaluatedScope: "Work",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      if (data.accountEmail !== email || data.displayName !== displayName) {
        await updateDoc(userRef, {
          accountEmail: email,
          displayName,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface WorkspaceSubscriptionsCallbacks {
  onWorkspaceDoc: (partial: Partial<FlowAppData>) => void;
  onBacklogTasks: (items: BacklogTask[]) => void;
  onDeadlineTasks: (items: DeadlineTask[]) => void;
  onToDoTasks: (items: ToDoTask[]) => void;
  onOatsItems: (items: OatsItem[]) => void;
  onScheduledTasks: (items: ScheduledTask[]) => void;
  onEvents: (items: FlowEvent[]) => void;
  onCompletionDays: (history: Record<string, DailyCompletionEntry>, knownKeys: Set<string>) => void;
  onChatMessages: (messages: ChatMessage[], appliedKeysMap: Record<string, boolean>) => void;
  onAiUsageToday?: (count: number) => void;
  onError: (err: Error) => void;
}

/**
 * Attaches real-time Firestore listeners scoped strictly to `/users/{uid}`
 * so updates sync automatically across all logged-in devices.
 */
export function subscribeToUserWorkspace(
  uid: string,
  callbacks: WorkspaceSubscriptionsCallbacks
): Unsubscribe {
  const unsubscribers: Unsubscribe[] = [];

  const handleErr = (op: OperationType, path: string) => (error: unknown) => {
    try {
      handleFirestoreError(error, op, path);
    } catch (wrapped) {
      callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  // 1. User workspace settings & personalization doc
  const userPath = `users/${uid}`;
  unsubscribers.push(
    onSnapshot(
      doc(db, "users", uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onWorkspaceDoc({
          accountEmail: typeof d.accountEmail === "string" ? d.accountEmail : "",
          isPremiumX: Boolean(d.isPremiumX),
          isPro: d.isPro === true,
          activeGoalText: typeof d.activeGoalText === "string" ? d.activeGoalText : "",
          personalization: {
            archetype: sanitizeArchetype(d.archetype),
            welcomeMessage: typeof d.welcomeMessage === "string" ? d.welcomeMessage : "Welcome Back!",
            primaryColor: sanitizeColor(d.primaryColor),
            themeStyle: sanitizeTheme(d.themeStyle),
            enabledModules: sanitizeModules(d.enabledModules),
            aiInsight: typeof d.aiInsight === "string" ? d.aiInsight : "",
            personalizedQuote: typeof d.personalizedQuote === "string" ? d.personalizedQuote : "",
          },
        });
      },
      handleErr(OperationType.GET, userPath)
    )
  );

  // 1b. Daily AI usage counter for today
  if (callbacks.onAiUsageToday) {
    const todayKey = getTodayUsageDateKey();
    const aiUsagePath = `users/${uid}/aiUsage/${todayKey}`;
    unsubscribers.push(
      onSnapshot(
        doc(db, "users", uid, "aiUsage", todayKey),
        (snap) => {
          if (!snap.exists()) {
            callbacks.onAiUsageToday?.(0);
            return;
          }
          const d = snap.data();
          callbacks.onAiUsageToday?.(typeof d.count === "number" ? d.count : 0);
        },
        handleErr(OperationType.GET, aiUsagePath)
      )
    );
  }

  // 2. backlogTasks
  const backlogPath = `users/${uid}/backlogTasks`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "backlogTasks"), where("ownerId", "==", uid), limit(200)),
      (snap) => {
        const items: BacklogTask[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            title: String(d.title || ""),
            priority: d.priority === "high" || d.priority === "low" ? d.priority : "medium",
          };
        });
        callbacks.onBacklogTasks(items);
      },
      handleErr(OperationType.LIST, backlogPath)
    )
  );

  // 3. deadlineTasks
  const deadlinesPath = `users/${uid}/deadlineTasks`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "deadlineTasks"), where("ownerId", "==", uid), limit(200)),
      (snap) => {
        const items: DeadlineTask[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const createdDate =
            typeof d.createdDateKey === "string"
              ? d.createdDateKey
              : timestampToIso(d.createdAt);
          return {
            id: docSnap.id,
            title: String(d.title || ""),
            dueDate: String(d.dueDate || ""),
            intensity: d.intensity === "high" || d.intensity === "low" ? d.intensity : "medium",
            completed: Boolean(d.completed),
            createdAt: createdDate,
            completedAt: typeof d.completedAt === "string" && d.completedAt ? d.completedAt : undefined,
          };
        });
        callbacks.onDeadlineTasks(items);
      },
      handleErr(OperationType.LIST, deadlinesPath)
    )
  );

  // 4. toDoTasks
  const todosPath = `users/${uid}/toDoTasks`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "toDoTasks"), where("ownerId", "==", uid), limit(200)),
      (snap) => {
        const items: ToDoTask[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const createdDate =
            typeof d.createdDateKey === "string"
              ? d.createdDateKey
              : timestampToIso(d.createdAt);
          return {
            id: docSnap.id,
            title: String(d.title || ""),
            completed: Boolean(d.completed),
            category: String(d.category || "Work"),
            createdAt: createdDate,
            completedAt: typeof d.completedAt === "string" && d.completedAt ? d.completedAt : undefined,
          };
        });
        callbacks.onToDoTasks(items);
      },
      handleErr(OperationType.LIST, todosPath)
    )
  );

  // 5. oatsItems
  const oatsPath = `users/${uid}/oatsItems`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "oatsItems"), where("ownerId", "==", uid), limit(200)),
      (snap) => {
        const items: OatsItem[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            sourceApp: String(d.sourceApp || "Gmail"),
            title: String(d.title || ""),
            value: typeof d.value === "string" ? d.value : undefined,
            importance: d.importance === "high" || d.importance === "low" ? d.importance : "medium",
            url: typeof d.url === "string" ? d.url : undefined,
          };
        });
        callbacks.onOatsItems(items);
      },
      handleErr(OperationType.LIST, oatsPath)
    )
  );

  // 6. scheduledTasks
  const scheduledPath = `users/${uid}/scheduledTasks`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "scheduledTasks"), where("ownerId", "==", uid), limit(200)),
      (snap) => {
        const items: ScheduledTask[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            title: String(d.title || ""),
            dayIndex: typeof d.dayIndex === "number" ? d.dayIndex : 0,
            hour: typeof d.hour === "number" ? d.hour : 9,
          };
        });
        callbacks.onScheduledTasks(items);
      },
      handleErr(OperationType.LIST, scheduledPath)
    )
  );

  // 7. events
  const eventsPath = `users/${uid}/events`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "events"), where("ownerId", "==", uid), limit(200)),
      (snap) => {
        const items: FlowEvent[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            title: String(d.title || ""),
            date: String(d.date || ""),
            description: String(d.description || ""),
            evaluatedScope: String(d.evaluatedScope || "Work"),
          };
        });
        callbacks.onEvents(items);
      },
      handleErr(OperationType.LIST, eventsPath)
    )
  );

  // 8. completionDays (last 30 days)
  const completionPath = `users/${uid}/completionDays`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "completionDays"), where("ownerId", "==", uid), limit(30)),
      (snap) => {
        const history: Record<string, DailyCompletionEntry> = {};
        const knownKeys = new Set<string>();
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          knownKeys.add(docSnap.id);
          history[docSnap.id] = {
            completed: Number(d.completed || 0),
            total: Number(d.total || 0),
            deadlinesCompleted: Number(d.deadlinesCompleted || 0),
            deadlinesTotal: Number(d.deadlinesTotal || 0),
            todosCompleted: Number(d.todosCompleted || 0),
            todosTotal: Number(d.todosTotal || 0),
          };
        });
        callbacks.onCompletionDays(history, knownKeys);
      },
      handleErr(OperationType.LIST, completionPath)
    )
  );

  // 9. chatMessages
  const chatPath = `users/${uid}/chatMessages`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, "users", uid, "chatMessages"), where("ownerId", "==", uid), limit(150)),
      (snap) => {
        const appliedKeysMap: Record<string, boolean> = {};
        const msgs: ChatMessage[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            const appliedKeys = Array.isArray(d.appliedActionKeys) ? d.appliedActionKeys : [];
            appliedKeys.forEach((k) => {
              if (typeof k === "string") appliedKeysMap[k] = true;
            });
            return {
              id: docSnap.id,
              sender: (d.sender === "user" ? "user" : "bot") as "user" | "bot",
              text: String(d.text || ""),
              timestamp: typeof d.timestamp === "number" ? d.timestamp : Date.now(),
              model: typeof d.model === "string" ? d.model : undefined,
              sources: Array.isArray(d.sources) ? d.sources : undefined,
              searchQueries: Array.isArray(d.searchQueries) ? d.searchQueries : undefined,
              appliedActionKeys: appliedKeys,
            };
          })
          .sort((a, b) => a.timestamp - b.timestamp);
        callbacks.onChatMessages(msgs, appliedKeysMap);
      },
      handleErr(OperationType.LIST, chatPath)
    )
  );

  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}

function toValidDateKey(val?: string): string | undefined {
  if (!val) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return undefined;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Diffs `prevData` against `nextData` and persists only the changed documents
 * in Cloud Firestore using strict blueprint-compliant payloads.
 */
export async function syncWorkspaceDiffToFirestore(
  uid: string,
  prevData: FlowAppData,
  nextData: FlowAppData,
  knownCompletionDays: Set<string>
): Promise<void> {
  // 1. Sync user workspace doc settings if changed
  const userRef = doc(db, "users", uid);
  const prevP = prevData.personalization;
  const nextP = nextData.personalization;

  const personalizationChanged =
    prevP.archetype !== nextP.archetype ||
    prevP.welcomeMessage !== nextP.welcomeMessage ||
    prevP.primaryColor !== nextP.primaryColor ||
    prevP.themeStyle !== nextP.themeStyle ||
    prevP.aiInsight !== nextP.aiInsight ||
    prevP.personalizedQuote !== nextP.personalizedQuote ||
    prevData.isPremiumX !== nextData.isPremiumX ||
    JSON.stringify(prevP.enabledModules) !== JSON.stringify(nextP.enabledModules);

  const goalChanged = prevData.activeGoalText !== nextData.activeGoalText;

  if (personalizationChanged) {
    try {
      await updateDoc(userRef, {
        archetype: sanitizeArchetype(nextP.archetype),
        welcomeMessage: sanitizeNonEmptyStr(nextP.welcomeMessage, 400, "Welcome Back!"),
        primaryColor: sanitizeColor(nextP.primaryColor),
        themeStyle: sanitizeTheme(nextP.themeStyle),
        enabledModules: sanitizeModules(nextP.enabledModules),
        aiInsight: sanitizeStr(nextP.aiInsight, 1500),
        personalizedQuote: sanitizeStr(nextP.personalizedQuote, 500),
        isPremiumX: Boolean(nextData.isPremiumX),
        activeGoalText: sanitizeStr(nextData.activeGoalText, 500),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  } else if (goalChanged) {
    try {
      await updateDoc(userRef, {
        activeGoalText: sanitizeStr(nextData.activeGoalText, 500),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }

  // 2. Sync backlogTasks
  await syncCollectionDiff<BacklogTask>(
    uid,
    "backlogTasks",
    prevData.backlogTasks,
    nextData.backlogTasks,
    (item, id) => ({
      id,
      ownerId: uid,
      title: sanitizeNonEmptyStr(item.title, 300, "Untitled Task"),
      priority: item.priority === "high" || item.priority === "low" ? item.priority : "medium",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    (prev, next) =>
      prev.title !== next.title || prev.priority !== next.priority
        ? {
            title: sanitizeNonEmptyStr(next.title, 300, "Untitled Task"),
            priority: next.priority === "high" || next.priority === "low" ? next.priority : "medium",
            updatedAt: serverTimestamp(),
          }
        : null
  );

  // 3. Sync deadlineTasks
  await syncCollectionDiff<DeadlineTask>(
    uid,
    "deadlineTasks",
    prevData.deadlineTasks,
    nextData.deadlineTasks,
    (item, id) => {
      const dateKey = toValidDateKey(item.createdAt);
      const payload: Record<string, unknown> = {
        id,
        ownerId: uid,
        title: sanitizeNonEmptyStr(item.title, 300, "Untitled Deadline"),
        dueDate: sanitizeNonEmptyStr(item.dueDate, 100, "Soon"),
        intensity: item.intensity === "high" || item.intensity === "low" ? item.intensity : "medium",
        completed: Boolean(item.completed),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (dateKey) payload.createdDateKey = dateKey;
      if (item.completedAt) payload.completedAt = sanitizeStr(item.completedAt, 40);
      return payload;
    },
    (prev, next) => {
      if (prev.completed !== next.completed || prev.completedAt !== next.completedAt) {
        return {
          completed: Boolean(next.completed),
          completedAt: next.completed
            ? sanitizeStr(next.completedAt || new Date().toISOString(), 40)
            : deleteField(),
          updatedAt: serverTimestamp(),
        };
      }
      if (
        prev.title !== next.title ||
        prev.dueDate !== next.dueDate ||
        prev.intensity !== next.intensity
      ) {
        return {
          title: sanitizeNonEmptyStr(next.title, 300, "Untitled Deadline"),
          dueDate: sanitizeNonEmptyStr(next.dueDate, 100, "Soon"),
          intensity: next.intensity === "high" || next.intensity === "low" ? next.intensity : "medium",
          updatedAt: serverTimestamp(),
        };
      }
      return null;
    }
  );

  // 4. Sync toDoTasks
  await syncCollectionDiff<ToDoTask>(
    uid,
    "toDoTasks",
    prevData.toDoTasks,
    nextData.toDoTasks,
    (item, id) => {
      const dateKey = toValidDateKey(item.createdAt);
      const payload: Record<string, unknown> = {
        id,
        ownerId: uid,
        title: sanitizeNonEmptyStr(item.title, 300, "Untitled To-Do"),
        completed: Boolean(item.completed),
        category: sanitizeNonEmptyStr(item.category, 80, "Work"),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (dateKey) payload.createdDateKey = dateKey;
      if (item.completedAt) payload.completedAt = sanitizeStr(item.completedAt, 40);
      return payload;
    },
    (prev, next) => {
      if (prev.completed !== next.completed || prev.completedAt !== next.completedAt) {
        return {
          completed: Boolean(next.completed),
          completedAt: next.completed
            ? sanitizeStr(next.completedAt || new Date().toISOString(), 40)
            : deleteField(),
          updatedAt: serverTimestamp(),
        };
      }
      if (prev.title !== next.title || prev.category !== next.category) {
        return {
          title: sanitizeNonEmptyStr(next.title, 300, "Untitled To-Do"),
          category: sanitizeNonEmptyStr(next.category, 80, "Work"),
          updatedAt: serverTimestamp(),
        };
      }
      return null;
    }
  );

  // 5. Sync oatsItems
  await syncCollectionDiff<OatsItem>(
    uid,
    "oatsItems",
    prevData.oatsItems,
    nextData.oatsItems,
    (item, id) => {
      const payload: Record<string, unknown> = {
        id,
        ownerId: uid,
        sourceApp: sanitizeNonEmptyStr(item.sourceApp, 80, "Gmail"),
        title: sanitizeNonEmptyStr(item.title, 300, "Tracked Item"),
        importance: item.importance === "high" || item.importance === "low" ? item.importance : "medium",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (item.value) payload.value = sanitizeStr(item.value, 120);
      if (item.url) payload.url = sanitizeStr(item.url, 500);
      return payload;
    },
    (prev, next) => {
      if (
        prev.sourceApp !== next.sourceApp ||
        prev.title !== next.title ||
        prev.value !== next.value ||
        prev.importance !== next.importance ||
        prev.url !== next.url
      ) {
        return {
          sourceApp: sanitizeNonEmptyStr(next.sourceApp, 80, "Gmail"),
          title: sanitizeNonEmptyStr(next.title, 300, "Tracked Item"),
          value: next.value ? sanitizeStr(next.value, 120) : deleteField(),
          importance: next.importance === "high" || next.importance === "low" ? next.importance : "medium",
          url: next.url ? sanitizeStr(next.url, 500) : deleteField(),
          updatedAt: serverTimestamp(),
        };
      }
      return null;
    }
  );

  // 6. Sync scheduledTasks
  await syncCollectionDiff<ScheduledTask>(
    uid,
    "scheduledTasks",
    prevData.scheduledTasks,
    nextData.scheduledTasks,
    (item, id) => ({
      id,
      ownerId: uid,
      title: sanitizeNonEmptyStr(item.title, 300, "Focus Block"),
      dayIndex: Math.min(6, Math.max(0, Math.round(item.dayIndex))),
      hour: Math.min(24, Math.max(1, Math.round(item.hour))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    (prev, next) =>
      prev.title !== next.title || prev.dayIndex !== next.dayIndex || prev.hour !== next.hour
        ? {
            title: sanitizeNonEmptyStr(next.title, 300, "Focus Block"),
            dayIndex: Math.min(6, Math.max(0, Math.round(next.dayIndex))),
            hour: Math.min(24, Math.max(1, Math.round(next.hour))),
            updatedAt: serverTimestamp(),
          }
        : null
  );

  // 7. Sync events
  await syncCollectionDiff<FlowEvent>(
    uid,
    "events",
    prevData.events,
    nextData.events,
    (item, id) => ({
      id,
      ownerId: uid,
      title: sanitizeNonEmptyStr(item.title, 300, "Milestone Event"),
      date: sanitizeNonEmptyStr(item.date, 40, new Date().toISOString().slice(0, 10)),
      description: sanitizeStr(item.description, 1000),
      evaluatedScope: sanitizeNonEmptyStr(item.evaluatedScope, 80, "Work"),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    (prev, next) =>
      prev.title !== next.title ||
      prev.date !== next.date ||
      prev.description !== next.description ||
      prev.evaluatedScope !== next.evaluatedScope
        ? {
            title: sanitizeNonEmptyStr(next.title, 300, "Milestone Event"),
            date: sanitizeNonEmptyStr(next.date, 40, new Date().toISOString().slice(0, 10)),
            description: sanitizeStr(next.description, 1000),
            evaluatedScope: sanitizeNonEmptyStr(next.evaluatedScope, 80, "Work"),
            updatedAt: serverTimestamp(),
          }
        : null
  );

  // 8. Sync completionDays
  const prevHistory = prevData.completionHistory || {};
  const nextHistory = nextData.completionHistory || {};
  for (const [dateKey, entry] of Object.entries(nextHistory)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const prevEntry = prevHistory[dateKey];
    const changed =
      !prevEntry ||
      prevEntry.completed !== entry.completed ||
      prevEntry.total !== entry.total ||
      prevEntry.deadlinesCompleted !== entry.deadlinesCompleted ||
      prevEntry.deadlinesTotal !== entry.deadlinesTotal ||
      prevEntry.todosCompleted !== entry.todosCompleted ||
      prevEntry.todosTotal !== entry.todosTotal;

    if (!changed) continue;

    const dayRef = doc(db, "users", uid, "completionDays", dateKey);
    const path = `users/${uid}/completionDays/${dateKey}`;
    const statsPayload = {
      completed: Math.max(0, Math.min(10000, Math.round(entry.completed || 0))),
      total: Math.max(0, Math.min(10000, Math.round(entry.total || 0))),
      deadlinesCompleted: Math.max(0, Math.min(10000, Math.round(entry.deadlinesCompleted || 0))),
      deadlinesTotal: Math.max(0, Math.min(10000, Math.round(entry.deadlinesTotal || 0))),
      todosCompleted: Math.max(0, Math.min(10000, Math.round(entry.todosCompleted || 0))),
      todosTotal: Math.max(0, Math.min(10000, Math.round(entry.todosTotal || 0))),
    };

    try {
      if (knownCompletionDays.has(dateKey)) {
        await updateDoc(dayRef, {
          ...statsPayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingSnap = await getDoc(dayRef);
        if (existingSnap.exists()) {
          knownCompletionDays.add(dateKey);
          await updateDoc(dayRef, {
            ...statsPayload,
            updatedAt: serverTimestamp(),
          });
        } else {
          knownCompletionDays.add(dateKey);
          await setDoc(dayRef, {
            ownerId: uid,
            dateKey,
            ...statsPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

async function syncCollectionDiff<T extends { id: string }>(
  uid: string,
  collectionName: string,
  prevItems: T[],
  nextItems: T[],
  buildCreate: (item: T, cleanId: string) => Record<string, unknown>,
  buildUpdate: (prev: T, next: T) => Record<string, unknown> | null
): Promise<void> {
  const prevMap = new Map<string, T>();
  prevItems.forEach((item) => prevMap.set(sanitizeId(item.id), item));

  const nextMap = new Map<string, T>();
  nextItems.forEach((item) => nextMap.set(sanitizeId(item.id), item));

  // Deletes
  for (const [id] of prevMap) {
    if (!nextMap.has(id)) {
      const path = `users/${uid}/${collectionName}/${id}`;
      try {
        await deleteDoc(doc(db, "users", uid, collectionName, id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }
  }

  // Creates & Updates
  for (const [id, nextItem] of nextMap) {
    const prevItem = prevMap.get(id);
    const path = `users/${uid}/${collectionName}/${id}`;
    const docRef = doc(db, "users", uid, collectionName, id);

    if (!prevItem) {
      try {
        await setDoc(docRef, buildCreate(nextItem, id));
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    } else {
      const patch = buildUpdate(prevItem, nextItem);
      if (patch) {
        try {
          await updateDoc(docRef, patch);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    }
  }
}

/**
 * Saves a single AI chat message under `/users/{uid}/chatMessages/{messageId}`
 */
export async function saveChatMessageToFirestore(uid: string, message: ChatMessage): Promise<void> {
  const cleanId = sanitizeId(message.id);
  const msgRef = doc(db, "users", uid, "chatMessages", cleanId);
  const path = `users/${uid}/chatMessages/${cleanId}`;

  const payload: Record<string, unknown> = {
    id: cleanId,
    ownerId: uid,
    sender: message.sender === "user" ? "user" : "bot",
    text: sanitizeNonEmptyStr(message.text, 25000, "Message"),
    timestamp: Math.max(1, Math.round(message.timestamp || Date.now())),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (message.model) {
    payload.model = sanitizeStr(message.model, 80);
  }
  if (Array.isArray(message.sources)) {
    payload.sources = message.sources
      .filter((s) => s && typeof s.title === "string" && typeof s.url === "string")
      .slice(0, 15)
      .map((s) => ({
        title: sanitizeStr(s.title, 200),
        url: sanitizeStr(s.url, 500),
      }));
  }
  if (Array.isArray(message.searchQueries)) {
    payload.searchQueries = message.searchQueries
      .filter((q): q is string => typeof q === "string")
      .slice(0, 10)
      .map((q) => sanitizeStr(q, 200));
  }
  if (Array.isArray(message.appliedActionKeys)) {
    payload.appliedActionKeys = message.appliedActionKeys
      .filter((k): k is string => typeof k === "string")
      .slice(0, 10)
      .map((k) => sanitizeStr(k, 160));
  }

  try {
    await setDoc(msgRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates `appliedActionKeys` on an existing AI chat message in Firestore
 */
export async function updateChatMessageAppliedActions(
  uid: string,
  messageId: string,
  appliedKeys: string[]
): Promise<void> {
  const cleanId = sanitizeId(messageId);
  const msgRef = doc(db, "users", uid, "chatMessages", cleanId);
  const path = `users/${uid}/chatMessages/${cleanId}`;

  try {
    await updateDoc(msgRef, {
      appliedActionKeys: appliedKeys
        .filter((k): k is string => typeof k === "string")
        .slice(0, 10)
        .map((k) => sanitizeStr(k, 160)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Deletes all chat messages in `/users/{uid}/chatMessages`
 */
export async function clearChatHistoryInFirestore(uid: string, messageIds: string[]): Promise<void> {
  if (messageIds.length === 0) return;
  const path = `users/${uid}/chatMessages`;
  try {
    const batch = writeBatch(db);
    messageIds.forEach((id) => {
      const cleanId = sanitizeId(id);
      batch.delete(doc(db, "users", uid, "chatMessages", cleanId));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function getTodayUsageDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Increments the user's daily AI request counter under `/users/{uid}/aiUsage/{YYYY-MM-DD}`.
 */
export async function incrementDailyAiUsage(uid: string): Promise<number> {
  const dateKey = getTodayUsageDateKey();
  const usageRef = doc(db, "users", uid, "aiUsage", dateKey);
  const path = `users/${uid}/aiUsage/${dateKey}`;

  let snap;
  try {
    snap = await getDoc(usageRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (!snap.exists()) {
      await setDoc(usageRef, {
        ownerId: uid,
        dateKey,
        count: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return 1;
    } else {
      const existingCount = typeof snap.data().count === "number" ? snap.data().count : 0;
      const nextCount = Math.min(1000, existingCount + 1);
      await updateDoc(usageRef, {
        count: nextCount,
        updatedAt: serverTimestamp(),
      });
      return nextCount;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Checks whether the current user has already joined the Flow+ waitlist.
 */
export async function getUserWaitlistEmail(uid: string): Promise<string | null> {
  const cleanId = sanitizeId(uid);
  const waitlistRef = doc(db, "waitlist", cleanId);
  const path = `waitlist/${cleanId}`;
  try {
    const snap = await getDoc(waitlistRef);
    if (!snap.exists()) return null;
    const email = snap.data().email;
    return typeof email === "string" ? email : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Saves or updates a user's email in the Firestore `waitlist` collection (`/waitlist/{uid}`).
 */
export async function joinFlowPlusWaitlist(uid: string, email: string): Promise<string> {
  const cleanId = sanitizeId(uid);
  const cleanEmail = sanitizeStr(email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("Please enter a valid email address.");
  }

  const waitlistRef = doc(db, "waitlist", cleanId);
  const path = `waitlist/${cleanId}`;

  let existingSnap;
  try {
    existingSnap = await getDoc(waitlistRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (!existingSnap.exists()) {
      await setDoc(waitlistRef, {
        id: cleanId,
        ownerId: uid,
        email: cleanEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(waitlistRef, {
        email: cleanEmail,
        updatedAt: serverTimestamp(),
      });
    }
    return cleanEmail;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Safely checks whether the authenticated user has an active Flow Plus subscription
 * (`users/{uid}.isPro === true`). Returns `null` if the check fails or the state is
 * unknown so the app can safely default to the Free tier without blocking access.
 */
export async function fetchUserSubscriptionStatus(uid: string): Promise<boolean | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) {
      return false;
    }
    const data = snap.data();
    if (typeof data?.isPro === "boolean") {
      return data.isPro;
    }
    return false;
  } catch (error) {
    console.warn("Flow Plus subscription check failed; defaulting to Free tier:", error);
    return null;
  }
}
