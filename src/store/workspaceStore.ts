import {
  ActiveFocusState,
  AppSettings,
  ExternalCalendarEvent,
  FocusSession,
  FocusSessionType,
  GoogleCalendarConnection,
  Project,
  Task,
  TaskStatus,
  UiPreferences,
  WeeklyReviewNote,
} from '../types';
import {
  createDefaultSettings,
  createDefaultUiPreferences,
  createDemoExternalEvents,
  createDemoGoogleCalendars,
  createDisconnectedGoogleCalendar,
  createSeedFocusSessions,
  createSeedProjects,
  createSeedReviewNotes,
  createSeedTasks,
} from '../data/seedData';
import { addMinutesToTime, getDetectedTimeZone } from '../utils/dates';

/**
 * Modular localStorage keys (v2 fresh schema) keeping clean separation between:
 * 1. Local tasks & projects (including resources & deliverables)
 * 2. Focus session history & active timestamped timer state
 * 3. External Google Calendar connection & cached events
 * 4. Settings & UI view preferences
 */
export const STORAGE_KEYS = {
  LOCAL_WORK: 'cadence_local_work_v2',
  FOCUS_HISTORY: 'cadence_focus_history_v2',
  ACTIVE_FOCUS: 'cadence_active_focus_v2',
  GOOGLE_CALENDAR: 'cadence_google_calendar_v2',
  SETTINGS: 'cadence_settings_v2',
  UI_PREFS: 'cadence_ui_prefs_v2',
  REVIEW_NOTES: 'cadence_review_notes_v2',
} as const;

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Status migration rule required by spec:
 * - Legacy 'next' -> 'todo'
 * - Legacy 'completed' -> 'done'
 */
export function migrateTaskStatus(rawStatus: string): TaskStatus {
  const normalized = (rawStatus || '').toLowerCase().trim();
  if (normalized === 'next' || normalized === 'to do' || normalized === 'todo') return 'todo';
  if (normalized === 'in_progress' || normalized === 'in progress' || normalized === 'doing') return 'in_progress';
  if (normalized === 'completed' || normalized === 'done') return 'done';
  if (normalized === 'archived') return 'archived';
  return 'todo';
}

export function migrateTasksArray(rawTasks: unknown[]): Task[] {
  return rawTasks.map((item) => {
    const t = item as Record<string, unknown>;
    const migratedStatus = migrateTaskStatus(String(t.status ?? 'todo'));
    return {
      ...(t as unknown as Task),
      status: migratedStatus,
      inInbox: Boolean(t.inInbox),
      priority: (t.priority as Task['priority']) || 'none',
      calendarSyncStatus:
        (t.calendarSyncStatus as Task['calendarSyncStatus']) ||
        (t.googleEventId ? 'synced' : 'not_synced'),
    };
  });
}

export function migrateProjectsArray(rawProjects: unknown[]): Project[] {
  return rawProjects.map((item) => {
    const p = item as Record<string, unknown>;
    return {
      ...(p as unknown as Project),
      resources: Array.isArray(p.resources) ? p.resources : [],
      deliverables: Array.isArray(p.deliverables) ? p.deliverables : [],
    };
  });
}

function safeReadJson<T>(key: string): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function createIdleActiveFocus(
  settings: AppSettings,
  sessionType: FocusSessionType = 'focus'
): ActiveFocusState {
  const plannedDuration = getPlannedDurationSeconds(sessionType, settings);
  return {
    sessionId: null,
    taskId: null,
    projectId: null,
    sessionType,
    plannedDuration,
    status: 'idle',
    startedAtMs: null,
    targetEndMs: null,
    remainingMsWhenPaused: plannedDuration * 1000,
    accumulatedActiveMs: 0,
    lastResumedAtMs: null,
    completedFocusCountInCycle: 0,
    recordedForSessionId: null,
  };
}

export function getPlannedDurationSeconds(
  sessionType: FocusSessionType,
  settings: AppSettings
): number {
  if (sessionType === 'short_break') return Math.max(1, settings.shortBreakMinutes) * 60;
  if (sessionType === 'long_break') return Math.max(1, settings.longBreakMinutes) * 60;
  return Math.max(1, settings.focusMinutes) * 60;
}

export function computeRemainingMs(
  active: ActiveFocusState,
  nowMs: number = Date.now()
): number {
  if (active.status === 'running' && active.targetEndMs !== null) {
    return Math.max(0, active.targetEndMs - nowMs);
  }
  if (active.status === 'finished') return 0;
  return Math.max(0, active.remainingMsWhenPaused);
}

export function computeElapsedActiveSeconds(
  active: ActiveFocusState,
  nowMs: number = Date.now()
): number {
  let totalMs = active.accumulatedActiveMs;
  if (active.status === 'running' && active.lastResumedAtMs !== null) {
    const capMs =
      active.targetEndMs !== null ? Math.min(nowMs, active.targetEndMs) : nowMs;
    totalMs += Math.max(0, capMs - active.lastResumedAtMs);
  }
  return Math.min(active.plannedDuration, Math.max(0, Math.round(totalMs / 1000)));
}

export function hasCalendarSyncFieldsChanged(prev: Task, next: Task): boolean {
  return (
    prev.title !== next.title ||
    prev.notes !== next.notes ||
    prev.scheduledDate !== next.scheduledDate ||
    prev.scheduledStartTime !== next.scheduledStartTime ||
    prev.estimatedDuration !== next.estimatedDuration
  );
}

export function buildSyncedEventFromTask(
  task: Task,
  calendarId: string,
  timeZone: string,
  existingEventId?: string
): ExternalCalendarEvent {
  const date = task.scheduledDate || task.dueDate || new Date().toISOString().slice(0, 10);
  const isTimed = Boolean(task.scheduledStartTime);
  const duration = task.estimatedDuration || 30;
  return {
    id: existingEventId || generateId('gcal-evt'),
    calendarId,
    title: task.title,
    date,
    startTime: isTimed ? task.scheduledStartTime : undefined,
    endTime:
      isTimed && task.scheduledStartTime
        ? addMinutesToTime(task.scheduledStartTime, duration)
        : undefined,
    isAllDay: !isTimed,
    description: task.notes || 'Scheduled from Cadence workspace',
    timeZone,
    source: 'synced_task',
    linkedTaskId: task.id,
  };
}

export interface PersistedWorkspaceSnapshot {
  projects: Project[];
  tasks: Task[];
  focusSessions: FocusSession[];
  activeFocus: ActiveFocusState;
  googleCalendar: GoogleCalendarConnection;
  externalEvents: ExternalCalendarEvent[];
  settings: AppSettings;
  uiPrefs: UiPreferences;
  reviewNotes: WeeklyReviewNote[];
}

export function loadWorkspaceSnapshot(): PersistedWorkspaceSnapshot {
  const settings = {
    ...createDefaultSettings(),
    ...(safeReadJson<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS) || {}),
  };
  const rawUiPrefs = safeReadJson<Partial<UiPreferences>>(STORAGE_KEYS.UI_PREFS) || {};
  const validSections = new Set(['today', 'projects', 'review', 'settings']);
  const activeSection =
    rawUiPrefs.activeSection && validSections.has(rawUiPrefs.activeSection)
      ? rawUiPrefs.activeSection
      : 'today';
  const uiPrefs: UiPreferences = {
    ...createDefaultUiPreferences(),
    ...rawUiPrefs,
    activeSection,
  };

  const storedWork = safeReadJson<{ projects: unknown[]; tasks: unknown[] }>(
    STORAGE_KEYS.LOCAL_WORK
  );
  const projects = storedWork?.projects
    ? migrateProjectsArray(storedWork.projects)
    : createSeedProjects();
  const tasks = storedWork?.tasks
    ? migrateTasksArray(storedWork.tasks)
    : createSeedTasks();

  const focusSessions =
    safeReadJson<FocusSession[]>(STORAGE_KEYS.FOCUS_HISTORY) ??
    createSeedFocusSessions();
  const storedActive = safeReadJson<ActiveFocusState>(STORAGE_KEYS.ACTIVE_FOCUS);
  const activeFocus = storedActive ? storedActive : createIdleActiveFocus(settings);

  const storedGcal = safeReadJson<{
    connection: GoogleCalendarConnection;
    events: ExternalCalendarEvent[];
  }>(STORAGE_KEYS.GOOGLE_CALENDAR);

  const googleCalendar =
    storedGcal?.connection ?? createDisconnectedGoogleCalendar();
  const externalEvents = storedGcal?.events ?? [];

  const reviewNotes =
    safeReadJson<WeeklyReviewNote[]>(STORAGE_KEYS.REVIEW_NOTES) ??
    createSeedReviewNotes();

  return {
    projects,
    tasks,
    focusSessions,
    activeFocus,
    googleCalendar,
    externalEvents,
    settings,
    uiPrefs,
    reviewNotes,
  };
}

export function saveLocalWork(projects: Project[], tasks: Task[]): void {
  safeWriteJson(STORAGE_KEYS.LOCAL_WORK, { projects, tasks });
}

export function saveFocusHistory(sessions: FocusSession[]): void {
  safeWriteJson(STORAGE_KEYS.FOCUS_HISTORY, sessions);
}

export function saveActiveFocus(active: ActiveFocusState): void {
  safeWriteJson(STORAGE_KEYS.ACTIVE_FOCUS, active);
}

export function saveGoogleCalendarState(
  connection: GoogleCalendarConnection,
  events: ExternalCalendarEvent[]
): void {
  safeWriteJson(STORAGE_KEYS.GOOGLE_CALENDAR, { connection, events });
}

export function saveSettings(settings: AppSettings): void {
  safeWriteJson(STORAGE_KEYS.SETTINGS, settings);
}

export function saveUiPrefs(prefs: UiPreferences): void {
  safeWriteJson(STORAGE_KEYS.UI_PREFS, prefs);
}

export function saveReviewNotes(notes: WeeklyReviewNote[]): void {
  safeWriteJson(STORAGE_KEYS.REVIEW_NOTES, notes);
}

export function enableDemoCalendarConnection(
  existingEvents: ExternalCalendarEvent[]
): { connection: GoogleCalendarConnection; events: ExternalCalendarEvent[] } {
  const tz = getDetectedTimeZone();
  const calendars = createDemoGoogleCalendars(tz);
  const demoExtEvents = createDemoExternalEvents(tz);
  const syncedTaskEvents = existingEvents.filter((e) => e.source === 'synced_task');
  return {
    connection: {
      status: 'demo_connected',
      mode: 'demo',
      accountEmail: 'demo.user@gmail.com (Demo Mode)',
      timeZone: tz,
      scopeLevel: 'events',
      calendars,
      lastSyncedAt: new Date().toISOString(),
      errorMessage: null,
    },
    events: [...demoExtEvents, ...syncedTaskEvents],
  };
}

export function clearAllWorkspaceStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  Object.values(STORAGE_KEYS).forEach((k) => window.localStorage.removeItem(k));
}

export function getProjectProgress(
  projectId: string,
  tasks: Task[]
): { done: number; total: number; percent: number } {
  const activeTasks = tasks.filter(
    (t) => t.projectId === projectId && !t.inInbox && t.status !== 'archived'
  );
  const done = activeTasks.filter((t) => t.status === 'done').length;
  const total = activeTasks.length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { done, total, percent };
}
