import React, { useMemo, useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronRight, Play } from 'lucide-react';
import { Project, Task, TaskStatus } from '../types';
import {
  addDays,
  formatShortDate,
  getStartOfWeek,
  getTodayKey,
  isOverdueDate,
} from '../utils/dates';
import { PriorityBadge, ProjectDot, StatusPill } from './ui';

interface ThisWeekPanelProps {
  projects: Project[];
  tasks: Task[];
  selectedProjectId: string | 'all';
  onOpenTask: (task: Task) => void;
  onMoveTaskStatus: (taskId: string, status: TaskStatus) => void;
  onStartFocus: (task: Task) => void;
}

/**
 * Returns true if a task is due this week, scheduled this week,
 * or has this week within its Start-Finish (plannedStartDate -> dueDate/scheduledDate) range.
 */
export function isTaskInWeek(task: Task, weekStart: string, weekEnd: string): boolean {
  if (task.inInbox || task.status === 'archived') return false;

  if (task.dueDate && task.dueDate >= weekStart && task.dueDate <= weekEnd) {
    return true;
  }
  if (
    task.scheduledDate &&
    task.scheduledDate >= weekStart &&
    task.scheduledDate <= weekEnd
  ) {
    return true;
  }
  const rangeEnd = task.dueDate || task.scheduledDate;
  if (task.plannedStartDate && rangeEnd) {
    const start = task.plannedStartDate <= rangeEnd ? task.plannedStartDate : rangeEnd;
    const end = task.plannedStartDate <= rangeEnd ? rangeEnd : task.plannedStartDate;
    return start <= weekEnd && end >= weekStart;
  }
  if (
    task.plannedStartDate &&
    task.plannedStartDate >= weekStart &&
    task.plannedStartDate <= weekEnd
  ) {
    return true;
  }
  return false;
}

export function ThisWeekPanel({
  projects,
  tasks,
  selectedProjectId,
  onOpenTask,
  onMoveTaskStatus,
  onStartFocus,
}: ThisWeekPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const today = getTodayKey();
  const weekStart = getStartOfWeek(today);
  const weekEnd = addDays(weekStart, 6);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  const activeProjectIds = useMemo(
    () => new Set(projects.filter((p) => p.status === 'active').map((p) => p.id)),
    [projects]
  );

  const thisWeekTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (!isTaskInWeek(t, weekStart, weekEnd)) return false;
        if (selectedProjectId !== 'all') {
          return t.projectId === selectedProjectId;
        }
        return t.projectId === null || activeProjectIds.has(t.projectId);
      })
      .sort((a, b) => {
        // Outstanding first, then by earliest relevant date
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        const aDate = a.dueDate || a.scheduledDate || a.plannedStartDate || '9999-12-31';
        const bDate = b.dueDate || b.scheduledDate || b.plannedStartDate || '9999-12-31';
        return aDate.localeCompare(bDate);
      });
  }, [tasks, weekStart, weekEnd, selectedProjectId, activeProjectIds]);

  return (
    <section className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-2.5 bg-stone-50/70 dark:bg-stone-950/40 flex items-center justify-between gap-2 text-left hover:bg-stone-100/60 dark:hover:bg-stone-800/40 transition-colors"
      >
        <div className="flex items-center gap-2">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
          )}
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-300">
            This week
          </h2>
          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-400 tabular-nums">
            {thisWeekTasks.length}
          </span>
        </div>
        <span className="text-[11px] text-stone-400 tabular-nums">
          {formatShortDate(weekStart)} – {formatShortDate(weekEnd)}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-stone-200/80 dark:border-stone-800">
          {thisWeekTasks.length === 0 ? (
            <div className="px-4 py-5 text-xs text-stone-400 text-center">
              No tasks due or spanning this week yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
              {thisWeekTasks.map((task) => {
                const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
                const isDone = task.status === 'done';
                const overdue = isOverdueDate(task.dueDate, task.status);
                const dateDisplay =
                  task.plannedStartDate && task.dueDate
                    ? `${formatShortDate(task.plannedStartDate)} → ${formatShortDate(task.dueDate)}`
                    : task.dueDate
                    ? `Due ${formatShortDate(task.dueDate)}`
                    : task.scheduledDate
                    ? formatShortDate(task.scheduledDate)
                    : task.plannedStartDate
                    ? `Starts ${formatShortDate(task.plannedStartDate)}`
                    : '';

                return (
                  <div
                    key={task.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-stone-50/70 dark:hover:bg-stone-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          onMoveTaskStatus(task.id, isDone ? 'todo' : 'done')
                        }
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          isDone
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-stone-300 dark:border-stone-600 hover:border-stone-600'
                        }`}
                        aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                      >
                        {isDone && <Check className="w-3 h-3" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenTask(task)}
                        className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-left"
                      >
                        <span
                          className={`text-sm font-medium truncate ${
                            isDone
                              ? 'line-through text-stone-400 dark:text-stone-500'
                              : 'text-stone-900 dark:text-stone-100'
                          }`}
                        >
                          {task.title}
                        </span>
                        {selectedProjectId === 'all' && proj && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400">
                            <ProjectDot color={proj.color} size="xs" />
                            {proj.name}
                          </span>
                        )}
                        <StatusPill status={task.status} />
                        <PriorityBadge priority={task.priority} />
                        {dateDisplay && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                              overdue
                                ? 'text-rose-600 dark:text-rose-400 font-medium'
                                : 'text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            {dateDisplay}
                          </span>
                        )}
                      </button>
                    </div>

                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => onStartFocus(task)}
                        className="p-1.5 rounded-md text-stone-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:text-indigo-300 dark:hover:bg-indigo-950/50 shrink-0"
                        title="Start Focus"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
