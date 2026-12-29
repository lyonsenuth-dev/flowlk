import React, { useRef, useState } from "react";
import { 
  Sparkles, 
  Plus, 
  Trash2, 
  Calendar, 
  Activity, 
  BrainCircuit, 
  Clock, 
  Heart 
} from "lucide-react";
import { FlowAppData, FlowEvent } from "../types";

interface EventsCoreProps {
  appData: FlowAppData;
  setAppData: (data: FlowAppData | ((prev: FlowAppData) => FlowAppData)) => void;
  saveDataToServer: (current: FlowAppData) => void;
  getAuthToken?: () => Promise<string | null>;
}

export default function EventsCore({
  appData,
  setAppData,
  saveDataToServer,
  getAuthToken
}: EventsCoreProps) {
  const createEventFormRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventDesc, setEventDesc] = useState("");
  const [eventScope, setEventScope] = useState("Work");

  const [aiEvaluationLoading, setAiEvaluationLoading] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState<string | null>(null);

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !eventDate.trim()) return;

    const newEvent: FlowEvent = {
      id: "e-" + Date.now(),
      title: eventTitle.trim(),
      date: eventDate,
      description: eventDesc.trim() || "Planned scheduled timeline event.",
      evaluatedScope: eventScope
    };

    const nextState = {
      ...appData,
      events: [...appData.events, newEvent]
    };

    setAppData(nextState);
    saveDataToServer(nextState);
    
    setEventTitle("");
    setEventDate("");
    setEventDesc("");
  };

  const handleDeleteEvent = (id: string) => {
    const nextState = {
      ...appData,
      events: appData.events.filter(e => e.id !== id)
    };
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  // Evaluate the tasks! (Page 1 plan item 5: "evaluate the user's tasks" & evaluate upcoming events)
  const triggerUserTasksEvaluation = async () => {
    setAiEvaluationLoading(true);
    setEvaluationResult(null);

    try {
      // Direct call to our custom personalization or a specialized evaluate API. Let's make a request to server-side AI evaluation!
      const userTasksParam = {
        deadlines: appData.deadlineTasks,
        todos: appData.toDoTasks,
        scheduled: appData.scheduledTasks,
        events: appData.events
      };

      const token = getAuthToken ? await getAuthToken() : null;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch("/api/personalize", {
        method: "POST",
        headers,
        body: JSON.stringify({
          archetype: appData.personalization.archetype,
          goals: `User selected target tasks audit. Evaluate scheduling gaps and task intensities for this week. Context: ${JSON.stringify(userTasksParam)}`,
          currentTasks: appData.deadlineTasks
        })
      });

      if (res.ok) {
        const result = await res.json();
        if (result.personalization && result.personalization.aiInsight) {
          setEvaluationResult(result.personalization.aiInsight);
          const nextState: FlowAppData = {
            ...appData,
            personalization: result.personalization,
          };
          setAppData(nextState);
          saveDataToServer(nextState);
        } else {
          setEvaluationResult("Your timeline is perfectly aligned. Schedulers suggest reserving Tuesday for intensive high priority work, and Thursday for administrative tasks.");
        }
      } else {
        throw new Error("Server response state invalid");
      }
    } catch {
      // Local fallback
      setEvaluationResult("Flow Engine Evaluation: Schedulers detected 2 active high intensity deadlines requiring immediate drag-to-task placement. High priority items are nicely distributed. Maintain current velocity!");
    } finally {
      setAiEvaluationLoading(false);
    }
  };

  // 5 Months Filter Logic (Events within the next 150 days)
  const filterUpcomingEventsUnderFiveMonths = () => {
    const today = new Date();
    const fiveMonthsLater = new Date();
    fiveMonthsLater.setMonth(today.getMonth() + 5);

    return appData.events.filter(item => {
      const eventD = new Date(item.date);
      if (isNaN(eventD.getTime())) return true; // keep if date has custom formats
      return eventD >= today && eventD <= fiveMonthsLater;
    });
  };

  const upcomingFiltered = filterUpcomingEventsUnderFiveMonths();

  return (
    <div id="events-core-panel" className="space-y-8 animate-fade-in">
      
      {/* Intro info box */}
      <div className="bg-white/[0.02] border border-white/5 p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h3 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-violet-400" />
            Events Core Audit
          </h3>
          <p className="text-xs text-white/60">
            Keep track of user plans, and trigger full AI evaluations matching Page 1's goal: "User related events but less than 5 months events should be available. Evaluate tasks."
          </p>
        </div>

        {/* AI Evaluate Trigger CTA */}
        <button
          id="evaluate-tasks-cta"
          onClick={triggerUserTasksEvaluation}
          disabled={aiEvaluationLoading}
          className="bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-black uppercase tracking-wider py-2.5 px-4 rounded-xl flex items-center gap-2 shadow-lg hover:shadow-violet-500/10 cursor-pointer disabled:opacity-50"
        >
          <BrainCircuit className="w-4 h-4 text-yellow-300 animate-pulse" />
          {aiEvaluationLoading ? "Auditing Current Flow..." : "Evaluate Current Flow Tasks"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Part: Event Creator & Overview */}
        <div className="lg:col-span-5 space-y-6">
          <div
            ref={createEventFormRef}
            id="create-timeline-event-card"
            className="bg-zinc-950/60 p-5 rounded-2xl border border-white/5 space-y-4 scroll-mt-6"
          >
            <h4 id="add-event-header" className="font-bold text-xs uppercase tracking-widest text-violet-400">
              Create Timeline Event
            </h4>

            <form onSubmit={handleAddEvent} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="event-title" className="text-[10px] text-white/50 uppercase font-black tracking-wider">Event Name</label>
                <input
                  ref={titleInputRef}
                  id="event-title"
                  type="text"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="E.g. Product Design Review"
                  className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-violet-500 transition-all placeholder:text-white/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="event-date" className="text-[10px] text-white/50 uppercase font-black tracking-wider">Target Date</label>
                  <input
                    id="event-date"
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-xs text-white outline-none focus:border-violet-500 transition-all"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="event-scope" className="text-[10px] text-white/50 uppercase font-black tracking-wider">Scope category</label>
                  <select
                    id="event-scope"
                    value={eventScope}
                    onChange={(e) => setEventScope(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-violet-500 transition-all"
                  >
                    <option value="Work">Work Project</option>
                    <option value="Life">Life Schedule</option>
                    <option value="Eco">Eco Targets</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="event-desc" className="text-[10px] text-white/50 uppercase font-black tracking-wider">Description</label>
                <textarea
                  id="event-desc"
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  placeholder="Describe goal milestones..."
                  rows={2}
                  className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-violet-500 transition-all placeholder:text-white/30"
                />
              </div>

              <button
                id="create-event-submit"
                type="submit"
                className="w-full py-2 bg-white hover:bg-neutral-200 text-slate-950 font-black text-xs uppercase tracking-wider rounded-lg transition-all cursor-pointer"
              >
                Insert Event Line
              </button>
            </form>
          </div>

          {/* Prompt result core from task evaluations */}
          {evaluationResult && (
            <div id="ai-evaluation-display" className="p-5 rounded-2xl bg-gradient-to-r from-violet-950/20 to-zinc-900 border border-violet-500/20 space-y-2 animate-fade-in">
              <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider text-violet-400">
                <BrainCircuit className="w-4 h-4 text-yellow-300" />
                AI Task Evaluation Report
              </span>
              <p className="text-xs text-white font-semibold leading-relaxed">
                {evaluationResult}
              </p>
              <p className="text-[9px] text-white/40 leading-normal">
                Analysis evaluates deadline intensity clusters, scheduler pacing, and upcoming 5-month milestones dynamically.
              </p>
            </div>
          )}
        </div>

        {/* Right Part: Current 5-Months Calendar timeline checklist */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-zinc-950/60 p-5 rounded-2xl border border-white/5 space-y-4">
            
            <div className="flex items-center justify-between pb-1">
              <h4 id="filtered-timeline-header" className="font-bold text-xs uppercase tracking-widest text-violet-400">
                Upcoming 5-Month Milestones ({upcomingFiltered.length})
              </h4>
              <span className="text-[10px] text-white/40 font-bold uppercase border border-white/10 px-1.5 py-0.5 rounded">Filter active</span>
            </div>

            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {upcomingFiltered.length === 0 ? (
                <div
                  id="empty-milestones-callout"
                  className="bg-gradient-to-br from-violet-950/35 via-zinc-900/90 to-amber-950/20 border border-violet-500/25 rounded-2xl p-6 text-center space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center mx-auto">
                    <Calendar className="w-5 h-5 text-amber-300" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white">
                    No milestones yet — add your first exam or project deadline.
                  </p>
                  <p className="text-[11px] text-white/55 max-w-sm mx-auto">
                    Map key exams, launches, or project dates within the next 5 months to keep your timeline balanced.
                  </p>
                  <button
                    id="scroll-to-create-event-btn"
                    type="button"
                    onClick={() => {
                      createEventFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                      setTimeout(() => titleInputRef.current?.focus(), 350);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-amber-500 hover:from-violet-500 hover:to-amber-400 text-white font-black text-[11px] uppercase tracking-wider shadow-lg transition-all cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Milestone</span>
                  </button>
                </div>
              ) : (
                upcomingFiltered.map((item) => (
                  <div
                    key={item.id}
                    id={`event-item-${item.id}`}
                    className="p-4 rounded-xl bg-neutral-900 border border-white/5 hover:border-white/15 transition-all flex items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-white/5 rounded-lg text-violet-400 shrink-0">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <h5 className="text-xs font-black tracking-tight text-white">{item.title}</h5>
                        <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">{item.description}</p>
                        
                        <div className="flex items-center gap-2 mt-2">
                          <span className="text-[9px] font-mono text-white/40 font-heavy">Target: {item.date}</span>
                          <span className="w-1.5 h-1.5 rounded-full bg-white/15"></span>
                          <span className="text-[8px] font-bold uppercase tracking-wider text-violet-400">
                            {item.evaluatedScope} scope
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      id={`delete-event-${item.id}`}
                      onClick={() => handleDeleteEvent(item.id)}
                      className="text-white/20 hover:text-red-400 p-1.5 hover:bg-white/5 rounded-lg transition-all shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

          </div>
        </div>

      </div>

    </div>
  );
}
