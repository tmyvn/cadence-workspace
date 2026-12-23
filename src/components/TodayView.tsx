import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Flag,
  GripVertical,
  Inbox,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExternalCalendarEvent,
  FocusSession,
  GoogleCalendarConnection,
  Project,
  Task,
  TaskStatus,
} from '../types';
import {
  addMinutesToTime,
  formatDurationSeconds,
  formatFullDate,
  formatShortDate,
  formatTimeDisplay,
  getTodayKey,
  isOverdueDate,
  pad2,
  timeToMinutes,
  toLocalDateKey,
} from '../utils/dates';
import { ModalShell, PriorityBadge, ProjectDot, StatusPill } from './ui';

interface TodayViewProps {
  projects: Project[];
  tasks: Task[];
  focusSessions: FocusSession[];
  googleCalendar: GoogleCalendarConnection;
  oauthConfigured?: boolean;
  externalEvents: ExternalCalendarEvent[];
  onQuickCreateTodayTask: (title: string, projectId: string | null) => void;
  onCaptureInboxTask: (title: string) => void;
  onProcessInboxTask: (
    taskId: string,
    projectId: string | null,
    scheduleForToday?: boolean
  ) => void;
  onMoveTaskStatus: (taskId: string, status: TaskStatus) => void;
  onTimeBlockTaskToday: (taskId: string, startTimeHHMM: string) => void;
  onClearTaskTimeBlock: (taskId: string) => void;
  onOpenTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onConnectGoogleOAuth?: () => void;
  onEnableDemoCalendar: () => void;
  onOpenFullCalendar: () => void;
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => i); // 00:00 -> 23:00
const HOUR_HEIGHT = 52; // px per hour (total 1248px scrollable)

export function TodayView({
  projects,
  tasks,
  focusSessions,
  googleCalendar,
  oauthConfigured,
  externalEvents,
  onQuickCreateTodayTask,
  onCaptureInboxTask,
  onProcessInboxTask,
  onMoveTaskStatus,
  onTimeBlockTaskToday,
  onClearTaskTimeBlock,
  onOpenTask,
  onDeleteTask,
  onStartFocus,
  onConnectGoogleOAuth,
  onEnableDemoCalendar,
  onOpenFullCalendar,
}: TodayViewProps) {
  const today = getTodayKey();
  const [newTitle, setNewTitle] = useState('');
  const [newProjectId, setNewProjectId] = useState<string>('');
  const [inboxTitle, setInboxTitle] = useState('');
  const [selectedProjectByInbox, setSelectedProjectByInbox] = useState<
    Record<string, string>
  >({});
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dropSlotTime, setDropSlotTime] = useState<string | null>(null);
  const [showScheduled, setShowScheduled] = useState<boolean>(false);
  const [selectedExternal, setSelectedExternal] =
    useState<ExternalCalendarEvent | null>(null);
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll 24h calendar to ~07:00 on initial mount so daytime hours are immediately in view
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7 * HOUR_HEIGHT;
    }
  }, []);

  // Keep current-time line live
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const id = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'active'),
    [projects]
  );

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  const calendarMap = useMemo(() => {
    const map = new Map<string, { color: string; summary: string }>();
    googleCalendar.calendars.forEach((c) => map.set(c.id, c));
    return map;
  }, [googleCalendar.calendars]);

  const isCalendarConnected =
    googleCalendar.status === 'connected' ||
    googleCalendar.status === 'demo_connected';

  const selectedCalendarIds = useMemo(
    () =>
      new Set(
        googleCalendar.calendars.filter((c) => c.selected).map((c) => c.id)
      ),
    [googleCalendar.calendars]
  );

  const {
    overdueTasks,
    todayTasks,
    scheduledTodayTasks,
    doneTodayTasks,
    inboxTasks,
    timedTodayTasks,
    todayDeadlines,
    todayExternalTimed,
    todayExternalAllDay,
  } = useMemo(() => {
    const nonInbox = tasks.filter((t) => !t.inInbox && t.status !== 'archived');
    const isTimeBlockedToday = (t: Task) =>
      t.scheduledDate === today && Boolean(t.scheduledStartTime);

    const overdue = nonInbox.filter(
      (t) =>
        t.status !== 'done' &&
        !isTimeBlockedToday(t) &&
        isOverdueDate(t.dueDate, t.status)
    );
    const overdueIds = new Set(overdue.map((t) => t.id));

    // Tasks already dragged/dropped onto Today's 24h calendar move to the quieter Scheduled toggle
    const scheduledToday = nonInbox
      .filter((t) => t.status !== 'done' && isTimeBlockedToday(t))
      .sort((a, b) =>
        (a.scheduledStartTime || '').localeCompare(b.scheduledStartTime || '')
      );

    // Remaining unscheduled tasks on the table for Today
    const forToday = nonInbox.filter(
      (t) =>
        t.status !== 'done' &&
        !isTimeBlockedToday(t) &&
        !overdueIds.has(t.id) &&
        (t.scheduledDate === today ||
          t.dueDate === today ||
          t.status === 'in_progress')
    );

    const doneToday = nonInbox.filter(
      (t) =>
        t.status === 'done' &&
        t.completedAt &&
        toLocalDateKey(new Date(t.completedAt)) === today
    );
    const inbox = tasks.filter((t) => t.inInbox && t.status !== 'archived');

    const timed = nonInbox.filter((t) => isTimeBlockedToday(t));
    const deadlines = nonInbox.filter(
      (t) => t.dueDate === today && !isTimeBlockedToday(t)
    );

    const extToday = isCalendarConnected
      ? externalEvents.filter(
          (ev) =>
            ev.source === 'google_external' &&
            ev.date === today &&
            selectedCalendarIds.has(ev.calendarId)
        )
      : [];

    return {
      overdueTasks: overdue,
      todayTasks: forToday,
      scheduledTodayTasks: scheduledToday,
      doneTodayTasks: doneToday,
      inboxTasks: inbox,
      timedTodayTasks: timed,
      todayDeadlines: deadlines,
      todayExternalTimed: extToday.filter((e) => !e.isAllDay && Boolean(e.startTime)),
      todayExternalAllDay: extToday.filter((e) => e.isAllDay || !e.startTime),
    };
  }, [tasks, today, isCalendarConnected, externalEvents, selectedCalendarIds]);

  const focusTodaySeconds = useMemo(() => {
    return focusSessions
      .filter(
        (s) =>
          s.sessionType === 'focus' &&
          s.status !== 'cancelled' &&
          toLocalDateKey(new Date(s.startedAt)) === today
      )
      .reduce((acc, s) => acc + s.actualDuration, 0);
  }, [focusSessions, today]);

  function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onQuickCreateTodayTask(trimmed, newProjectId || null);
    setNewTitle('');
  }

  function handleInboxCapture(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = inboxTitle.trim();
    if (!trimmed) return;
    onCaptureInboxTask(trimmed);
    setInboxTitle('');
  }

  function handleDragStart(e: React.DragEvent, taskId: string) {
    setDraggingTaskId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDragEnd() {
    setDraggingTaskId(null);
    setDropSlotTime(null);
  }

  function handleDropOnSlot(e: React.DragEvent, slotHHMM: string) {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData('text/plain') || draggingTaskId;
    if (droppedId) {
      onTimeBlockTaskToday(droppedId, slotHHMM);
    }
    setDraggingTaskId(null);
    setDropSlotTime(null);
  }

  function topPxForTime(timeHHMM: string): number {
    return (timeToMinutes(timeHHMM) / 60) * HOUR_HEIGHT;
  }

  function heightPxForDuration(minutes: number): number {
    return Math.max(26, (minutes / 60) * HOUR_HEIGHT);
  }

  function renderTaskRow(task: Task) {
    const project = task.projectId ? projectMap.get(task.projectId) : undefined;
    const isDone = task.status === 'done';
    const overdue = isOverdueDate(task.dueDate, task.status);

    return (
      <div
        key={task.id}
        draggable={!isDone}
        onDragStart={(e) => handleDragStart(e, task.id)}
        onDragEnd={handleDragEnd}
        className={`group flex items-center justify-between gap-2.5 px-3.5 py-2.5 hover:bg-stone-50/80 dark:hover:bg-stone-800/40 transition-colors ${
          draggingTaskId === task.id ? 'opacity-50' : ''
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {!isDone && (
            <GripVertical
              className="w-3.5 h-3.5 text-stone-300 dark:text-stone-700 mt-1 shrink-0 cursor-grab opacity-60 group-hover:opacity-100"
              aria-hidden="true"
            />
          )}
          <button
            type="button"
            onClick={() => onMoveTaskStatus(task.id, isDone ? 'todo' : 'done')}
            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              isDone
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'border-stone-300 dark:border-stone-600 hover:border-stone-600'
            }`}
            aria-label={
              isDone ? `Mark ${task.title} To Do` : `Mark ${task.title} Done`
            }
          >
            {isDone && <Check className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => onOpenTask(task)}
            className="text-left min-w-0 flex-1"
          >
            <div
              className={`text-sm font-medium truncate ${
                isDone
                  ? 'line-through text-stone-400 dark:text-stone-500'
                  : 'text-stone-900 dark:text-stone-100'
              }`}
            >
              {task.title}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              {project && (
                <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400">
                  <ProjectDot color={project.color} size="xs" />
                  {project.name}
                </span>
              )}
              <StatusPill status={task.status} />
              <PriorityBadge priority={task.priority} />
              {task.scheduledDate === today && task.scheduledStartTime && (
                <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium tabular-nums">
                  <Clock className="w-3 h-3" />
                  {formatTimeDisplay(task.scheduledStartTime)}
                </span>
              )}
              {task.dueDate && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                    overdue
                      ? 'text-rose-600 dark:text-rose-400 font-medium'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  Due {formatShortDate(task.dueDate)}
                </span>
              )}
            </div>
          </button>
        </div>

        {!isDone && (
          <button
            type="button"
            onClick={() => onStartFocus(task)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 dark:text-indigo-300 dark:bg-indigo-950/60 dark:hover:bg-indigo-950 shrink-0"
          >
            <Play className="w-3 h-3" />
            Focus
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
      {/* LEFT COLUMN: Today Tasks + Integrated Inbox Panel Below */}
      <div className="space-y-6 min-w-0">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              Today
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {formatFullDate(today)}
            </p>
          </div>

          <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-stone-400" />
            Focused today:{' '}
            <strong className="text-stone-800 dark:text-stone-200">
              {formatDurationSeconds(focusTodaySeconds)}
            </strong>
          </div>
        </div>

        {/* Quick add for Today */}
        <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add a task for today..."
            className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
          />
          {activeProjects.length > 0 && (
            <select
              value={newProjectId}
              onChange={(e) => setNewProjectId(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200"
            >
              <option value="">No project</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>

        {/* Overdue section */}
        {overdueTasks.length > 0 && (
          <section className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-stone-900 overflow-hidden">
            <div className="px-4 py-2.5 bg-rose-50/70 dark:bg-rose-950/30 border-b border-rose-200/80 dark:border-rose-900/50 text-xs font-semibold text-rose-700 dark:text-rose-300">
              Overdue ({overdueTasks.length})
            </div>
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {overdueTasks.map(renderTaskRow)}
            </div>
          </section>
        )}

        {/* Today's remaining unscheduled tasks */}
        <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
          <div className="px-4 py-2.5 bg-stone-50/80 dark:bg-stone-950/40 border-b border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">
              Today’s tasks ({todayTasks.length})
            </span>
            {todayTasks.length > 0 && (
              <span className="text-[11px] text-stone-400 hidden sm:inline">
                Drag onto the 24h schedule →
              </span>
            )}
          </div>
          {todayTasks.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-stone-400">
              {scheduledTodayTasks.length > 0
                ? 'Everything on your list for today is time-blocked on the schedule.'
                : 'Your Today list is clear. Add a task above, flick one up from Inbox below, or pick from Projects.'}
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {todayTasks.map(renderTaskRow)}
            </div>
          )}
        </section>

        {/* Quieter collapsible Scheduled toggle for tasks already placed on Today's 24h calendar */}
        {scheduledTodayTasks.length > 0 && (
          <section className="rounded-xl border border-stone-200/70 dark:border-stone-800/70 bg-stone-50/50 dark:bg-stone-900/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowScheduled((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-stone-100/60 dark:hover:bg-stone-800/40 transition-colors"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
                {showScheduled ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>Scheduled</span>
                <span className="text-[11px] tabular-nums text-stone-400">
                  ({scheduledTodayTasks.length})
                </span>
              </span>
              <span className="text-[11px] text-stone-400">
                On Today’s 24h timeline
              </span>
            </button>

            {showScheduled && (
              <div className="border-t border-stone-200/70 dark:border-stone-800/70 divide-y divide-stone-100 dark:divide-stone-800/70 opacity-85">
                {scheduledTodayTasks.map(renderTaskRow)}
              </div>
            )}
          </section>
        )}

        {/* Completed today */}
        {doneTodayTasks.length > 0 && (
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
            <div className="px-4 py-2.5 bg-stone-50/60 dark:bg-stone-950/30 border-b border-stone-200/80 dark:border-stone-800 text-xs font-semibold text-stone-500 dark:text-stone-400">
              Completed today ({doneTodayTasks.length})
            </div>
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {doneTodayTasks.map(renderTaskRow)}
            </div>
          </section>
        )}

        {/* INTEGRATED INBOX PANEL BELOW TODAY */}
        <section
          id="today-inbox-panel"
          className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden"
        >
          <div className="px-4 py-3 bg-stone-50/80 dark:bg-stone-950/40 border-b border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Inbox className="w-4 h-4 text-stone-500 dark:text-stone-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                Inbox
              </h2>
              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-400 tabular-nums">
                {inboxTasks.length}
              </span>
            </div>
            <span className="text-[11px] text-stone-400">
              Capture & flick to a project or Today’s schedule
            </span>
          </div>

          {/* Quick Inbox capture bar */}
          <form
            onSubmit={handleInboxCapture}
            className="p-3 border-b border-stone-100 dark:border-stone-800/80 flex gap-2"
          >
            <input
              type="text"
              value={inboxTitle}
              onChange={(e) => setInboxTitle(e.target.value)}
              placeholder="Quick capture to Inbox..."
              className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-950 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Capture
            </button>
          </form>

          {/* Inbox items */}
          {inboxTasks.length === 0 ? (
            <div className="py-7 px-4 text-center text-xs text-stone-400">
              Inbox clear — capture loose thoughts here anytime and sort them when ready.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {inboxTasks.map((task) => {
                const chosenProject =
                  selectedProjectByInbox[task.id] ?? (activeProjects[0]?.id || '');
                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    onDragEnd={handleDragEnd}
                    className={`group px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-stone-50/80 dark:hover:bg-stone-800/40 ${
                      draggingTaskId === task.id ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <GripVertical
                        className="w-3.5 h-3.5 text-stone-300 dark:text-stone-700 shrink-0 cursor-grab opacity-60 group-hover:opacity-100"
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={() => onOpenTask(task)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-sm text-stone-800 dark:text-stone-200 truncate">
                          {task.title}
                        </div>
                        {task.notes && (
                          <div className="text-[11px] text-stone-400 truncate">
                            {task.notes}
                          </div>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-5 sm:pl-0">
                      {activeProjects.length > 0 && (
                        <select
                          value={chosenProject}
                          onChange={(e) =>
                            setSelectedProjectByInbox((prev) => ({
                              ...prev,
                              [task.id]: e.target.value,
                            }))
                          }
                          aria-label="Choose project"
                          className="px-2 py-1 text-[11px] rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-200 max-w-[140px]"
                        >
                          <option value="">No project</option>
                          {activeProjects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onProcessInboxTask(task.id, chosenProject || null, true)
                        }
                        className="px-2 py-1 rounded-md text-[11px] font-medium border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                        title="Move into Today's task list"
                      >
                        Today
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onProcessInboxTask(task.id, chosenProject || null, false)
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90"
                        title="Move to project To Do column"
                      >
                        To Do
                        <ArrowRight className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task)}
                        className="p-1 rounded-md text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Delete item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* RIGHT COLUMN: Today 24-Hour Scrollable Calendar for Time-Blocking */}
      <aside className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden lg:sticky lg:top-20 flex flex-col">
        {/* Panel Header */}
        <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-950/40 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-stone-500 dark:text-stone-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                Today’s 24h Schedule
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenFullCalendar}
              className="text-[11px] font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 underline underline-offset-2"
            >
              Full calendar
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-stone-400 truncate">
              {googleCalendar.timeZone} · Drag tasks here to time-block
            </span>
            {isCalendarConnected ? (
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-medium text-[10px]">
                {googleCalendar.mode === 'demo' ? 'GCal Demo' : 'GCal Live'}
              </span>
            ) : oauthConfigured && onConnectGoogleOAuth ? (
              <button
                type="button"
                onClick={onConnectGoogleOAuth}
                className="shrink-0 text-stone-700 dark:text-stone-200 hover:text-stone-900 dark:hover:text-white underline underline-offset-2 font-medium"
              >
                Connect GCal
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnableDemoCalendar}
                className="shrink-0 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 underline underline-offset-2"
                title="Preview Google Calendar meetings in Demo Mode"
              >
                Preview GCal
              </button>
            )}
          </div>
        </div>

        {/* All-day commitments & deadlines band */}
        {(todayExternalAllDay.length > 0 || todayDeadlines.length > 0) && (
          <div className="px-3 py-2 border-b border-stone-200 dark:border-stone-800 bg-stone-50/40 dark:bg-stone-950/20 space-y-1">
            {todayExternalAllDay.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setSelectedExternal(ev)}
                className="w-full text-left px-2 py-1 rounded text-[11px] bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200 truncate"
              >
                All day: {ev.title}
              </button>
            ))}
            {todayDeadlines.map((t) => (
              <button
                key={`tdl-${t.id}`}
                type="button"
                onClick={() => onOpenTask(t)}
                className="w-full text-left px-2 py-1 rounded border border-dashed border-stone-300 dark:border-stone-700 text-[11px] text-stone-600 dark:text-stone-300 flex items-center gap-1.5 truncate"
              >
                <Flag className="w-3 h-3 shrink-0" />
                <span className="truncate">Due today: {t.title}</span>
              </button>
            ))}
          </div>
        )}

        {/* Scrollable 24-Hour Time Grid (00:00 -> 23:59) */}
        <div
          ref={scrollContainerRef}
          className="overflow-y-auto max-h-[540px] lg:max-h-[calc(100vh-215px)] relative select-none"
        >
          <div
            className="grid relative"
            style={{
              gridTemplateColumns: '48px 1fr',
              height: `${24 * HOUR_HEIGHT}px`,
            }}
          >
            {/* Hour labels gutter */}
            <div className="border-r border-stone-200/80 dark:border-stone-800 bg-stone-50/40 dark:bg-stone-950/30">
              {HOURS_24.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${HOUR_HEIGHT}px` }}
                  className="pr-1.5 pt-1 text-right text-[10px] text-stone-400 tabular-nums border-b border-stone-100 dark:border-stone-800/50"
                >
                  {`${pad2(hour)}:00`}
                </div>
              ))}
            </div>

            {/* 24-hour slot canvas (48 half-hour drop targets) */}
            <div className="relative">
              {HOURS_24.map((hour) => {
                const slot00 = `${pad2(hour)}:00`;
                const slot30 = `${pad2(hour)}:30`;
                return (
                  <div
                    key={`h-${hour}`}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="border-b border-stone-100 dark:border-stone-800/60 flex flex-col"
                  >
                    {[slot00, slot30].map((slot) => {
                      const isOver = dropSlotTime === slot;
                      return (
                        <div
                          key={slot}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dropSlotTime !== slot) setDropSlotTime(slot);
                          }}
                          onDragLeave={() => {
                            if (dropSlotTime === slot) setDropSlotTime(null);
                          }}
                          onDrop={(e) => handleDropOnSlot(e, slot)}
                          className={`flex-1 transition-colors relative ${
                            isOver
                              ? 'bg-indigo-100/70 dark:bg-indigo-950/60 ring-1 ring-inset ring-indigo-400'
                              : ''
                          }`}
                        >
                          {isOver && (
                            <span className="absolute right-2 top-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300 tabular-nums">
                              Drop at {slot}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Current time line */}
              <div
                style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
                className="absolute left-0 right-0 flex items-center pointer-events-none z-30"
              >
                <span className="w-2 h-2 rounded-full bg-rose-500 -ml-1" />
                <div className="flex-1 h-px bg-rose-500/70" />
              </div>

              {/* External Google Calendar events for Today */}
              {todayExternalTimed.map((ev) => {
                const cal = calendarMap.get(ev.calendarId);
                const startMins = timeToMinutes(ev.startTime!);
                const endMins = ev.endTime
                  ? timeToMinutes(ev.endTime)
                  : startMins + 45;
                const duration = Math.max(25, endMins - startMins);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedExternal(ev)}
                    style={{
                      top: `${topPxForTime(ev.startTime!)}px`,
                      height: `${heightPxForDuration(duration)}px`,
                      borderLeftColor: cal?.color || '#3B82F6',
                    }}
                    className="absolute left-1.5 right-1.5 px-2.5 py-1 rounded-md bg-blue-50/95 dark:bg-blue-950/60 border-l-[3px] text-left overflow-hidden hover:brightness-95 z-10"
                  >
                    <div className="text-[11px] font-medium text-blue-950 dark:text-blue-100 truncate">
                      {ev.title}
                    </div>
                    <div className="text-[10px] text-blue-700/80 dark:text-blue-300/80 tabular-nums">
                      {formatTimeDisplay(ev.startTime!)}
                      {ev.endTime ? ` – ${formatTimeDisplay(ev.endTime)}` : ''}
                    </div>
                  </button>
                );
              })}

              {/* Time-blocked Application Tasks for Today */}
              {timedTodayTasks.map((task) => {
                const proj = task.projectId
                  ? projectMap.get(task.projectId)
                  : undefined;
                const duration = task.estimatedDuration || 60;
                const endTime = addMinutesToTime(task.scheduledStartTime!, duration);
                const isDone = task.status === 'done';

                return (
                  <div
                    key={task.id}
                    draggable={!isDone}
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onOpenTask(task)}
                    style={{
                      top: `${topPxForTime(task.scheduledStartTime!)}px`,
                      height: `${heightPxForDuration(duration)}px`,
                    }}
                    className={`group absolute left-2 right-2 px-2.5 py-1 rounded-lg border bg-white dark:bg-stone-900 shadow-xs cursor-pointer overflow-hidden z-20 flex flex-col justify-between transition-colors ${
                      isDone
                        ? 'border-stone-200 dark:border-stone-800 opacity-60'
                        : 'border-stone-300 dark:border-stone-700 hover:border-indigo-400 dark:hover:border-indigo-500'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {proj && <ProjectDot color={proj.color} size="xs" />}
                        <span
                          className={`text-[11px] font-medium truncate ${
                            isDone
                              ? 'line-through text-stone-400'
                              : 'text-stone-900 dark:text-stone-100'
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => onStartFocus(task)}
                            className="p-0.5 rounded text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60"
                            title="Start Focus session"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onClearTaskTimeBlock(task.id)}
                          className="p-0.5 rounded text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Remove from time block (keeps task)"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                      <span>
                        {formatTimeDisplay(task.scheduledStartTime!)} –{' '}
                        {formatTimeDisplay(endTime)}
                      </span>
                      {task.googleEventId && (
                        <span className="text-blue-600 dark:text-blue-400 font-medium">
                          {task.calendarSyncStatus === 'needs_update'
                            ? 'Update Cal'
                            : 'Synced'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* External Event Quick View Modal */}
      <ModalShell
        open={Boolean(selectedExternal)}
        onClose={() => setSelectedExternal(null)}
        title={selectedExternal?.title || 'Calendar event'}
        subtitle="External Google Calendar commitment"
        maxWidth="max-w-md"
      >
        {selectedExternal && (
          <div className="space-y-3 text-xs text-stone-600 dark:text-stone-300">
            <div>
              {selectedExternal.isAllDay
                ? 'All day'
                : `${formatTimeDisplay(selectedExternal.startTime!)}${
                    selectedExternal.endTime
                      ? ` – ${formatTimeDisplay(selectedExternal.endTime)}`
                      : ''
                  }`}
            </div>
            {selectedExternal.location && (
              <div className="text-stone-500 dark:text-stone-400">
                Location: {selectedExternal.location}
              </div>
            )}
            {selectedExternal.description && (
              <p className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800">
                {selectedExternal.description}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedExternal(null)}
                className="px-3 py-1.5 rounded-lg bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
