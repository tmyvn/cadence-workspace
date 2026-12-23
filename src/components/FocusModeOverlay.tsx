import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coffee,
  History,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
  Timer,
} from 'lucide-react';
import {
  ActiveFocusState,
  AppSettings,
  FocusSession,
  FocusSessionType,
  Project,
  Task,
} from '../types';
import {
  formatDurationSeconds,
  formatTimerMMSS,
  getStartOfWeek,
  getTodayKey,
  toLocalDateKey,
} from '../utils/dates';
import { ProjectDot } from './ui';

interface FocusModeOverlayProps {
  open: boolean;
  onExit: () => void;
  activeFocus: ActiveFocusState;
  remainingMs: number;
  tasks: Task[];
  projects: Project[];
  focusSessions: FocusSession[];
  settings: AppSettings;
  defaultProjectFilterId?: string | null;
  onSelectTask: (task: Task | null) => void;
  onQuickCreateAndSelectTask: (title: string, projectId: string | null) => Task;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onSkipSession: () => void;
  onSwitchSessionType: (type: FocusSessionType, autoStart?: boolean) => void;
  onEndSession: () => void;
  onCompleteActiveTask: (taskId: string) => void;
}

const SESSION_LABELS: Record<FocusSessionType, string> = {
  focus: 'Focus',
  short_break: 'Short Break',
  long_break: 'Long Break',
};

export function FocusModeOverlay({
  open,
  onExit,
  activeFocus,
  remainingMs,
  tasks,
  projects,
  focusSessions,
  settings,
  defaultProjectFilterId,
  onSelectTask,
  onQuickCreateAndSelectTask,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onSkipSession,
  onSwitchSessionType,
  onEndSession,
  onCompleteActiveTask,
}: FocusModeOverlayProps) {
  const [tab, setTab] = useState<'timer' | 'history'>('timer');
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState<string>(
    defaultProjectFilterId || ''
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'active'),
    [projects]
  );

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeFocus.taskId) || null,
    [tasks, activeFocus.taskId]
  );

  const activeProject = useMemo(() => {
    const pid = activeTask?.projectId || activeFocus.projectId;
    return pid ? projectMap.get(pid) || null : null;
  }, [activeTask, activeFocus.projectId, projectMap]);

  const outstandingTasks = useMemo(() => {
    return tasks.filter(
      (t) =>
        !t.inInbox &&
        t.status !== 'done' &&
        t.status !== 'archived'
    );
  }, [tasks]);

  // Focus history stats (simple, factual — zero gamification/scores/streaks)
  const stats = useMemo(() => {
    const todayKey = getTodayKey();
    const weekStartKey = getStartOfWeek(todayKey);
    const focusOnly = focusSessions.filter(
      (s) => s.sessionType === 'focus' && s.status !== 'cancelled'
    );

    let todaySeconds = 0;
    let weekSeconds = 0;
    let completedCount = 0;
    const byProject = new Map<string, { name: string; color: string; seconds: number }>();

    focusOnly.forEach((s) => {
      const dateKey = toLocalDateKey(new Date(s.startedAt));
      if (s.status === 'completed') completedCount += 1;
      if (dateKey === todayKey) todaySeconds += s.actualDuration;
      if (dateKey >= weekStartKey) weekSeconds += s.actualDuration;

      const projKey = s.projectId || 'unassigned';
      const proj = s.projectId ? projectMap.get(s.projectId) : undefined;
      const existing = byProject.get(projKey);
      if (existing) {
        existing.seconds += s.actualDuration;
      } else {
        byProject.set(projKey, {
          name: proj?.name || s.projectNameSnapshot || 'No project',
          color: proj?.color || '#78716C',
          seconds: s.actualDuration,
        });
      }
    });

    const perProject = Array.from(byProject.entries())
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.seconds - a.seconds);

    return { todaySeconds, weekSeconds, completedCount, perProject };
  }, [focusSessions, projectMap]);

  if (!open) return null;

  const isRunning = activeFocus.status === 'running';
  const isPaused = activeFocus.status === 'paused';
  const isFinished = activeFocus.status === 'finished';
  const nextRecommendedBreak: FocusSessionType =
    activeFocus.completedFocusCountInCycle > 0 &&
    activeFocus.completedFocusCountInCycle % settings.longBreakInterval === 0
      ? 'long_break'
      : 'short_break';

  function handleQuickCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    onQuickCreateAndSelectTask(trimmed, quickProjectId || null);
    setQuickTitle('');
    setShowQuickCreate(false);
    setShowTaskPicker(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#FAF9F7] dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Focus Mode"
    >
      {/* Minimal top bar */}
      <header className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-stone-200/80 dark:border-stone-800/80">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit Focus
          {isRunning && (
            <span className="text-[11px] text-stone-400 dark:text-stone-500">
              (timer keeps running)
            </span>
          )}
        </button>

        <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('timer')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors ${
              tab === 'timer'
                ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                : 'text-stone-500 hover:text-stone-800 dark:text-stone-400'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            Session
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors ${
              tab === 'history'
                ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                : 'text-stone-500 hover:text-stone-800 dark:text-stone-400'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            History
          </button>
        </div>
      </header>

      {tab === 'timer' ? (
        <main className="flex-1 flex flex-col items-center justify-center px-4 py-10 max-w-xl mx-auto w-full space-y-8">
          {/* Session type selector */}
          <div className="flex flex-col items-center gap-2">
            <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-1 text-xs">
              {(['focus', 'short_break', 'long_break'] as FocusSessionType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => onSwitchSessionType(type, false)}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    activeFocus.sessionType === type
                      ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                      : 'text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'
                  }`}
                >
                  {SESSION_LABELS[type]}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-stone-400 dark:text-stone-500 tabular-nums">
              Focus cycle {(activeFocus.completedFocusCountInCycle % settings.longBreakInterval) + 1} of{' '}
              {settings.longBreakInterval}
            </span>
          </div>

          {/* Active task display (or clean selector / quick create) */}
          <div className="w-full text-center space-y-2">
            {activeTask ? (
              <div className="space-y-1.5">
                {activeProject && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                    <ProjectDot color={activeProject.color} size="xs" />
                    <span>{activeProject.name}</span>
                  </div>
                )}
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
                  {activeTask.title}
                </h1>
                <div className="flex items-center justify-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowTaskPicker((v) => !v);
                      setShowQuickCreate(false);
                    }}
                    className="text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 underline underline-offset-2"
                  >
                    Switch task
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickCreate((v) => !v);
                      setShowTaskPicker(false);
                    }}
                    className="text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 underline underline-offset-2"
                  >
                    New task
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-stone-500 dark:text-stone-400">
                  No task selected
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowTaskPicker((v) => !v);
                      setShowQuickCreate(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    Choose an existing task
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickCreate((v) => !v);
                      setShowTaskPicker(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Quick create task
                  </button>
                </div>
              </div>
            )}

            {/* Inline task picker */}
            {showTaskPicker && (
              <div className="mt-3 text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3 max-h-56 overflow-y-auto space-y-1 shadow-sm">
                <div className="flex items-center justify-between px-1 pb-1.5 border-b border-stone-100 dark:border-stone-800">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    Select active task
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTaskPicker(false)}
                    className="text-xs text-stone-400 hover:text-stone-700"
                  >
                    Close
                  </button>
                </div>
                {outstandingTasks.length === 0 ? (
                  <p className="text-xs text-stone-400 py-3 text-center">
                    No outstanding tasks. Create one below.
                  </p>
                ) : (
                  outstandingTasks.map((t) => {
                    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onSelectTask(t);
                          setShowTaskPicker(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left hover:bg-stone-100 dark:hover:bg-stone-800 ${
                          t.id === activeFocus.taskId
                            ? 'bg-stone-100 dark:bg-stone-800 font-medium'
                            : ''
                        }`}
                      >
                        <span className="truncate text-stone-800 dark:text-stone-200">
                          {t.title}
                        </span>
                        {proj && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-stone-400 shrink-0">
                            <ProjectDot color={proj.color} size="xs" />
                            {proj.name}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Inline Quick Task Creation inside Focus Mode (saves to unified DB!) */}
            {showQuickCreate && (
              <form
                onSubmit={handleQuickCreateSubmit}
                className="mt-3 text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 space-y-2.5 shadow-sm"
              >
                <div className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  Create task (saved directly to your workspace)
                </div>
                <input
                  type="text"
                  autoFocus
                  required
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="What are you focusing on?"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-400"
                />
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={quickProjectId}
                    onChange={(e) => setQuickProjectId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-200"
                  >
                    <option value="">No project</option>
                    {activeProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1.5 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowQuickCreate(false)}
                      className="px-2.5 py-1.5 text-xs text-stone-500 hover:text-stone-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                    >
                      Save & select
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Primary visual focus: Clean tabular countdown timer */}
          <div className="text-center select-none">
            <div className="text-7xl sm:text-8xl font-light tracking-tight tabular-nums text-stone-900 dark:text-stone-50">
              {formatTimerMMSS(remainingMs)}
            </div>
            <div className="mt-2 text-xs text-stone-400 dark:text-stone-500">
              {isRunning
                ? 'In progress'
                : isPaused
                ? 'Paused'
                : isFinished
                ? 'Session complete'
                : 'Ready to begin'}
            </div>
          </div>

          {/* Subtle completion banner offering next action without forcing */}
          {isFinished && (
            <div className="w-full rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3 text-center">
              <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
                {activeFocus.sessionType === 'focus'
                  ? 'Focus session complete. What would you like to do next?'
                  : 'Break finished. Ready to return to work?'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {activeFocus.sessionType === 'focus' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onSwitchSessionType(nextRecommendedBreak, true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      Start {SESSION_LABELS[nextRecommendedBreak]}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchSessionType('focus', true)}
                      className="px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      Continue working
                    </button>
                    {activeTask && activeTask.status !== 'done' && (
                      <button
                        type="button"
                        onClick={() => onCompleteActiveTask(activeTask.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark task complete
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSwitchSessionType('focus', true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start next Focus session
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Primary controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {!isRunning ? (
              <button
                type="button"
                onClick={isPaused ? onResumeTimer : onStartTimer}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90 shadow-xs"
              >
                <Play className="w-4 h-4" />
                {isPaused ? 'Resume' : 'Start'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onPauseTimer}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90 shadow-xs"
              >
                <Pause className="w-4 h-4" />
                Pause
              </button>
            )}

            <button
              type="button"
              onClick={onResetTimer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
              title="Reset timer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={onSkipSession}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
              title="Skip to next session"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip
            </button>

            {activeFocus.sessionType === 'focus' && (
              <button
                type="button"
                onClick={() => onSwitchSessionType(nextRecommendedBreak, true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                <Coffee className="w-3.5 h-3.5" />
                Start break
              </button>
            )}

            {(isRunning || isPaused) && (
              <button
                type="button"
                onClick={onEndSession}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-rose-600 dark:hover:text-rose-400"
              >
                <Square className="w-3.5 h-3.5" />
                End session
              </button>
            )}
          </div>

          {/* Complete task action (kept distinct from ending session) */}
          {activeTask && activeTask.status !== 'done' && (
            <div className="pt-4 border-t border-stone-200/70 dark:border-stone-800/80 w-full flex items-center justify-center">
              <button
                type="button"
                onClick={() => onCompleteActiveTask(activeTask.id)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                Complete task (“{activeTask.title}”)
              </button>
            </div>
          )}
        </main>
      ) : (
        /* Focus Session History tab (clean, compact, no gamification) */
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
              <div className="text-[11px] text-stone-500 dark:text-stone-400">Focus time today</div>
              <div className="text-lg font-semibold tabular-nums mt-0.5">
                {formatDurationSeconds(stats.todaySeconds)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
              <div className="text-[11px] text-stone-500 dark:text-stone-400">Completed sessions</div>
              <div className="text-lg font-semibold tabular-nums mt-0.5">
                {stats.completedCount}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
              <div className="text-[11px] text-stone-500 dark:text-stone-400">Focus time this week</div>
              <div className="text-lg font-semibold tabular-nums mt-0.5">
                {formatDurationSeconds(stats.weekSeconds)}
              </div>
            </div>
          </div>

          {/* Focused time by project */}
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Focused time by project
            </h2>
            {stats.perProject.length === 0 ? (
              <p className="text-xs text-stone-400">No focus sessions logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {stats.perProject.map((item) => {
                  const maxSecs = stats.perProject[0]?.seconds || 1;
                  const pct = Math.round((item.seconds / maxSecs) * 100);
                  return (
                    <div key={item.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-stone-700 dark:text-stone-200">
                          <ProjectDot color={item.color} size="xs" />
                          {item.name}
                        </span>
                        <span className="text-stone-500 dark:text-stone-400 tabular-nums">
                          {formatDurationSeconds(item.seconds)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent sessions */}
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Recent sessions
            </h2>
            {focusSessions.length === 0 ? (
              <p className="text-xs text-stone-400">Completed and interrupted sessions appear here.</p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {focusSessions.slice(0, 15).map((s) => (
                  <div
                    key={s.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-stone-800 dark:text-stone-200 truncate">
                        {s.taskTitleSnapshot || 'Unassigned session'}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400">
                        {s.projectNameSnapshot || 'No project'} · {SESSION_LABELS[s.sessionType]} ·{' '}
                        {new Date(s.startedAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-medium tabular-nums text-stone-700 dark:text-stone-300">
                        {formatDurationSeconds(s.actualDuration)}
                      </div>
                      <div className="text-[10px] capitalize text-stone-400">{s.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
