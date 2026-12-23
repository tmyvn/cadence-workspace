export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'archived';

export type TaskPriority = 'none' | 'low' | 'medium' | 'high';

export type CalendarSyncStatus = 'not_synced' | 'synced' | 'needs_update' | 'error';

export type ProjectStatus = 'active' | 'completed' | 'archived';

export type DeliverableStatus = 'planned' | 'in_progress' | 'delivered';

export type ProjectViewMode = 'board' | 'timeline' | 'calendar';

export type PrimarySection = 'today' | 'projects' | 'review' | 'settings';

export type CalendarDisplayMode = 'month' | 'week' | 'day';

export type TimelineZoomLevel = 'week' | 'month';

export type FocusSessionType = 'focus' | 'short_break' | 'long_break';

export type FocusSessionStatus = 'completed' | 'interrupted' | 'cancelled';

export interface ProjectResource {
  id: string;
  title: string;
  url?: string;
  note?: string;
  createdAt: string;
}

export interface ProjectDeliverable {
  id: string;
  title: string;
  status: DeliverableStatus;
  dueDate?: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
  deliveredAt?: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  color: string; // Muted accent dot color (hex)
  startDate?: string; // YYYY-MM-DD
  targetDeadline?: string; // YYYY-MM-DD
  status: ProjectStatus;
  resources: ProjectResource[];
  deliverables: ProjectDeliverable[];
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  notes?: string;
  projectId: string | null;
  inInbox: boolean; // Separate capture/processing state, NOT a Kanban column
  status: TaskStatus;
  priority: TaskPriority;
  plannedStartDate?: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD (deadline)
  scheduledDate?: string; // YYYY-MM-DD (planned working date)
  scheduledStartTime?: string; // HH:mm (optional timed working session)
  estimatedDuration?: number; // minutes (optional)
  completedAt?: string; // ISO timestamp
  googleCalendarId?: string;
  googleEventId?: string;
  calendarSyncStatus?: CalendarSyncStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitleSnapshot: string;
  projectId: string | null;
  projectNameSnapshot?: string;
  sessionType: FocusSessionType;
  plannedDuration: number; // seconds
  actualDuration: number; // seconds
  startedAt: string; // ISO timestamp
  endedAt: string; // ISO timestamp
  status: FocusSessionStatus;
}

export interface ActiveFocusState {
  sessionId: string | null;
  taskId: string | null;
  projectId: string | null;
  sessionType: FocusSessionType;
  plannedDuration: number; // seconds
  status: 'idle' | 'running' | 'paused' | 'finished';
  startedAtMs: number | null; // epoch ms when session began
  targetEndMs: number | null; // epoch ms when current run finishes
  remainingMsWhenPaused: number; // ms remaining if paused or idle
  accumulatedActiveMs: number; // active focused ms before current running segment
  lastResumedAtMs: number | null; // epoch ms when current running segment started
  completedFocusCountInCycle: number; // 0..3 -> triggers long break suggestion on 4th
  recordedForSessionId: string | null; // duplicate-prevention guard
}

export interface GoogleCalendarItem {
  id: string;
  summary: string;
  color: string;
  selected: boolean;
  primary?: boolean;
  accessRole: 'owner' | 'writer' | 'reader';
  timeZone: string;
}

export interface GoogleCalendarConnection {
  status: 'disconnected' | 'demo_connected' | 'connected' | 'error';
  mode: 'unconfigured' | 'demo' | 'oauth';
  accountEmail: string | null;
  timeZone: string;
  scopeLevel: 'none' | 'readonly' | 'events';
  calendars: GoogleCalendarItem[];
  lastSyncedAt: string | null;
  errorMessage: string | null;
}

export interface ExternalCalendarEvent {
  id: string;
  calendarId: string;
  title: string;
  date: string; // YYYY-MM-DD (local date in event timezone)
  endDate?: string; // YYYY-MM-DD (inclusive for multi-day all-day)
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  isAllDay: boolean;
  location?: string;
  description?: string;
  timeZone: string;
  source: 'google_external' | 'synced_task';
  linkedTaskId?: string;
}

export interface AppSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  soundEnabled: boolean;
  theme: 'light' | 'dark';
  defaultCalendarId: string;
  showFocusBlocksOnCalendar: boolean;
}

export interface UiPreferences {
  activeSection: PrimarySection;
  projectViewMode: ProjectViewMode;
  selectedProjectId: string | 'all';
  calendarDisplayMode: CalendarDisplayMode;
  timelineZoomLevel: TimelineZoomLevel;
  kanbanSortBy: 'default' | 'priority' | 'dueDate';
}

export interface WeeklyReviewNote {
  weekStart: string; // YYYY-MM-DD (Monday of week)
  notes: string;
  updatedAt: string;
}

export interface PendingCalendarDelete {
  task: Task;
  action: 'delete' | 'archive';
}
