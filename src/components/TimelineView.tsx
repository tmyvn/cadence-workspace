import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronRight as ChevronCollapsed,
} from 'lucide-react';
import { Project, Task, TimelineZoomLevel } from '../types';
import {
  addDays,
  diffDays,
  formatShortDate,
  getStartOfWeek,
  getTodayKey,
  isOverdueDate,
  parseLocalDate,
} from '../utils/dates';
import { getProjectProgress } from '../store/workspaceStore';
import { ProjectDot } from './ui';

interface TimelineViewProps {
  projects: Project[];
  tasks: Task[];
  selectedProjectId: string | 'all';
  zoomLevel: TimelineZoomLevel;
  onChangeZoom: (zoom: TimelineZoomLevel) => void;
  onOpenProject: (project: Project) => void;
  onOpenTask: (task: Task) => void;
}

export function TimelineView({
  projects,
  tasks,
  selectedProjectId,
  zoomLevel,
  onChangeZoom,
  onOpenProject,
  onOpenTask,
}: TimelineViewProps) {
  const today = getTodayKey();
  const [anchorStart, setAnchorStart] = useState<string>(() =>
    addDays(getStartOfWeek(today), -7)
  );
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});

  const totalDays = zoomLevel === 'week' ? 28 : 84; // 4 weeks or 12 weeks (~3 months)
  const rangeEnd = addDays(anchorStart, totalDays - 1);

  const visibleProjects = useMemo(() => {
    const active = projects.filter((p) => p.status === 'active');
    if (selectedProjectId !== 'all') {
      return active.filter((p) => p.id === selectedProjectId);
    }
    return active;
  }, [projects, selectedProjectId]);

  const headerTicks = useMemo(() => {
    const ticks: { dateKey: string; label: string; subLabel?: string; widthPct: number }[] = [];
    if (zoomLevel === 'week') {
      // 4 weekly groups, each 7 days
      for (let w = 0; w < 4; w++) {
        const start = addDays(anchorStart, w * 7);
        const d = parseLocalDate(start);
        ticks.push({
          dateKey: start,
          label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          subLabel: `Week ${w + 1}`,
          widthPct: (7 / totalDays) * 100,
        });
      }
    } else {
      // Monthly zoom: 12 weekly ticks grouped by month headers
      for (let w = 0; w < 12; w++) {
        const start = addDays(anchorStart, w * 7);
        const d = parseLocalDate(start);
        ticks.push({
          dateKey: start,
          label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          widthPct: (7 / totalDays) * 100,
        });
      }
    }
    return ticks;
  }, [anchorStart, zoomLevel, totalDays]);

  const todayOffset = diffDays(anchorStart, today);
  const todayInRange = todayOffset >= 0 && todayOffset < totalDays;
  const todayLeftPct = ((todayOffset + 0.5) / totalDays) * 100;

  function shiftPeriod(direction: -1 | 1) {
    const step = zoomLevel === 'week' ? 7 : 28;
    setAnchorStart((prev) => addDays(prev, direction * step));
  }

  function jumpToToday() {
    setAnchorStart(addDays(getStartOfWeek(today), -7));
  }

  function getSpanPosition(startDate: string, endDate: string): { leftPct: number; widthPct: number } | null {
    const actualStart = startDate <= endDate ? startDate : endDate;
    const actualEnd = startDate <= endDate ? endDate : startDate;
    const sIdx = diffDays(anchorStart, actualStart);
    const eIdx = diffDays(anchorStart, actualEnd);
    if (eIdx < 0 || sIdx >= totalDays) return null;
    const clampedStart = Math.max(0, sIdx);
    const clampedEnd = Math.min(totalDays - 1, eIdx);
    const leftPct = (clampedStart / totalDays) * 100;
    const widthPct = Math.max(((clampedEnd - clampedStart + 1) / totalDays) * 100, 1.8);
    return { leftPct, widthPct };
  }

  function getMilestonePosition(dateKey: string): number | null {
    const idx = diffDays(anchorStart, dateKey);
    if (idx < 0 || idx >= totalDays) return null;
    return ((idx + 0.5) / totalDays) * 100;
  }

  function toggleCollapse(projectId: string) {
    setCollapsedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  }

  const periodRangeLabel = `${parseLocalDate(anchorStart).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })} – ${parseLocalDate(rangeEnd).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;

  return (
    <div className="space-y-4">
      {/* Compact timeline toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
            aria-label="Previous period"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={jumpToToday}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
            aria-label="Next period"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="ml-2 text-xs font-medium text-stone-600 dark:text-stone-400">
            {periodRangeLabel}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Legend */}
          <div className="hidden lg:flex items-center gap-3 text-[11px] text-stone-500 dark:text-stone-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-2 rounded-sm bg-stone-400/70 inline-block" />
              Duration bar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-stone-700 dark:bg-stone-300 inline-block" />
              Milestone (single date)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-rose-500 inline-block" />
              Overdue
            </span>
          </div>

          {/* Weekly / Monthly zoom */}
          <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-100/70 dark:bg-stone-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onChangeZoom('week')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                zoomLevel === 'week'
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800 dark:text-stone-400'
              }`}
            >
              Weekly
            </button>
            <button
              type="button"
              onClick={() => onChangeZoom('month')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                zoomLevel === 'month'
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800 dark:text-stone-400'
              }`}
            >
              Monthly
            </button>
          </div>
        </div>
      </div>

      {/* Timeline Grid */}
      <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-x-auto">
        <div className="min-w-[760px]">
          {/* Time axis header */}
          <div className="grid grid-cols-[240px_1fr] border-b border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-950/50">
            <div className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 border-r border-stone-200 dark:border-stone-800">
              Project / Task
            </div>
            <div className="relative flex">
              {headerTicks.map((tick, idx) => (
                <div
                  key={tick.dateKey}
                  style={{ width: `${tick.widthPct}%` }}
                  className={`px-2 py-2 text-[11px] font-medium text-stone-500 dark:text-stone-400 truncate ${
                    idx > 0 ? 'border-l border-stone-200/70 dark:border-stone-800/80' : ''
                  }`}
                >
                  {tick.label}
                </div>
              ))}
            </div>
          </div>

          {/* Rows */}
          {visibleProjects.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400">
              No active projects to display on the timeline.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
              {visibleProjects.map((project) => {
                const projectTasks = tasks.filter(
                  (t) =>
                    t.projectId === project.id &&
                    !t.inInbox &&
                    t.status !== 'archived'
                );
                const datedTasks = projectTasks
                  .filter((t) => t.plannedStartDate || t.dueDate || t.scheduledDate)
                  .sort((a, b) => {
                    const aKey = a.plannedStartDate || a.dueDate || a.scheduledDate || '9999';
                    const bKey = b.plannedStartDate || b.dueDate || b.scheduledDate || '9999';
                    return aKey.localeCompare(bKey);
                  });
                const undatedCount = projectTasks.length - datedTasks.length;
                const progress = getProjectProgress(project.id, tasks);
                const isCollapsed = Boolean(collapsedProjects[project.id]);

                const projSpan =
                  project.startDate && project.targetDeadline
                    ? getSpanPosition(project.startDate, project.targetDeadline)
                    : null;
                const projMilestone =
                  !projSpan && (project.targetDeadline || project.startDate)
                    ? getMilestonePosition((project.targetDeadline || project.startDate)!)
                    : null;

                return (
                  <React.Fragment key={project.id}>
                    {/* Project header row */}
                    <div className="grid grid-cols-[240px_1fr] bg-stone-50/50 dark:bg-stone-900/90 hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors">
                      <div className="px-3 py-2.5 border-r border-stone-200 dark:border-stone-800 flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleCollapse(project.id)}
                          className="p-0.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                          aria-label={isCollapsed ? 'Expand project' : 'Collapse project'}
                        >
                          {isCollapsed ? (
                            <ChevronCollapsed className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <ProjectDot color={project.color} size="sm" />
                        <button
                          type="button"
                          onClick={() => onOpenProject(project)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {project.name}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                            {progress.done}/{progress.total} done ({progress.percent}%)
                            {undatedCount > 0 ? ` · ${undatedCount} undated` : ''}
                          </div>
                        </button>
                      </div>

                      <div className="relative h-12 flex items-center">
                        {/* Subtle vertical week guides */}
                        {headerTicks.map((tick, idx) =>
                          idx > 0 ? (
                            <div
                              key={tick.dateKey}
                              style={{ left: `${(idx / headerTicks.length) * 100}%` }}
                              className="absolute top-0 bottom-0 border-l border-stone-100 dark:border-stone-800/60 pointer-events-none"
                            />
                          ) : null
                        )}

                        {todayInRange && (
                          <div
                            style={{ left: `${todayLeftPct}%` }}
                            className="absolute top-0 bottom-0 w-px bg-indigo-500/70 pointer-events-none z-10"
                          />
                        )}

                        {projSpan && (
                          <button
                            type="button"
                            onClick={() => onOpenProject(project)}
                            style={{
                              left: `${projSpan.leftPct}%`,
                              width: `${projSpan.widthPct}%`,
                              backgroundColor: `${project.color}22`,
                              borderColor: `${project.color}88`,
                            }}
                            title={`${project.name}: ${project.startDate} → ${project.targetDeadline}`}
                            className="absolute h-5 rounded-md border flex items-center px-2 overflow-hidden hover:brightness-95 transition-all"
                          >
                            <div
                              className="absolute left-0 top-0 bottom-0 opacity-25"
                              style={{
                                width: `${progress.percent}%`,
                                backgroundColor: project.color,
                              }}
                            />
                            <span
                              className="relative text-[10px] font-semibold truncate"
                              style={{ color: project.color }}
                            >
                              {project.startDate && formatShortDate(project.startDate)} –{' '}
                              {project.targetDeadline && formatShortDate(project.targetDeadline)}
                            </span>
                          </button>
                        )}

                        {projMilestone !== null && (
                          <button
                            type="button"
                            onClick={() => onOpenProject(project)}
                            style={{ left: `${projMilestone}%` }}
                            title={`${project.name} target: ${project.targetDeadline || project.startDate}`}
                            className="absolute -translate-x-1/2 w-3.5 h-3.5 rotate-45 rounded-[2px] border-2 border-white dark:border-stone-900 shadow-xs"
                          >
                            <span
                              className="block w-full h-full"
                              style={{ backgroundColor: project.color }}
                            />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Task rows */}
                    {!isCollapsed &&
                      datedTasks.map((task) => {
                        const isDone = task.status === 'done';
                        const overdue = isOverdueDate(task.dueDate, task.status);
                        // Duration bar ONLY when both plannedStartDate AND end date exist
                        const endDateForBar = task.dueDate || task.scheduledDate;
                        const hasDuration = Boolean(
                          task.plannedStartDate &&
                            endDateForBar &&
                            task.plannedStartDate !== endDateForBar
                        );
                        const barPos = hasDuration
                          ? getSpanPosition(task.plannedStartDate!, endDateForBar!)
                          : null;
                        const singleDate =
                          task.dueDate || task.scheduledDate || task.plannedStartDate;
                        const milestonePos =
                          !hasDuration && singleDate
                            ? getMilestonePosition(singleDate)
                            : null;

                        return (
                          <div
                            key={task.id}
                            className="grid grid-cols-[240px_1fr] hover:bg-stone-50/80 dark:hover:bg-stone-800/30 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenTask(task)}
                              className="px-4 pl-9 py-2 border-r border-stone-200 dark:border-stone-800 text-left min-w-0 flex items-center justify-between gap-2"
                            >
                              <span
                                className={`text-xs truncate ${
                                  isDone
                                    ? 'line-through text-stone-400 dark:text-stone-500'
                                    : overdue
                                    ? 'text-rose-700 dark:text-rose-400 font-medium'
                                    : 'text-stone-700 dark:text-stone-300'
                                }`}
                              >
                                {task.title}
                              </span>
                              {overdue && (
                                <AlertCircle
                                  className="w-3.5 h-3.5 text-rose-500 shrink-0"
                                  aria-label="Overdue"
                                />
                              )}
                              {isDone && (
                                <Check
                                  className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                                  aria-label="Completed"
                                />
                              )}
                            </button>

                            <div className="relative h-9 flex items-center">
                              {headerTicks.map((tick, idx) =>
                                idx > 0 ? (
                                  <div
                                    key={tick.dateKey}
                                    style={{ left: `${(idx / headerTicks.length) * 100}%` }}
                                    className="absolute top-0 bottom-0 border-l border-stone-100 dark:border-stone-800/50 pointer-events-none"
                                  />
                                ) : null
                              )}

                              {todayInRange && (
                                <div
                                  style={{ left: `${todayLeftPct}%` }}
                                  className="absolute top-0 bottom-0 w-px bg-indigo-500/50 pointer-events-none z-10"
                                />
                              )}

                              {/* Duration bar (when plannedStartDate + dueDate both exist) */}
                              {barPos && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTask(task)}
                                  style={{
                                    left: `${barPos.leftPct}%`,
                                    width: `${barPos.widthPct}%`,
                                  }}
                                  title={`${task.title} (${task.plannedStartDate} → ${endDateForBar})`}
                                  className={`absolute h-4 rounded-full px-2 flex items-center text-[10px] font-medium truncate transition-opacity hover:opacity-90 ${
                                    isDone
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                      : overdue
                                      ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800'
                                      : 'bg-stone-800 text-white dark:bg-stone-200 dark:text-stone-900'
                                  }`}
                                >
                                  <span className="truncate">{task.title}</span>
                                </button>
                              )}

                              {/* Single-date milestone marker (does NOT invent a duration) */}
                              {milestonePos !== null && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTask(task)}
                                  style={{ left: `${milestonePos}%` }}
                                  title={`Milestone: ${task.title} (${singleDate})`}
                                  className="absolute -translate-x-1/2 flex items-center gap-1.5 group z-20"
                                >
                                  <span
                                    className={`w-3 h-3 rotate-45 rounded-[2px] shrink-0 border border-white dark:border-stone-900 ${
                                      isDone
                                        ? 'bg-emerald-500'
                                        : overdue
                                        ? 'bg-rose-500'
                                        : 'bg-stone-800 dark:bg-stone-200'
                                    }`}
                                  />
                                  <span
                                    className={`text-[10px] whitespace-nowrap px-1 py-0.5 rounded bg-white/90 dark:bg-stone-900/90 ${
                                      overdue
                                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                                        : isDone
                                        ? 'text-stone-400 line-through'
                                        : 'text-stone-600 dark:text-stone-300'
                                    }`}
                                  >
                                    {singleDate ? formatShortDate(singleDate) : ''}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <p className="text-[11px] text-stone-500 dark:text-stone-400">
        Click any project or task bar to adjust start dates or deadlines directly. Tasks with only one date appear as milestones rather than invented durations.
      </p>
    </div>
  );
}
