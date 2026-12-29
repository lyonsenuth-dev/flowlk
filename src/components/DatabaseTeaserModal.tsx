import { useState } from "react";
import { Crown, Database, FileJson, Lock, X } from "lucide-react";

const SAMPLE_TASKS_JSON = `{
  "exportedAt": "2026-12-27T14:30:00.000Z",
  "collection": "tasks",
  "deadlineTasks": [
    {
      "id": "dl-101",
      "title": "Complete Physics exam prep",
      "dueDate": "2026-12-30",
      "intensity": "high",
      "completed": false
    },
    {
      "id": "dl-102",
      "title": "Revise Displacement Reactions",
      "dueDate": "2026-12-28",
      "intensity": "medium",
      "completed": true
    }
  ],
  "backlogTasks": [
    { "id": "b-204", "title": "Build TP-Connect prototype", "priority": "high" }
  ]
}`;

const SAMPLE_SETTINGS_JSON = `{
  "account": "synced-workspace",
  "personalization": {
    "archetype": "x_premium",
    "themeStyle": "luxury-slate",
    "primaryColor": "#a78bfa",
    "enabledModules": ["oats", "deadlines", "todos", "scheduling", "events"]
  },
  "plan": {
    "tier": "flow_plus",
    "backupSchedule": "realtime-firestore"
  }
}`;

export function DatabaseJsonTeaserContent({
  onUpgrade,
  onClose,
}: {
  onUpgrade: () => void;
  onClose?: () => void;
}) {
  const [activeFile, setActiveFile] = useState<"tasks.json" | "settings.json">("tasks.json");

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center relative shrink-0">
            <Database className="w-5 h-5 text-violet-300" />
            <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-900 border border-amber-400/50 flex items-center justify-center">
              <Lock className="w-2.5 h-2.5 text-amber-300" />
            </span>
          </div>
          <div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[9px] font-black uppercase tracking-wider">
              <Lock className="w-2.5 h-2.5" />
              <span>Flow Plus Vault</span>
            </span>
            <h3 className="text-base font-black tracking-tight text-white mt-0.5">
              Cloud Database Preview
            </h3>
          </div>
        </div>

        {onClose && (
          <button
            id="db-teaser-close-btn"
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer"
            aria-label="Close preview"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <p className="text-xs text-white/75 leading-relaxed">
        Upgrade to Flow Plus to search, inspect, and export full JSON backups of your synced workspace.
      </p>

      {/* Blurred JSON Backup Preview */}
      <div className="rounded-2xl border border-white/10 bg-zinc-950 overflow-hidden relative">
        <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-zinc-900/80">
          <div className="flex items-center gap-1.5">
            {(["tasks.json", "settings.json"] as const).map((file) => (
              <button
                key={file}
                type="button"
                onClick={() => setActiveFile(file)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeFile === file
                    ? "bg-violet-600/30 text-violet-200 border border-violet-500/40"
                    : "text-white/45 hover:text-white/80"
                }`}
              >
                <FileJson className="w-3 h-3" />
                <span>{file}</span>
              </button>
            ))}
          </div>
          <span className="text-[9px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
            <Lock className="w-2.5 h-2.5" /> Locked Preview
          </span>
        </div>

        <div className="relative">
          <pre className="p-4 text-[11px] font-mono text-emerald-300/90 leading-relaxed overflow-hidden blur-[4px] select-none pointer-events-none">
            {activeFile === "tasks.json" ? SAMPLE_TASKS_JSON : SAMPLE_SETTINGS_JSON}
          </pre>
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/35 to-transparent flex flex-col items-center justify-center p-4 text-center">
            <div className="px-3.5 py-2 rounded-xl bg-zinc-900/95 border border-amber-500/35 flex items-center gap-2 shadow-xl">
              <Lock className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-[11px] font-bold text-white">
                {activeFile} backup preview locked
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
        <button
          id="db-teaser-upgrade-btn"
          type="button"
          onClick={onUpgrade}
          className="flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white font-black text-xs uppercase tracking-wider shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
        >
          <Crown className="w-4 h-4" />
          <span>Upgrade to Flow Plus</span>
        </button>

        {onClose && (
          <button
            id="db-teaser-not-now-btn"
            type="button"
            onClick={onClose}
            className="py-3 px-5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white font-bold text-xs transition-all cursor-pointer"
          >
            Not now
          </button>
        )}
      </div>
    </div>
  );
}

interface DatabaseTeaserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpgrade: () => void;
}

export default function DatabaseTeaserModal({
  isOpen,
  onClose,
  onUpgrade,
}: DatabaseTeaserModalProps) {
  if (!isOpen) return null;

  return (
    <div
      id="database-teaser-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Cloud Database Vault preview"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        id="database-teaser-modal-card"
        className="w-full max-w-lg bg-zinc-900 border border-white/10 rounded-3xl p-6 sm:p-7 text-white shadow-2xl relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute -top-20 -right-20 w-52 h-52 rounded-full bg-violet-600/15 blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <DatabaseJsonTeaserContent onUpgrade={onUpgrade} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
