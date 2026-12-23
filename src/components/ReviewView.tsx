import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Feather,
} from 'lucide-react';
import { FocusSession, Project, Task, WeeklyReviewNote } from '../types';
import {
  addDays,
  formatDurationSeconds,
  formatShortDate,
  getStartOfWeek,
  getTodayKey,
  isOverdueDate,
  parseLocalDate,
  toLocalDateKey,
} from '../utils/dates';
import { getProjectProgress } from '../store/workspaceStore';
import { ProjectDot } from './ui';

interface ReviewViewProps {
  projects: Project[];
  tasks: Task[];
  focusSessions: FocusSession[];
  reviewNotes: WeeklyReviewNote[];
  onSaveReviewNote: (weekStart: string, notes: string) => void;
  onOpenProjectWorkspace: (projectId: string) => void;
  onGoToInbox: () => void;
  onOpenTask: (task: Task) => void;
}

const REFLECTION_PROMPTS = [
  { label: 'What moved forward', heading: 'What moved forward this week:\n- ' },
  { label: 'What felt heavy', heading: 'What felt heavy or blocked:\n- ' },
  { label: 'Key takeaway', heading: 'Key lesson or takeaway:\n- ' },
  { label: 'Next week focus', heading: 'Main priority for next week:\n- ' },
];

export function ReviewView({
  projects,
  tasks,
  focusSessions,
  reviewNotes,
  onSaveReviewNote,
  onOpenProjectWorkspace,
  onGoToInbox,
  onOpenTask,
}: ReviewViewProps) {
  const today = getTodayKey();
  const currentWeekStart = getStartOfWeek(today);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(currentWeekStart);
  const [showSnapshot, setShowSnapshot] = useState(false);

  const selectedWeekEnd = addDays(selectedWeekStart, 6);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'active'),
    [projects]
  );

  const inboxCount = useMemo(
    () => tasks.filter((t) => t.inInbox && t.status !== 'archived').length,
    [tasks]
  );

  const completedInWeek = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status !== 'done' || !t.completedAt) return false;
      const d = toLocalDateKey(new Date(t.completedAt));
      return d >= selectedWeekStart && d <= selectedWeekEnd;
    });
  }, [tasks, selectedWeekStart, selectedWeekEnd]);

  const overdueTasks = useMemo(() => {
    return tasks.filter(
      (t) =>
        !t.inInbox &&
        t.status !== 'done' &&
        t.status !== 'archived' &&
        isOverdueDate(t.dueDate, t.status)
    );
  }, [tasks]);

  const focusInWeekByProject = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    focusSessions.forEach((s) => {
      if (s.sessionType !== 'focus' || s.status === 'cancelled') return;
      const d = toLocalDateKey(new Date(s.startedAt));
      if (d < selectedWeekStart || d > selectedWeekEnd) return;
      total += s.actualDuration;
      const key = s.projectId || 'unassigned';
      map.set(key, (map.get(key) || 0) + s.actualDuration);
    });
    return { map, total };
  }, [focusSessions, selectedWeekStart, selectedWeekEnd]);

  const activeNoteEntry = reviewNotes.find(
    (n) => n.weekStart === selectedWeekStart
  );
  const currentNote = activeNoteEntry?.notes || '';

  const pastReflections = useMemo(() => {
    return reviewNotes
      .filter((n) => n.notes.trim().length > 0 && n.weekStart !== selectedWeekStart)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  }, [reviewNotes, selectedWeekStart]);

  const weekRangeLabel = `${parseLocalDate(selectedWeekStart).toLocaleDateString(
    undefined,
    { month: 'short', day: 'numeric' }
  )} – ${parseLocalDate(selectedWeekEnd).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;

  function insertPrompt(heading: string) {
    const sep = currentNote.trim().length > 0 ? '\n\n' : '';
    onSaveReviewNote(selectedWeekStart, `${currentNote}${sep}${heading}`);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header with week navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Weekly Review
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {weekRangeLabel}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedWeekStart((w) => addDays(w, -7))}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
            aria-label="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedWeekStart(currentWeekStart)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            This week
          </button>
          <button
            type="button"
            onClick={() => setSelectedWeekStart((w) => addDays(w, 7))}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
            aria-label="Next week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* HIGHLIGHTED, EXPANDED REFLECTION CENTERPIECE */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Feather className="w-4 h-4 text-stone-500 dark:text-stone-400" />
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Reflection
            </h2>
          </div>
          <div className="text-[11px] text-stone-400">
            {activeNoteEntry?.updatedAt
              ? `Saved ${new Date(activeNoteEntry.updatedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Auto-saved locally'}
          </div>
        </div>

        {/* Gentle optional prompt chips */}
        <div className="px-5 sm:px-6 pt-3.5 pb-1 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-stone-400 mr-1">Prompts:</span>
          {REFLECTION_PROMPTS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => insertPrompt(p.heading)}
              className="px-2.5 py-1 rounded-full text-[11px] text-stone-600 dark:text-stone-300 bg-stone-100/80 dark:bg-stone-800/80 hover:bg-stone-200/70 dark:hover:bg-stone-700/80 transition-colors"
            >
              + {p.label}
            </button>
          ))}
        </div>

        {/* Expansive, distraction-free writing surface */}
        <div className="px-5 sm:px-6 py-3">
          <label htmlFor="weekly-review-notes" className="sr-only">
            Weekly reflection
          </label>
          <textarea
            id="weekly-review-notes"
            rows={12}
            value={currentNote}
            onChange={(e) => onSaveReviewNote(selectedWeekStart, e.target.value)}
            placeholder="Take a few quiet minutes to reflect on your week — what mattered, what felt off-track, and what deserves your focus next..."
            className="w-full min-h-[280px] text-[15px] leading-relaxed bg-transparent text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none resize-y"
          />
        </div>

        {pastReflections.length > 0 && (
          <div className="px-5 sm:px-6 py-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] text-stone-400">Past reflections:</span>
            {pastReflections.slice(0, 6).map((entry) => (
              <button
                key={entry.weekStart}
                type="button"
                onClick={() => setSelectedWeekStart(entry.weekStart)}
                className="px-2 py-0.5 rounded-md text-[11px] text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700"
              >
                Week of {formatShortDate(entry.weekStart)}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* QUIET, UNDERSTATED WEEK SNAPSHOT BELOW (Secondary to Reflection) */}
      <section className="rounded-xl border border-stone-200/70 dark:border-stone-800/70 bg-stone-50/60 dark:bg-stone-900/40 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSnapshot((v) => !v)}
          className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-stone-100/60 dark:hover:bg-stone-800/40 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
            {showSnapshot ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
            <span className="font-medium">Week snapshot</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-400 tabular-nums">
            <span>{completedInWeek.length} done</span>
            <span>·</span>
            <span>{formatDurationSeconds(focusInWeekByProject.total)} focused</span>
            {overdueTasks.length > 0 && (
              <>
                <span>·</span>
                <span className="text-rose-500">{overdueTasks.length} overdue</span>
              </>
            )}
            {inboxCount > 0 && (
              <>
                <span>·</span>
                <span>{inboxCount} in inbox</span>
              </>
            )}
          </div>
        </button>

        {showSnapshot && (
          <div className="px-4 pb-4 pt-2 border-t border-stone-200/70 dark:border-stone-800/70 space-y-4 text-xs text-stone-600 dark:text-stone-400">
            {/* Projects summary (plain, quiet list) */}
            {activeProjects.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-stone-400">Projects</div>
                <div className="space-y-1">
                  {activeProjects.map((project) => {
                    const prog = getProjectProgress(project.id, tasks);
                    const focusSecs = focusInWeekByProject.map.get(project.id) || 0;
                    return (
                      <div
                        key={project.id}
                        className="flex items-center justify-between gap-2 py-1"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProjectWorkspace(project.id)}
                          className="inline-flex items-center gap-2 text-stone-700 dark:text-stone-300 hover:underline truncate"
                        >
                          <ProjectDot color={project.color} size="xs" />
                          <span className="truncate">{project.name}</span>
                        </button>
                        <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                          {prog.done}/{prog.total} done · {formatDurationSeconds(focusSecs)} focused
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Completed & Overdue quick lists */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-stone-400">
                  Completed ({completedInWeek.length})
                </div>
                {completedInWeek.length === 0 ? (
                  <p className="text-[11px] text-stone-400">None yet this week.</p>
                ) : (
                  completedInWeek.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenTask(t)}
                      className="block w-full text-left py-0.5 text-stone-600 dark:text-stone-300 hover:underline truncate"
                    >
                      {t.title}
                    </button>
                  ))
                )}
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-medium text-stone-400">
                  Overdue ({overdueTasks.length})
                </div>
                {overdueTasks.length === 0 ? (
                  <p className="text-[11px] text-stone-400">Nothing overdue.</p>
                ) : (
                  overdueTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenTask(t)}
                      className="flex w-full items-center justify-between gap-2 py-0.5 text-stone-600 dark:text-stone-300 hover:underline"
                    >
                      <span className="truncate">{t.title}</span>
                      <span className="text-[11px] text-rose-500 shrink-0 tabular-nums">
                        {t.dueDate && formatShortDate(t.dueDate)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {inboxCount > 0 && (
              <div>
                <button
                  type="button"
                  onClick={onGoToInbox}
                  className="text-[11px] text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 underline underline-offset-2"
                >
                  Open Inbox ({inboxCount} waiting)
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
