import React, { useEffect, useState } from 'react';
import {
  Archive,
  Calendar,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  GoogleCalendarConnection,
  Project,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types';
import { getTodayKey } from '../utils/dates';
import { ModalShell, STATUS_LABELS } from './ui';

interface TaskDetailModalProps {
  task: Task | null;
  projects: Project[];
  googleCalendar: GoogleCalendarConnection;
  onClose: () => void;
  onSave: (taskId: string, patch: Partial<Task>) => void;
  onRequestDeleteOrArchive: (task: Task, action: 'delete' | 'archive') => void;
  onStartFocus: (task: Task) => void;
  onSyncToCalendar: (task: Task, calendarId: string) => void;
  onUpdateCalendarEvent: (task: Task) => void;
  onUnlinkCalendarEvent: (task: Task, deleteExternalEvent: boolean) => void;
  onEnableCalendarWriteScope: () => void;
  onOpenCalendarConnect: () => void;
}

export function TaskDetailModal({
  task,
  projects,
  googleCalendar,
  onClose,
  onSave,
  onRequestDeleteOrArchive,
  onStartFocus,
  onSyncToCalendar,
  onUpdateCalendarEvent,
  onUnlinkCalendarEvent,
  onEnableCalendarWriteScope,
  onOpenCalendarConnect,
}: TaskDetailModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [projectId, setProjectId] = useState<string>('');
  const [inInbox, setInInbox] = useState(false);
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('none');
  const [plannedStartDate, setPlannedStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledStartTime, setScheduledStartTime] = useState('');
  const [estimatedDuration, setEstimatedDuration] = useState<string>('60');
  const [targetCalendarId, setTargetCalendarId] = useState<string>('');

  const writableCalendars = googleCalendar.calendars.filter(
    (c) => c.accessRole === 'owner' || c.accessRole === 'writer'
  );

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setNotes(task.notes || '');
    setProjectId(task.projectId || '');
    setInInbox(task.inInbox);
    setStatus(task.status);
    setPriority(task.priority);
    setPlannedStartDate(task.plannedStartDate || '');
    setDueDate(task.dueDate || '');
    setScheduledDate(task.scheduledDate || '');
    setScheduledStartTime(task.scheduledStartTime || '');
    setEstimatedDuration(task.estimatedDuration ? String(task.estimatedDuration) : '');
    setTargetCalendarId(
      task.googleCalendarId ||
        writableCalendars[0]?.id ||
        googleCalendar.calendars[0]?.id ||
        ''
    );
  }, [task?.id, task?.calendarSyncStatus, task?.googleEventId, googleCalendar.status]);

  if (!task) return null;

  const isCalendarConnected =
    googleCalendar.status === 'connected' || googleCalendar.status === 'demo_connected';
  const hasLinkedEvent = Boolean(task.googleEventId && task.googleCalendarId);

  function buildPatch(): Partial<Task> {
    const parsedDuration = estimatedDuration ? parseInt(estimatedDuration, 10) : undefined;
    return {
      title: title.trim() || task!.title,
      notes: notes.trim(),
      projectId: projectId || null,
      inInbox: projectId ? false : inInbox,
      status,
      priority,
      plannedStartDate: plannedStartDate || undefined,
      dueDate: dueDate || undefined,
      scheduledDate: scheduledDate || undefined,
      scheduledStartTime: scheduledStartTime || undefined,
      estimatedDuration:
        parsedDuration && !Number.isNaN(parsedDuration) && parsedDuration > 0
          ? parsedDuration
          : undefined,
    };
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSave(task!.id, buildPatch());
    onClose();
  }

  function handleSyncNow() {
    const patch = buildPatch();
    const effectiveDate = patch.scheduledDate || patch.dueDate || getTodayKey();
    const finalPatch: Partial<Task> = {
      ...patch,
      scheduledDate: patch.scheduledDate || effectiveDate,
    };
    if (!patch.scheduledDate) setScheduledDate(effectiveDate);
    onSave(task!.id, finalPatch);
    const updatedTask: Task = { ...task!, ...finalPatch };
    const chosenCal = targetCalendarId || writableCalendars[0]?.id;
    if (chosenCal) {
      onSyncToCalendar(updatedTask, chosenCal);
    }
  }

  function handleUpdateLinked() {
    const patch = buildPatch();
    onSave(task!.id, patch);
    onUpdateCalendarEvent({ ...task!, ...patch });
  }

  const syncedCalendarName = googleCalendar.calendars.find(
    (c) => c.id === task.googleCalendarId
  )?.summary;

  return (
    <ModalShell
      open={Boolean(task)}
      onClose={onClose}
      title="Task details"
      subtitle={task.inInbox ? 'Captured in Inbox' : 'Synced across Board, Timeline, Calendar & Focus Mode'}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Title */}
        <div>
          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-400"
          />
        </div>

        {/* Project / Status / Priority */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
              Project
            </label>
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                if (e.target.value) setInInbox(false);
              }}
              className="w-full px-2.5 py-2 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
            >
              <option value="">No project</option>
              {projects
                .filter((p) => p.status !== 'archived' || p.id === projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="w-full px-2.5 py-2 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
            >
              {(['todo', 'in_progress', 'done', 'archived'] as TaskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full px-2.5 py-2 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
            >
              <option value="none">None</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>

        {/* Dates & Scheduling */}
        <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
              Timeline & Scheduling
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Deadlines vs working sessions stay distinct
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Planned start date <span className="text-stone-400">(Timeline bar)</span>
              </label>
              <input
                type="date"
                value={plannedStartDate}
                onChange={(e) => setPlannedStartDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Due date <span className="text-stone-400">(Deadline / milestone)</span>
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-stone-200/70 dark:border-stone-800/80">
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Scheduled work date
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Start time <span className="text-stone-400">(opt.)</span>
              </label>
              <input
                type="time"
                value={scheduledStartTime}
                onChange={(e) => setScheduledStartTime(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Duration (min)
              </label>
              <input
                type="number"
                min={5}
                max={480}
                step={5}
                placeholder="e.g. 60"
                value={estimatedDuration}
                onChange={(e) => setEstimatedDuration(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              />
            </div>
          </div>
        </div>

        {/* Google Calendar explicit Task-to-Calendar section */}
        <div className="p-3.5 rounded-lg border border-stone-200 dark:border-stone-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300">
              <Calendar className="w-3.5 h-3.5" />
              <span>Google Calendar</span>
              {googleCalendar.mode === 'demo' && isCalendarConnected && (
                <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-medium">
                  Demo Mode
                </span>
              )}
            </div>
            {hasLinkedEvent && (
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                  task.calendarSyncStatus === 'needs_update'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                }`}
              >
                {task.calendarSyncStatus === 'needs_update' ? 'Changes pending sync' : 'Synced'}
              </span>
            )}
          </div>

          {!isCalendarConnected ? (
            <div className="flex items-center justify-between gap-3 text-xs text-stone-500 dark:text-stone-400">
              <span>
                Google Calendar is not connected. Tasks are never synced automatically.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCalendarConnect();
                }}
                className="shrink-0 text-stone-900 dark:text-stone-100 underline underline-offset-2 font-medium"
              >
                Configure
              </button>
            </div>
          ) : googleCalendar.scopeLevel !== 'events' ? (
            <div className="flex items-center justify-between gap-3 text-xs text-stone-600 dark:text-stone-400">
              <span>
                Connected with read-only scope. Grant event-editing permission to schedule tasks to Google Calendar.
              </span>
              <button
                type="button"
                onClick={onEnableCalendarWriteScope}
                className="shrink-0 px-2.5 py-1.5 rounded-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-medium"
              >
                Enable write scope
              </button>
            </div>
          ) : hasLinkedEvent ? (
            <div className="space-y-2">
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Linked to <strong className="text-stone-800 dark:text-stone-200">{syncedCalendarName || task.googleCalendarId}</strong>.
                Updating preserves the existing event ID so no duplicate is created.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUpdateLinked}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Update Google Calendar event
                </button>
                <button
                  type="button"
                  onClick={() => onUnlinkCalendarEvent(task, false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Unlink (keep event)
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <select
                value={targetCalendarId}
                onChange={(e) => setTargetCalendarId(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200"
              >
                {writableCalendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.summary}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSyncNow}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90"
              >
                <Calendar className="w-3.5 h-3.5" />
                Add to Google Calendar
              </button>
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
            Notes
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add context, links, or next steps..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-400 resize-y"
          />
        </div>

        {task.completedAt && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Completed {new Date(task.completedAt).toLocaleString()}
          </p>
        )}

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-1.5">
            {task.status !== 'done' && task.status !== 'archived' && (
              <button
                type="button"
                onClick={() => {
                  const patch = buildPatch();
                  onSave(task.id, patch);
                  onClose();
                  onStartFocus({ ...task, ...patch });
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                <Play className="w-3.5 h-3.5" />
                Start Focus
              </button>
            )}
            <button
              type="button"
              onClick={() => onRequestDeleteOrArchive(task, 'archive')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
              title="Archive task"
            >
              <Archive className="w-3.5 h-3.5" />
              Archive
            </button>
            <button
              type="button"
              onClick={() => onRequestDeleteOrArchive(task, 'delete')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              title="Delete task"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90"
            >
              <Clock className="w-3.5 h-3.5 hidden" />
              Save changes
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}
