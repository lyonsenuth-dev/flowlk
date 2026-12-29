import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Database,
  Download,
  FileJson,
  Lock,
  Search,
} from "lucide-react";
import { ChatMessage, FlowAppData } from "../types";
import { DatabaseJsonTeaserContent } from "./DatabaseTeaserModal";

interface DatabaseVaultProps {
  appData: FlowAppData;
  chatMessages: ChatMessage[];
  isPro: boolean;
  onOpenUpgrade: () => void;
}

type CollectionFilter =
  | "all"
  | "deadlines"
  | "todos"
  | "backlog"
  | "schedule"
  | "events"
  | "oats"
  | "chat";

interface DatabaseRecord {
  id: string;
  collection: string;
  title: string;
  meta: string;
}

export default function DatabaseVault({
  appData,
  chatMessages,
  isPro,
  onOpenUpgrade,
}: DatabaseVaultProps) {
  const [filter, setFilter] = useState<CollectionFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [downloaded, setDownloaded] = useState(false);
  const [viewMode, setViewMode] = useState<"records" | "json">("records");
  const [jsonFile, setJsonFile] = useState<"tasks.json" | "settings.json" | "full-backup.json">("tasks.json");

  const allRecords = useMemo<DatabaseRecord[]>(() => {
    const records: DatabaseRecord[] = [];

    if (filter === "all" || filter === "deadlines") {
      appData.deadlineTasks.forEach((d) =>
        records.push({
          id: d.id,
          collection: "deadlineTasks",
          title: d.title,
          meta: `Due: ${d.dueDate} • ${d.intensity} • ${d.completed ? "Done" : "Open"}`,
        })
      );
    }
    if (filter === "all" || filter === "todos") {
      appData.toDoTasks.forEach((t) =>
        records.push({
          id: t.id,
          collection: "toDoTasks",
          title: t.title,
          meta: `${t.category} • ${t.completed ? "Done" : "Open"}`,
        })
      );
    }
    if (filter === "all" || filter === "backlog") {
      appData.backlogTasks.forEach((b) =>
        records.push({
          id: b.id,
          collection: "backlogTasks",
          title: b.title,
          meta: `Priority: ${b.priority}`,
        })
      );
    }
    if (filter === "all" || filter === "schedule") {
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      appData.scheduledTasks.forEach((s) =>
        records.push({
          id: s.id,
          collection: "scheduledTasks",
          title: s.title,
          meta: `${days[s.dayIndex] || "Day"} at ${s.hour}:00`,
        })
      );
    }
    if (filter === "all" || filter === "events") {
      appData.events.forEach((ev) =>
        records.push({
          id: ev.id,
          collection: "events",
          title: ev.title,
          meta: `${ev.date} • ${ev.evaluatedScope}`,
        })
      );
    }
    if (filter === "all" || filter === "oats") {
      appData.oatsItems.forEach((o) =>
        records.push({
          id: o.id,
          collection: "oatsItems",
          title: o.title,
          meta: `${o.sourceApp} • ${o.importance}`,
        })
      );
    }
    if (filter === "all" || filter === "chat") {
      chatMessages.forEach((m) =>
        records.push({
          id: m.id,
          collection: "chatMessages",
          title: m.text.slice(0, 90) + (m.text.length > 90 ? "..." : ""),
          meta: `${m.sender.toUpperCase()} • ${new Date(m.timestamp).toLocaleString()}`,
        })
      );
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.collection.toLowerCase().includes(q) ||
        r.meta.toLowerCase().includes(q)
    );
  }, [appData, chatMessages, filter, searchQuery]);

  const totalRecordCount =
    appData.deadlineTasks.length +
    appData.toDoTasks.length +
    appData.backlogTasks.length +
    appData.scheduledTasks.length +
    appData.events.length +
    appData.oatsItems.length +
    chatMessages.length;

  const handleDownloadJson = () => {
    if (!isPro) return;
    const backup = {
      exportedAt: new Date().toISOString(),
      accountEmail: appData.accountEmail,
      personalization: appData.personalization,
      activeGoalText: appData.activeGoalText,
      collections: {
        deadlineTasks: appData.deadlineTasks,
        toDoTasks: appData.toDoTasks,
        backlogTasks: appData.backlogTasks,
        scheduledTasks: appData.scheduledTasks,
        events: appData.events,
        oatsItems: appData.oatsItems,
        completionHistory: appData.completionHistory || {},
        chatMessages,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flow-database-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  if (!isPro) {
    return (
      <div id="database-vault-locked" className="max-w-2xl mx-auto animate-fade-in">
        <div className="bg-zinc-950/80 border border-white/10 rounded-3xl p-6 sm:p-8 relative overflow-hidden">
          <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-32 bg-violet-600/15 blur-3xl pointer-events-none" />
          <div className="relative z-10">
            <DatabaseJsonTeaserContent onUpgrade={onOpenUpgrade} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="database-vault-unlocked" className="space-y-6 animate-fade-in text-white">
      <div className="bg-zinc-950/70 border border-emerald-500/20 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-300 shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-black tracking-tight">
                Cloud Database Vault
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <CheckCircle2 className="w-3 h-3" /> Flow Plus Unlocked
              </span>
            </div>
            <p className="text-[11px] text-white/55">
              Live view of all {totalRecordCount} records stored in Cloud Firestore under your account.
            </p>
          </div>
        </div>

        <button
          id="database-export-json-btn"
          type="button"
          onClick={handleDownloadJson}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-zinc-950 font-black text-xs uppercase tracking-wider transition-all cursor-pointer shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{downloaded ? "Backup Downloaded!" : "Export Full JSON"}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-zinc-950 border border-white/10 p-1 gap-1">
          <button
            type="button"
            onClick={() => setViewMode("records")}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              viewMode === "records"
                ? "bg-violet-600 text-white"
                : "text-white/55 hover:text-white"
            }`}
          >
            Records Explorer
          </button>
          <button
            id="database-json-viewer-tab"
            type="button"
            onClick={() => setViewMode("json")}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === "json"
                ? "bg-violet-600 text-white"
                : "text-white/55 hover:text-white"
            }`}
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>JSON Viewer</span>
          </button>
        </div>

        {viewMode === "json" && (
          <div className="flex flex-wrap gap-1.5">
            {(["tasks.json", "settings.json", "full-backup.json"] as const).map((file) => (
              <button
                key={file}
                type="button"
                onClick={() => setJsonFile(file)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                  jsonFile === file
                    ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
                    : "bg-zinc-950 text-white/55 border-white/10 hover:text-white"
                }`}
              >
                {file}
              </button>
            ))}
          </div>
        )}
      </div>

      {viewMode === "json" ? (
        <div className="bg-zinc-950/90 border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-white/60">
            <span>{jsonFile}</span>
            <span className="text-emerald-300">Live Firestore Snapshot</span>
          </div>
          <pre className="p-4 text-[11px] font-mono text-emerald-200/90 leading-relaxed max-h-[420px] overflow-auto">
            {JSON.stringify(
              jsonFile === "tasks.json"
                ? {
                    deadlineTasks: appData.deadlineTasks,
                    toDoTasks: appData.toDoTasks,
                    backlogTasks: appData.backlogTasks,
                    scheduledTasks: appData.scheduledTasks,
                    events: appData.events,
                  }
                : jsonFile === "settings.json"
                ? {
                    accountEmail: appData.accountEmail,
                    activeGoalText: appData.activeGoalText,
                    isPremiumX: appData.isPremiumX,
                    personalization: appData.personalization,
                  }
                : {
                    exportedAt: new Date().toISOString(),
                    accountEmail: appData.accountEmail,
                    personalization: appData.personalization,
                    activeGoalText: appData.activeGoalText,
                    collections: {
                      deadlineTasks: appData.deadlineTasks,
                      toDoTasks: appData.toDoTasks,
                      backlogTasks: appData.backlogTasks,
                      scheduledTasks: appData.scheduledTasks,
                      events: appData.events,
                      oatsItems: appData.oatsItems,
                      completionHistory: appData.completionHistory || {},
                      chatMessages,
                    },
                  },
              null,
              2
            )}
          </pre>
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "deadlines", label: "Deadlines" },
                  { id: "todos", label: "To-Dos" },
                  { id: "backlog", label: "Backlog" },
                  { id: "schedule", label: "Schedule" },
                  { id: "events", label: "Events" },
                  { id: "oats", label: "OATS" },
                  { id: "chat", label: "AI Chat" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                    filter === tab.id
                      ? "bg-violet-600 text-white border-violet-400"
                      : "bg-zinc-950 text-white/60 border-white/10 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter database records..."
                className="w-full bg-zinc-950 border border-white/10 focus:border-violet-500 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div className="bg-zinc-950/70 border border-white/10 rounded-2xl overflow-hidden">
            {allRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-white/45">
                No matching records found in this collection.
              </div>
            ) : (
              <div className="divide-y divide-white/5 max-h-[420px] overflow-y-auto">
                {allRecords.map((rec) => (
                  <div
                    key={`${rec.collection}-${rec.id}`}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 font-mono text-[10px] font-bold shrink-0">
                          {rec.collection}
                        </span>
                        <p className="text-xs font-bold text-white truncate">{rec.title}</p>
                      </div>
                      <p className="text-[11px] text-white/50 mt-0.5">{rec.meta}</p>
                    </div>
                    <span className="text-[10px] font-mono text-white/30 shrink-0">
                      {rec.id}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
