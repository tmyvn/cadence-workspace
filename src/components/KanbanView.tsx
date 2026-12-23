import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  Calendar,
  Check,
  GripVertical,
  Play,
  Plus,
} from 'lucide-react';
import { Project, Task, TaskPriority, TaskStatus } from '../types';
import { formatShortDate, isOverdueDate } from '../utils/dates';
import { PriorityBadge, ProjectDot } from './ui';

interface KanbanViewProps {
  projects: Project[];
  tasks: Task[];
  selectedProjectId: string | 'all';
  sortBy: 'default' | 'priority' | 'dueDate';
  onChangeSortBy: (sort: 'default' | 'priority' | 'dueDate') => void;
  onSelectProjectFilter: (projectId: string | 'all') => void;
  onMoveTaskStatus: (taskId: string, nextStatus: TaskStatus) => void;
  onQuickCreateTask: (title: string, status: TaskStatus, projectId: string | null) => void;
  onOpenTask: (task: Task) => void;
  onStartFocus: (task: Task) => void;
}

const COLUMNS: { status: Extract<TaskStatus, 'todo' | 'in_progress' | 'done'>; label: string }[] = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'done', label: 'Done' },
];

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
  none: 3,
};

export function KanbanView({
  projects,
  tasks,
  selectedProjectId,
  sortBy,
  onChangeSortBy,
  onSelectProjectFilter,
  onMoveTaskStatus,
  onQuickCreateTask,
  onOpenTask,
  onStartFocus,
}: KanbanViewProps) {
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [addingInCol, setAddingInCol] = useState<TaskStatus | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskProjectId, setNewTaskProjectId] = useState<string>('');
  const [showArchived, setShowArchived] = useState(false);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'active'),
    [projects]
  );

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  const activeProjectIds = useMemo(
    () => new Set(activeProjects.map((p) => p.id)),
    [activeProjects]
  );

  // Exclude Inbox items (Inbox remains a separate capture/processing state)
  const scopedTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.inInbox) return false;
      if (selectedProjectId !== 'all') {
        return t.projectId === selectedProjectId;
      }
      // Global board shows tasks in active projects or unassigned non-inbox tasks
      return t.projectId === null || activeProjectIds.has(t.projectId);
    });
  }, [tasks, selectedProjectId, activeProjectIds]);

  const sortTasks = (list: Task[]) => {
    const copy = [...list];
    if (sortBy === 'priority') {
      copy.sort((a, b) => {
        const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (diff !== 0) return diff;
        return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
      });
    } else if (sortBy === 'dueDate') {
      copy.sort((a, b) => {
        const aDate = a.dueDate || '9999-12-31';
        const bDate = b.dueDate || '9999-12-31';
        if (aDate !== bDate) return aDate.localeCompare(bDate);
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
    }
    return copy;
  };

  const archivedTasks = useMemo(
    () => scopedTasks.filter((t) => t.status === 'archived'),
    [scopedTasks]
  );

  function startAdding(colStatus: TaskStatus) {
    setAddingInCol(colStatus);
    setNewTaskTitle('');
    setNewTaskProjectId(
      selectedProjectId !== 'all'
        ? selectedProjectId
        : activeProjects[0]?.id || ''
    );
  }

  function submitQuickTask(e: React.FormEvent, colStatus: TaskStatus) {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    const pid =
      selectedProjectId !== 'all'
        ? selectedProjectId
        : newTaskProjectId || null;
    onQuickCreateTask(trimmed, colStatus, pid);
    setNewTaskTitle('');
    setAddingInCol(null);
  }

  return (
    <div className="space-y-4">
      {/* Compact filter & sort bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProjectId}
            onChange={(e) => onSelectProjectFilter(e.target.value)}
            aria-label="Filter by project"
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200"
          >
            <option value="all">All active projects</option>
            {activeProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300">
            <ArrowUpDown className="w-3.5 h-3.5 text-stone-400" />
            <label htmlFor="kanban-sort" className="sr-only">
              Sort tasks
            </label>
            <select
              id="kanban-sort"
              value={sortBy}
              onChange={(e) =>
                onChangeSortBy(e.target.value as 'default' | 'priority' | 'dueDate')
              }
              className="bg-transparent text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none"
            >
              <option value="default">Sort: Default</option>
              <option value="priority">Sort: Priority</option>
              <option value="dueDate">Sort: Due date</option>
            </select>
          </div>
        </div>

        {archivedTasks.length > 0 && (
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
          >
            <Archive className="w-3.5 h-3.5" />
            {showArchived ? 'Hide' : 'Show'} archived ({archivedTasks.length})
          </button>
        )}
      </div>

      {/* Three Kanban columns */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        {COLUMNS.map((col) => {
          const colTasks = sortTasks(
            scopedTasks.filter((t) => t.status === col.status)
          );
          const isDropTarget = dragOverCol === col.status;

          return (
            <section
              key={col.status}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== col.status) setDragOverCol(col.status);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.status) setDragOverCol(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId =
                  e.dataTransfer.getData('text/plain') || draggingTaskId;
                if (droppedId) {
                  onMoveTaskStatus(droppedId, col.status);
                }
                setDraggingTaskId(null);
                setDragOverCol(null);
              }}
              className={`rounded-xl border p-3 transition-colors min-h-[260px] flex flex-col ${
                isDropTarget
                  ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20'
                  : 'border-stone-200/90 dark:border-stone-800 bg-stone-100/60 dark:bg-stone-900/50'
              }`}
            >
              {/* Column header */}
              <div className="flex items-center justify-between px-1 mb-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                    {col.label}
                  </h3>
                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-400 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => startAdding(col.status)}
                  className="p-1 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800"
                  title={`Add task to ${col.label}`}
                  aria-label={`Add task to ${col.label}`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Cards */}
              <div className="space-y-2 flex-1">
                {colTasks.map((task) => {
                  const project = task.projectId
                    ? projectMap.get(task.projectId)
                    : undefined;
                  const overdue = isOverdueDate(task.dueDate, task.status);
                  const isDone = task.status === 'done';

                  return (
                    <article
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingTaskId(null);
                        setDragOverCol(null);
                      }}
                      onClick={() => onOpenTask(task)}
                      className={`group rounded-lg border bg-white dark:bg-stone-900 px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer transition-all hover:border-stone-300 dark:hover:border-stone-700 ${
                        draggingTaskId === task.id
                          ? 'opacity-50 border-indigo-400'
                          : 'border-stone-200/90 dark:border-stone-800'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <GripVertical
                          className="w-3.5 h-3.5 text-stone-300 dark:text-stone-700 mt-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm leading-snug font-medium ${
                              isDone
                                ? 'line-through text-stone-400 dark:text-stone-500'
                                : 'text-stone-900 dark:text-stone-100'
                            }`}
                          >
                            {task.title}
                          </p>

                          {/* Compact metadata row */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {selectedProjectId === 'all' && project && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 max-w-[150px] truncate">
                                <ProjectDot color={project.color} size="xs" />
                                <span className="truncate">{project.name}</span>
                              </span>
                            )}

                            <PriorityBadge priority={task.priority} />

                            {task.dueDate && (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                                  overdue
                                    ? 'text-rose-600 dark:text-rose-400 font-medium'
                                    : 'text-stone-500 dark:text-stone-400'
                                }`}
                              >
                                <Calendar className="w-3 h-3" />
                                {formatShortDate(task.dueDate)}
                              </span>
                            )}

                            {task.googleEventId && (
                              <span
                                className="inline-flex items-center text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                                title="Linked to Google Calendar"
                              >
                                Cal
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Quick actions on hover / touch */}
                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!isDone && (
                            <button
                              type="button"
                              onClick={() => onStartFocus(task)}
                              className="p-1 rounded-md text-stone-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:text-indigo-300 dark:hover:bg-indigo-950/50 transition-colors"
                              title="Start Focus session"
                              aria-label={`Start Focus on ${task.title}`}
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onMoveTaskStatus(task.id, isDone ? 'todo' : 'done')
                            }
                            className={`p-1 rounded-md transition-colors ${
                              isDone
                                ? 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40'
                                : 'text-stone-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:text-emerald-400 dark:hover:bg-emerald-950/40'
                            }`}
                            title={isDone ? 'Move back to To Do' : 'Mark Done'}
                            aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}

                {colTasks.length === 0 && addingInCol !== col.status && (
                  <div className="py-8 text-center text-xs text-stone-400 dark:text-stone-500 border border-dashed border-stone-200 dark:border-stone-800 rounded-lg">
                    Drop a task here or add one below
                  </div>
                )}

                {/* Inline create form */}
                {addingInCol === col.status ? (
                  <form
                    onSubmit={(e) => submitQuickTask(e, col.status)}
                    className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 p-2.5 space-y-2 shadow-sm"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Task title..."
                      className="w-full text-sm bg-transparent text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
                    />
                    {selectedProjectId === 'all' && (
                      <select
                        value={newTaskProjectId}
                        onChange={(e) => setNewTaskProjectId(e.target.value)}
                        className="w-full px-2 py-1 text-xs rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300"
                      >
                        <option value="">No project</option>
                        {activeProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAddingInCol(null)}
                        className="px-2 py-1 text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => startAdding(col.status)}
                    className="w-full flex items-center gap-1.5 px-2 py-1.5 text-xs text-stone-500 hover:text-stone-800 hover:bg-stone-200/60 dark:text-stone-400 dark:hover:text-stone-200 dark:hover:bg-stone-800/70 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add task
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Optional collapsible Archived list */}
      {showArchived && archivedTasks.length > 0 && (
        <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Archived tasks
          </h4>
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {archivedTasks.map((t) => (
              <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenTask(t)}
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 text-left truncate"
                >
                  {t.title}
                </button>
                <button
                  type="button"
                  onClick={() => onMoveTaskStatus(t.id, 'todo')}
                  className="shrink-0 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 underline"
                >
                  Restore to To Do
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
