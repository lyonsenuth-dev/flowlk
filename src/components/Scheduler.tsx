import React, { useState } from "react";
import { 
  CalendarDays, 
  Clock, 
  Trash2, 
  Move, 
  CheckCircle, 
  AlertCircle,
  HelpCircle,
  Sparkles
} from "lucide-react";
import { FlowAppData, BacklogTask, ScheduledTask } from "../types";

const BACKLOG_STARTER_TEMPLATES: {
  title: string;
  priority: "high" | "medium" | "low";
  meta: string;
}[] = [
  {
    title: "Complete Physics exam prep",
    priority: "high",
    meta: "High intensity • Due in 3 days",
  },
  {
    title: "Revise Displacement Reactions",
    priority: "medium",
    meta: "Medium intensity • Due tomorrow",
  },
  {
    title: "Build TP-Connect prototype",
    priority: "high",
    meta: "High intensity • Work Project",
  },
];

interface SchedulerProps {
  appData: FlowAppData;
  setAppData: (data: FlowAppData | ((prev: FlowAppData) => FlowAppData)) => void;
  saveDataToServer: (current: FlowAppData) => void;
}

const DAYS_OF_WEEK = [
  { index: 0, label: "Monday", short: "Mon", curve: "~~~" },
  { index: 1, label: "Tuesday", short: "Tue", curve: "~~" },
  { index: 2, label: "Wednesday", short: "Wed", curve: "~~~" },
  { index: 3, label: "Thursday", short: "Thu", curve: "~" },
  { index: 4, label: "Friday", short: "Fri", curve: "~~" },
  { index: 5, label: "Saturday", short: "Sat", curve: "~~~" },
  { index: 6, label: "Sunday", short: "Sun", curve: "~~" },
];

const HOURS_RANGE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

export default function Scheduler({
  appData,
  setAppData,
  saveDataToServer
}: SchedulerProps) {
  
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  
  // Local task creator for backlog
  const [backlogInput, setBacklogInput] = useState("");
  const [priorityInput, setPriorityInput] = useState<'high' | 'medium' | 'low'>("medium");

  const addBacklogTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!backlogInput.trim()) return;

    const newTask: BacklogTask = {
      id: "b-" + Date.now(),
      title: backlogInput.trim(),
      priority: priorityInput
    };

    const nextState = {
      ...appData,
      backlogTasks: [...appData.backlogTasks, newTask]
    };
    
    setAppData(nextState);
    saveDataToServer(nextState);
    setBacklogInput("");
  };

  const removeBacklogTask = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextState = {
      ...appData,
      backlogTasks: appData.backlogTasks.filter(t => t.id !== id)
    };
    setAppData(nextState);
    saveDataToServer(nextState);
  };

  // Drag and Drop Logic
  const handleDragStart = (id: string, e: React.DragEvent) => {
    setDraggedTaskId(id);
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // crucial to allow drop
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (dayIndex: number, hour: number, e: React.DragEvent) => {
    e.preventDefault();
    const targetId = draggedTaskId || e.dataTransfer.getData("text/plain");
    if (!targetId) return;

    // Find the task in backlog
    const task = appData.backlogTasks.find(t => t.id === targetId);
    if (!task) return;

    // Check if slot already has a task for this day & hour
    const alreadyExists = appData.scheduledTasks.some(
      s => s.dayIndex === dayIndex && s.hour === hour
    );
    if (alreadyExists) return alert("This hour slot is already reserved. Try another hour slot.");

    // Add to scheduled, remove from backlog (or keep in backlog, let's copy/move it based on classic Drag-to-Task logic)
    const newScheduledTask: ScheduledTask = {
      id: "s-" + Date.now(),
      title: task.title,
      dayIndex,
      hour
    };

    const nextState = {
      ...appData,
      // We can keep it in backlog but mark it or remove it. Let's remove to signify 'assigned'
      backlogTasks: appData.backlogTasks.filter(t => t.id !== targetId),
      scheduledTasks: [...appData.scheduledTasks, newScheduledTask]
    };

    setAppData(nextState);
    saveDataToServer(nextState);
    setDraggedTaskId(null);
  };

  const deleteScheduledTask = (id: string) => {
    // Re-add to backlog for convenience!
    const targetScheduled = appData.scheduledTasks.find(s => s.id === id);
    let nextBacklog = [...appData.backlogTasks];
    
    if (targetScheduled) {
      nextBacklog.push({
        id: "b-" + Date.now(),
        title: targetScheduled.title,
        priority: "medium"
      });
    }

    const nextState = {
      ...appData,
      scheduledTasks: appData.scheduledTasks.filter(s => s.id !== id),
      backlogTasks: nextBacklog
    };

    setAppData(nextState);
    saveDataToServer(nextState);
  };

  // Filter schedules for active day index
  const activeDayLabel = DAYS_OF_WEEK.find(d => d.index === selectedDay)?.label || "Monday";

  return (
    <div id="scheduler-panel" className="space-y-8 animate-fade-in">
      
      {/* Intro Header */}
      <div className="bg-white/[0.02] border border-white/5 p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-violet-400" />
            Drag-to-Task Scheduling
          </h3>
          <p className="text-xs text-white/60">
            Organize backlogged items by dragging them directly into the calendar layout, synchronized across devices.
          </p>
        </div>
        
        {/* Quick reminder help */}
        <div className="flex items-center gap-2 text-[11px] text-white/50 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5 self-start">
          <HelpCircle className="w-4 h-4 text-violet-400 shrink-0" />
          <span>Hold items on left and drop into correct day boxes.</span>
        </div>
      </div>

      {/* Main Drag-to-Task Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        
        {/* Draggable Task Backlog (Left list on Page 4) */}
        <div className="xl:col-span-4 space-y-6">
          <div className="bg-zinc-950/60 p-5 rounded-2xl border border-white/5 space-y-4">
            <h4 id="backlog-header" className="font-bold text-xs uppercase tracking-widest text-violet-400 flex items-center justify-between">
              <span>Task Backlog</span>
              <span className="text-[10px] lowercase text-white/40">{appData.backlogTasks.length} backlog items</span>
            </h4>

            {/* Backlog input Form */}
            <form onSubmit={addBacklogTask} className="grid grid-cols-1 gap-2 bg-white/[0.02] p-3 rounded-xl border border-white/5">
              <input
                id="scheduler-backlog-input"
                type="text"
                value={backlogInput}
                onChange={(e) => setBacklogInput(e.target.value)}
                placeholder="E.g. History Assignment..."
                className="bg-black/40 border border-white/10 hover:border-white/20 focus:border-violet-500 rounded-lg text-xs px-3 py-2 outline-none text-white transition-all placeholder:text-white/30"
              />
              
              <div className="flex items-center justify-between gap-2 mt-1">
                <div id="priority-options" className="flex items-center gap-1.5">
                  <span className="text-[10px] text-white/40 font-bold uppercase mr-1">Intensity:</span>
                  {(["high", "medium", "low"] as const).map((prio) => (
                    <button
                      key={prio}
                      id={`prio-btn-${prio}`}
                      type="button"
                      onClick={() => setPriorityInput(prio)}
                      className={`text-[9px] capitalize px-2 py-1 rounded font-bold transition-all ${
                        priorityInput === prio
                          ? prio === "high"
                            ? "bg-red-500/10 text-red-400 border border-red-500/30"
                            : prio === "medium"
                            ? "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                            : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                          : "text-white/40 bg-transparent hover:text-white"
                      }`}
                    >
                      {prio}
                    </button>
                  ))}
                </div>

                <button
                  id="add-backlog-submit"
                  type="submit"
                  className="bg-white hover:bg-neutral-200 text-slate-950 font-black text-[11px] px-3 py-1 rounded-lg uppercase transition-all my-0 cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>

            {/* Starter Templates shown below input when Task Backlog is empty */}
            {appData.backlogTasks.length === 0 && (
              <div id="backlog-starter-templates" className="space-y-2 pt-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-300/90 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>Quick-Add Starter Templates</span>
                </p>
                <div className="space-y-1.5">
                  {BACKLOG_STARTER_TEMPLATES.map((tpl, idx) => (
                    <button
                      key={tpl.title}
                      id={`backlog-template-${idx}`}
                      type="button"
                      onClick={() => {
                        setBacklogInput(tpl.title);
                        setPriorityInput(tpl.priority);
                        const inputEl = document.getElementById("scheduler-backlog-input") as HTMLInputElement | null;
                        inputEl?.focus();
                      }}
                      className="w-full text-left p-3 rounded-xl bg-gradient-to-r from-violet-950/35 to-zinc-900/90 border border-violet-500/20 hover:border-amber-400/45 transition-all cursor-pointer group active:scale-[0.99]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-white group-hover:text-amber-200 transition-colors">
                          {tpl.title}
                        </p>
                        <span
                          className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                            tpl.priority === "high"
                              ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              : "bg-violet-500/15 text-violet-300 border border-violet-500/30"
                          }`}
                        >
                          {tpl.priority}
                        </span>
                      </div>
                      <p className="text-[10px] text-white/50 mt-1">
                        {tpl.meta} &middot; Click to pre-fill, then press CREATE
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* List of Draggable Items */}
            <div id="backlog-draggable-list" className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {appData.backlogTasks.length === 0 ? (
                <div className="text-center py-6 opacity-45 text-xs text-white/60">
                  <p>All backlog items mapped!</p>
                  <p className="text-[10px] mt-1">Pick a starter template or type your own above.</p>
                </div>
              ) : (
                appData.backlogTasks.map((task) => (
                  <div
                    key={task.id}
                    id={`backlog-item-${task.id}`}
                    draggable
                    onDragStart={(e) => handleDragStart(task.id, e)}
                    className="group bg-white/[0.04] p-3 rounded-xl border border-white/5 hover:border-white/20 active:scale-95 transition-all duration-250 cursor-grab flex items-center justify-between gap-3 "
                  >
                    <div className="flex items-center gap-2">
                      <Move className="w-3.5 h-3.5 text-white/30 group-hover:text-white/70" />
                      <div>
                        <p className="text-xs font-bold text-white transition-all">{task.title}</p>
                        <span className={`text-[9px] font-black uppercase tracking-wider ${
                          task.priority === "high" ? "text-red-400" : task.priority === "medium" ? "text-amber-400" : "text-emerald-400"
                        }`}>
                          {task.priority} intensity
                        </span>
                      </div>
                    </div>
                    
                    <button
                      id={`delete-backlog-${task.id}`}
                      onClick={(e) => removeBacklogTask(task.id, e)}
                      className="text-white/30 hover:text-red-400 p-1.5 hover:bg-white/5 rounded-lg transition-all"
                      title="Delete Backlog Task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Scheduling Interactive Matrix Grid (Right on Page 4) */}
        <div className="xl:col-span-8 space-y-6">
          <div className="bg-zinc-950/60 p-3.5 sm:p-5 rounded-2xl border border-white/5 space-y-4">
            
            <div className="flex items-center justify-between">
              <h4 id="calendar-view-header" className="font-bold text-xs uppercase tracking-widest text-violet-400">
                Weekly Flow Grid
              </h4>
              <span className="text-[10px] opacity-40 hidden sm:inline">Drag backlog items directly into cells</span>
              <span className="text-[10px] opacity-40 sm:hidden">Select a day below to plan</span>
            </div>

            {/* Mobile Day Selector Tabs */}
            <div className="md:hidden flex items-center gap-1 overflow-x-auto pb-2.5 border-b border-white/5 mt-0.5">
              {DAYS_OF_WEEK.map((day) => {
                const isSelected = selectedDay === day.index;
                return (
                  <button
                    key={day.index}
                    id={`mobile-day-grid-tab-${day.index}`}
                    type="button"
                    onClick={() => setSelectedDay(day.index)}
                    className={`py-1.5 px-3 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 transition-all ${
                      isSelected 
                        ? "bg-violet-600 text-white" 
                        : "bg-white/5 text-white/50 border border-white/5"
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>

            <div className="w-full">
              {/* Day Columns curves header */}
              {/* Desktop version */}
              <div className="hidden md:grid grid-cols-8 gap-2 border-b border-white/5 pb-2">
                <div className="text-right text-[10px] uppercase font-bold tracking-widest text-white/30 flex items-center justify-end pr-2">Hour</div>
                {DAYS_OF_WEEK.map((day) => (
                  <div key={day.index} className="text-center">
                    <p className="text-xs font-black text-white">{day.short}</p>
                    {/* Sketch classic curve indicator */}
                    <span className="text-[10px] text-violet-400 opacity-55 select-none font-mono tracking-widest">{day.curve}</span>
                  </div>
                ))}
              </div>
              
              {/* Mobile version */}
              <div className="md:hidden grid grid-cols-[65px_1fr] gap-2 border-b border-white/5 pb-2">
                <div className="text-[9px] uppercase font-black tracking-widest text-white/30 flex items-center">Hour</div>
                <div className="text-center">
                  <p className="text-xs font-black text-white">
                    {DAYS_OF_WEEK.find(d => d.index === selectedDay)?.label}
                  </p>
                  <span className="text-[10px] text-violet-400 opacity-50 select-none font-mono tracking-widest">
                    {DAYS_OF_WEEK.find(d => d.index === selectedDay)?.curve}
                  </span>
                </div>
              </div>

              {/* Grid representation for specific hours */}
              <div className="max-h-[320px] overflow-y-auto space-y-1.5 mt-2 pr-1">
                {[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22].map((hour) => {
                  const amPm = hour >= 12 ? (hour === 12 ? "12 PM" : `${hour - 12} PM`) : `${hour} AM`;
                  return (
                    <React.Fragment key={hour}>
                      
                      {/* Desktop Grid Layout Row */}
                      <div className="hidden md:grid grid-cols-8 gap-2 items-center">
                        {/* Hour label */}
                        <div className="text-right pr-2 text-[10px] font-mono font-bold text-white/40">{amPm}</div>
                        
                        {/* Day cells for this hour */}
                        {DAYS_OF_WEEK.map((day) => {
                          const schedTask = appData.scheduledTasks.find(
                            s => s.dayIndex === day.index && s.hour === hour
                          );

                          return (
                            <div
                              key={day.index}
                              id={`grid-cell-desktop-${day.index}-${hour}`}
                              onDragOver={handleDragOver}
                              onDrop={(e) => handleDrop(day.index, hour, e)}
                              className={`min-h-[50px] p-1.5 rounded-xl border text-center transition-all flex flex-col justify-center items-center relative ${
                                schedTask 
                                  ? "bg-violet-950/40 border-violet-500/20 shadow-md group"
                                  : "bg-white/[0.01] border-white/5 hover:bg-white/5 hover:border-violet-500/20"
                              }`}
                            >
                              {schedTask ? (
                                <div className="w-full text-center px-1">
                                  <p className="text-[9px] font-bold text-white truncate text-center leading-tight">
                                    {schedTask.title}
                                  </p>
                                  <button
                                    id={`delete-sched-desktop-${schedTask.id}`}
                                    onClick={() => deleteScheduledTask(schedTask.id)}
                                    className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 text-white/40 hover:text-red-400 transition-opacity p-0.5 hover:bg-white/10 rounded"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[8px] text-white/10 group-hover:text-white/30 select-none">+</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Mobile Grid Layout Row (Single selected day only!) */}
                      <div className="md:hidden grid grid-cols-[65px_1fr] gap-2 items-center">
                        <div className="text-left text-[10px] font-mono font-bold text-white/45">{amPm}</div>
                        {(() => {
                          const schedTask = appData.scheduledTasks.find(
                            s => s.dayIndex === selectedDay && s.hour === hour
                          );
                          return (
                            <div
                              id={`grid-cell-mobile-${selectedDay}-${hour}`}
                              onDragOver={handleDragOver}
                              onDrop={(e) => handleDrop(selectedDay, hour, e)}
                              className={`min-h-[50px] p-2 rounded-xl border text-center transition-all flex flex-col justify-center items-center relative ${
                                schedTask 
                                  ? "bg-violet-950/40 border-violet-500/20 shadow-md"
                                  : "bg-white/[0.01] border-white/5 hover:bg-white/5 hover:border-violet-500/20"
                              }`}
                            >
                              {schedTask ? (
                                <div className="w-full text-left flex items-center justify-between gap-1 pl-1">
                                  <p className="text-xs font-bold text-white leading-tight truncate pr-1">
                                    {schedTask.title}
                                  </p>
                                  <button
                                    id={`delete-sched-mobile-${schedTask.id}`}
                                    onClick={() => deleteScheduledTask(schedTask.id)}
                                    className="hover:text-red-400 text-white/40 p-1 rounded-lg bg-zinc-900/60 transition-all shrink-0"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[9px] text-white/10 select-none">+</span>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                    </React.Fragment>
                  );
                })}
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Hourly Schedule Timeline (Page 4 Bottom part, triggered on tapping a specific day) */}
      <div className="bg-zinc-950/60 p-6 rounded-2xl border border-white/5 space-y-6">
        
        {/* Click on the day subtitle plan */}
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-white/5 pb-4">
          <div>
            <h4 id="timeline-breakdown-header" className="font-bold text-xs uppercase tracking-widest text-[#a78bfa] flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              Day-by-Day Agenda Breakdown
            </h4>
            <p className="text-xs text-white/50">Tapping a specific day calendar tab switches the hourly breakdown list below.</p>
          </div>
          
          {/* Day selection triggers matching the classic Click on the day */}
          <div id="click-on-day-chips" className="flex flex-wrap items-center gap-1.5 mt-3 md:mt-0">
            {DAYS_OF_WEEK.map((day) => (
              <button
                key={day.index}
                id={`day-select-btn-${day.index}`}
                onClick={() => setSelectedDay(day.index)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold tracking-wide border cursor-pointer transition-all ${
                  selectedDay === day.index
                    ? "bg-violet-600 border-violet-500 text-white font-heavy"
                    : "bg-white/5 border-white/5 text-white/50 hover:text-white"
                }`}
              >
                {day.label}
              </button>
            ))}
          </div>
        </div>

        {/* 24-Hour list representing sketch page 4 bottom layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {[
            { display: "1:00 AM", keyNum: 1 },
            { display: "2:00 AM", keyNum: 2 },
            { display: "3:00 AM", keyNum: 3 },
            { display: "4:00 AM", keyNum: 4 },
            { display: "5:00 AM", keyNum: 5 },
            { display: "6:00 AM", keyNum: 6 },
            { display: "9:00 AM", keyNum: 9 },
            { display: "10:00 AM", keyNum: 10 },
            { display: "11:00 AM", keyNum: 11 },
            { display: "12:00 PM", keyNum: 12 },
            { display: "1:00 PM", keyNum: 13 },
            { display: "2:00 PM", keyNum: 14 },
            { display: "3:00 PM", keyNum: 15 },
            { display: "4:00 PM", keyNum: 16 },
            { display: "5:00 PM", keyNum: 17 },
            { display: "6:00 PM", keyNum: 18 },
          ].map((hourItem) => {
            const activeScheduled = appData.scheduledTasks.find(
              s => s.dayIndex === selectedDay && s.hour === hourItem.keyNum
            );

            return (
              <div
                key={hourItem.keyNum}
                id={`timeline-slot-${selectedDay}-${hourItem.keyNum}`}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                  activeScheduled
                    ? "bg-violet-950/40 border-violet-500/30 text-white shadow-sm"
                    : "bg-white/[0.02] border-white/5 text-white/40"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold">{hourItem.display}</span>
                  <div className="w-px h-6 bg-white/10" />
                  <p className={`text-xs font-semibold ${activeScheduled ? 'text-white' : 'text-white/30 italic'}`}>
                    {activeScheduled ? activeScheduled.title : "Unscheduled slot"}
                  </p>
                </div>

                {activeScheduled && (
                  <button
                    id={`delete-timeline-${activeScheduled.id}`}
                    onClick={() => deleteScheduledTask(activeScheduled.id)}
                    className="text-white/30 hover:text-red-400 p-1 hover:bg-white/10 rounded transition-all"
                    title="Remove Task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
