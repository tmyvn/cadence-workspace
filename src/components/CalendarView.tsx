import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Flag,
  Info,
  Play,
  Plus,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Unplug,
} from 'lucide-react';
import {
  CalendarDisplayMode,
  ExternalCalendarEvent,
  FocusSession,
  GoogleCalendarConnection,
  Project,
  Task,
} from '../types';
import {
  addDays,
  addMonths,
  formatFullDate,
  formatMonthYear,
  formatTimeDisplay,
  formatWeekdayShort,
  getMonthGridDates,
  getTodayKey,
  getWeekDates,
  isOverdueDate,
  parseLocalDate,
  timeToMinutes,
  toLocalDateKey,
} from '../utils/dates';
import { ModalShell, ProjectDot } from './ui';

interface CalendarViewProps {
  projects: Project[];
  tasks: Task[];
  focusSessions: FocusSession[];
  selectedProjectId: string | 'all';
  displayMode: CalendarDisplayMode;
  onChangeDisplayMode: (mode: CalendarDisplayMode) => void;
  googleCalendar: GoogleCalendarConnection;
  oauthConfigured: boolean;
  externalEvents: ExternalCalendarEvent[];
  showFocusBlocks: boolean;
  onToggleShowFocusBlocks: () => void;
  onConnectGoogleOAuth: (scope: 'readonly' | 'events') => void;
  onEnableDemoMode: () => void;
  onDisconnectCalendar: () => void;
  onRefreshCalendar: () => void | Promise<void>;
  onToggleCalendarSelection: (calendarId: string) => void;
  onSetCalendarScope: (scope: 'readonly' | 'events') => void;
  onOpenTask: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onQuickCreateTaskOnDate: (dateKey: string) => void;
}

const HOURS = Array.from({ length: 15 }, (_, i) => i + 7); // 07:00 to 21:00

export function CalendarView({
  projects,
  tasks,
  focusSessions,
  selectedProjectId,
  displayMode,
  onChangeDisplayMode,
  googleCalendar,
  oauthConfigured,
  externalEvents,
  showFocusBlocks,
  onToggleShowFocusBlocks,
  onConnectGoogleOAuth,
  onEnableDemoMode,
  onDisconnectCalendar,
  onRefreshCalendar,
  onToggleCalendarSelection,
  onSetCalendarScope,
  onOpenTask,
  onStartFocus,
  onQuickCreateTaskOnDate,
}: CalendarViewProps) {
  const today = getTodayKey();
  const [anchorDate, setAnchorDate] = useState<string>(today);
  const [showCalPanel, setShowCalPanel] = useState<boolean>(true);
  const [selectedExternalEvent, setSelectedExternalEvent] =
    useState<ExternalCalendarEvent | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isConnected =
    googleCalendar.status === 'connected' ||
    googleCalendar.status === 'demo_connected';

  const selectedCalendarIds = useMemo(
    () =>
      new Set(
        googleCalendar.calendars.filter((c) => c.selected).map((c) => c.id)
      ),
    [googleCalendar.calendars]
  );

  const calendarMap = useMemo(() => {
    const map = new Map<string, (typeof googleCalendar.calendars)[number]>();
    googleCalendar.calendars.forEach((c) => map.set(c.id, c));
    return map;
  }, [googleCalendar.calendars]);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.inInbox || t.status === 'archived') return false;
      if (selectedProjectId !== 'all' && t.projectId !== selectedProjectId) {
        return false;
      }
      return Boolean(t.scheduledDate || t.dueDate);
    });
  }, [tasks, selectedProjectId]);

  const visibleExternalEvents = useMemo(() => {
    if (!isConnected) return [];
    return externalEvents.filter(
      (ev) =>
        ev.source === 'google_external' && selectedCalendarIds.has(ev.calendarId)
    );
  }, [isConnected, externalEvents, selectedCalendarIds]);

  const visibleFocusBlocks = useMemo(() => {
    if (!showFocusBlocks) return [];
    return focusSessions.filter((s) => {
      if (s.sessionType !== 'focus' || s.status === 'cancelled') return false;
      if (selectedProjectId !== 'all' && s.projectId !== selectedProjectId) {
        return false;
      }
      return true;
    });
  }, [showFocusBlocks, focusSessions, selectedProjectId]);

  function navigate(direction: -1 | 1) {
    if (displayMode === 'month') {
      setAnchorDate((d) => addMonths(d, direction));
    } else if (displayMode === 'week') {
      setAnchorDate((d) => addDays(d, direction * 7));
    } else {
      setAnchorDate((d) => addDays(d, direction));
    }
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await onRefreshCalendar();
    } finally {
      setTimeout(() => setIsRefreshing(false), 300);
    }
  }

  function getItemsForDate(dateKey: string) {
    const scheduledTasks = visibleTasks.filter(
      (t) => t.scheduledDate === dateKey
    );
    const deadlines = visibleTasks.filter(
      (t) => t.dueDate === dateKey && t.scheduledDate !== dateKey
    );
    const gcalEvents = visibleExternalEvents.filter((ev) => ev.date === dateKey);
    const focusBlocks = visibleFocusBlocks.filter(
      (fs) => toLocalDateKey(new Date(fs.startedAt)) === dateKey
    );
    return { scheduledTasks, deadlines, gcalEvents, focusBlocks };
  }

  const periodLabel = useMemo(() => {
    if (displayMode === 'month') return formatMonthYear(anchorDate);
    if (displayMode === 'day') return formatFullDate(anchorDate);
    const week = getWeekDates(anchorDate);
    const first = parseLocalDate(week[0]);
    const last = parseLocalDate(week[6]);
    return `${first.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    })} – ${last.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
  }, [anchorDate, displayMode]);

  return (
    <div className="space-y-4">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
            aria-label="Previous"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(today)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
            aria-label="Next"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <h3 className="ml-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            {periodLabel}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 px-2 py-1 rounded-md bg-stone-100 dark:bg-stone-900">
            <Clock className="w-3 h-3" />
            {googleCalendar.timeZone}
          </span>

          <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-100/70 dark:bg-stone-900 p-0.5 text-xs">
            {(['month', 'week', 'day'] as CalendarDisplayMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeDisplayMode(m)}
                className={`px-2.5 py-1 rounded-md font-medium capitalize transition-colors ${
                  displayMode === m
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800 dark:text-stone-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCalPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              showCalPanel
                ? 'border-stone-300 bg-stone-100 text-stone-900 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100'
                : 'border-stone-200 bg-white text-stone-600 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Calendars
          </button>
        </div>
      </div>

      {/* Main layout */}
      <div
        className={`grid gap-4 items-start ${
          showCalPanel ? 'grid-cols-1 lg:grid-cols-[1fr_270px]' : 'grid-cols-1'
        }`}
      >
        <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
          {displayMode === 'month' && (
            <MonthGrid
              anchorDate={anchorDate}
              today={today}
              getItemsForDate={getItemsForDate}
              calendarMap={calendarMap}
              projectMap={projectMap}
              onOpenTask={onOpenTask}
              onSelectExternal={setSelectedExternalEvent}
              onQuickCreate={onQuickCreateTaskOnDate}
              onSelectDay={(d) => {
                setAnchorDate(d);
                onChangeDisplayMode('day');
              }}
            />
          )}

          {displayMode === 'week' && (
            <WeekDayTimeGrid
              dates={getWeekDates(anchorDate)}
              today={today}
              getItemsForDate={getItemsForDate}
              calendarMap={calendarMap}
              projectMap={projectMap}
              onOpenTask={onOpenTask}
              onStartFocus={onStartFocus}
              onSelectExternal={setSelectedExternalEvent}
              onQuickCreate={onQuickCreateTaskOnDate}
            />
          )}

          {displayMode === 'day' && (
            <WeekDayTimeGrid
              dates={[anchorDate]}
              today={today}
              getItemsForDate={getItemsForDate}
              calendarMap={calendarMap}
              projectMap={projectMap}
              onOpenTask={onOpenTask}
              onStartFocus={onStartFocus}
              onSelectExternal={setSelectedExternalEvent}
              onQuickCreate={onQuickCreateTaskOnDate}
            />
          )}
        </div>

        {/* Compact Google Calendar Selection & Connection Panel */}
        {showCalPanel && (
          <aside className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Google Calendar
                </span>
                {isConnected ? (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      googleCalendar.mode === 'oauth'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {googleCalendar.mode === 'oauth' ? 'Connected' : 'Demo Mode'}
                  </span>
                ) : (
                  <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400">
                    Not connected
                  </span>
                )}
              </div>

              {googleCalendar.errorMessage && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 p-2 rounded-lg">
                  {googleCalendar.errorMessage}
                </p>
              )}

              {!isConnected ? (
                <div className="space-y-2.5 text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                  {oauthConfigured ? (
                    <>
                      <p>
                        Connect your Google account with read-only access first to view your calendars alongside tasks.
                      </p>
                      <button
                        type="button"
                        onClick={() => onConnectGoogleOAuth('readonly')}
                        className="w-full px-3 py-2 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90"
                      >
                        Connect Google Calendar
                      </button>
                    </>
                  ) : (
                    <>
                      <p>
                        Google OAuth credentials are not configured yet (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`). See README.md for setup.
                      </p>
                      <button
                        type="button"
                        onClick={onEnableDemoMode}
                        className="w-full px-3 py-2 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90"
                      >
                        Enable Demonstration Mode
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs text-stone-600 dark:text-stone-400">
                    <div className="font-medium text-stone-800 dark:text-stone-200 truncate">
                      {googleCalendar.accountEmail}
                    </div>
                    {googleCalendar.lastSyncedAt && (
                      <div className="text-[11px] text-stone-400 mt-0.5">
                        Synced{' '}
                        {new Date(googleCalendar.lastSyncedAt).toLocaleTimeString(
                          [],
                          { hour: '2-digit', minute: '2-digit' }
                        )}
                      </div>
                    )}
                  </div>

                  {/* Scope status / upgrade */}
                  <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-700 dark:text-stone-300">
                      <Shield className="w-3.5 h-3.5 text-stone-400" />
                      Authorisation scope
                    </div>
                    {googleCalendar.mode === 'oauth' ? (
                      googleCalendar.scopeLevel === 'events' ? (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Read + task event creation enabled (`calendar.events`).
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            Read-only (`calendar.readonly`). Grant event editing to schedule tasks into Google Calendar.
                          </p>
                          <button
                            type="button"
                            onClick={() => onConnectGoogleOAuth('events')}
                            className="w-full px-2.5 py-1.5 rounded-md bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 text-[11px] font-medium"
                          >
                            Enable event creation scope
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="grid grid-cols-2 gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onSetCalendarScope('readonly')}
                          className={`px-2 py-1 rounded border font-medium ${
                            googleCalendar.scopeLevel === 'readonly'
                              ? 'bg-white dark:bg-stone-800 border-stone-400 text-stone-900 dark:text-stone-100'
                              : 'border-transparent text-stone-500 hover:text-stone-800 dark:text-stone-400'
                          }`}
                        >
                          Read-only
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetCalendarScope('events')}
                          className={`px-2 py-1 rounded border font-medium ${
                            googleCalendar.scopeLevel === 'events'
                              ? 'bg-white dark:bg-stone-800 border-stone-400 text-stone-900 dark:text-stone-100'
                              : 'border-transparent text-stone-500 hover:text-stone-800 dark:text-stone-400'
                          }`}
                        >
                          + Create events
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Calendar selection list */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                      Selected calendars
                    </div>
                    {googleCalendar.calendars.map((cal) => (
                      <label
                        key={cal.id}
                        className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer py-0.5"
                      >
                        <input
                          type="checkbox"
                          checked={cal.selected}
                          onChange={() => onToggleCalendarSelection(cal.id)}
                          className="rounded border-stone-300"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cal.color }}
                        />
                        <span className="truncate flex-1">{cal.summary}</span>
                        {cal.accessRole === 'reader' && (
                          <span className="text-[10px] text-stone-400">RO</span>
                        )}
                      </label>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          isRefreshing ? 'animate-spin' : ''
                        }`}
                      />
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={onDisconnectCalendar}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-rose-600 dark:hover:text-rose-400"
                      title="Disconnect"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      Disconnect
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Application display
              </div>
              <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showFocusBlocks}
                  onChange={onToggleShowFocusBlocks}
                  className="rounded border-stone-300"
                />
                <span>Completed focus sessions</span>
              </label>

              <div className="pt-2 space-y-1.5 text-[11px] text-stone-500 dark:text-stone-400">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded border border-stone-400 bg-white dark:bg-stone-900 inline-block" />
                  <span>Scheduled work task</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded border border-dashed border-stone-400 inline-block" />
                  <span>Task deadline (all-day)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-blue-100 dark:bg-blue-950/70 inline-block" />
                  <span>External Google Calendar event</span>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Read-only External Event Detail Modal */}
      <ModalShell
        open={Boolean(selectedExternalEvent)}
        onClose={() => setSelectedExternalEvent(null)}
        title={selectedExternalEvent?.title || 'Calendar event'}
        subtitle="External Google Calendar event (read-only in workspace)"
        maxWidth="max-w-md"
      >
        {selectedExternalEvent && (
          <div className="space-y-3 text-xs text-stone-600 dark:text-stone-300">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-stone-400" />
              <span>
                {formatFullDate(selectedExternalEvent.date)}
                {selectedExternalEvent.isAllDay
                  ? ' · All day'
                  : selectedExternalEvent.startTime
                  ? ` · ${formatTimeDisplay(selectedExternalEvent.startTime)}${
                      selectedExternalEvent.endTime
                        ? ` – ${formatTimeDisplay(selectedExternalEvent.endTime)}`
                        : ''
                    }`
                  : ''}
              </span>
            </div>
            {selectedExternalEvent.location && (
              <div className="text-stone-500 dark:text-stone-400">
                Location: {selectedExternalEvent.location}
              </div>
            )}
            {selectedExternalEvent.description && (
              <p className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800">
                {selectedExternalEvent.description}
              </p>
            )}
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-stone-50 dark:bg-stone-950 text-[11px] text-stone-500 dark:text-stone-400">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                External Google Calendar events appear alongside your tasks for planning visibility and do not automatically become tasks.
              </span>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedExternalEvent(null)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 text-xs font-medium"
              >
                <ExternalLink className="w-3 h-3 hidden" />
                Close
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

/* ---------- Month View Grid ---------- */
function MonthGrid({
  anchorDate,
  today,
  getItemsForDate,
  calendarMap,
  projectMap,
  onOpenTask,
  onSelectExternal,
  onQuickCreate,
  onSelectDay,
}: {
  anchorDate: string;
  today: string;
  getItemsForDate: (d: string) => {
    scheduledTasks: Task[];
    deadlines: Task[];
    gcalEvents: ExternalCalendarEvent[];
    focusBlocks: FocusSession[];
  };
  calendarMap: Map<string, { color: string; summary: string }>;
  projectMap: Map<string, Project>;
  onOpenTask: (t: Task) => void;
  onSelectExternal: (e: ExternalCalendarEvent) => void;
  onQuickCreate: (d: string) => void;
  onSelectDay: (d: string) => void;
}) {
  const cells = useMemo(() => getMonthGridDates(anchorDate), [anchorDate]);
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div>
      <div className="grid grid-cols-7 border-b border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40">
        {weekdays.map((wd) => (
          <div
            key={wd}
            className="px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400"
          >
            {wd}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 divide-x divide-y divide-stone-200/80 dark:divide-stone-800/80">
        {cells.map(({ dateKey, inCurrentMonth }) => {
          const isToday = dateKey === today;
          const dayNum = parseLocalDate(dateKey).getDate();
          const { scheduledTasks, deadlines, gcalEvents } =
            getItemsForDate(dateKey);

          return (
            <div
              key={dateKey}
              className={`min-h-[108px] p-1.5 flex flex-col gap-1 group ${
                inCurrentMonth
                  ? 'bg-white dark:bg-stone-900'
                  : 'bg-stone-50/60 dark:bg-stone-950/40 text-stone-400'
              }`}
            >
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => onSelectDay(dateKey)}
                  className={`text-xs font-medium w-6 h-6 rounded-full flex items-center justify-center tabular-nums ${
                    isToday
                      ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                      : inCurrentMonth
                      ? 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      : 'text-stone-400 dark:text-stone-600'
                  }`}
                >
                  {dayNum}
                </button>
                <button
                  type="button"
                  onClick={() => onQuickCreate(dateKey)}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 transition-opacity"
                  title="Schedule task on this date"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1 overflow-hidden">
                {gcalEvents.slice(0, 2).map((ev) => {
                  const cal = calendarMap.get(ev.calendarId);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectExternal(ev)}
                      className="w-full text-left px-1.5 py-0.5 rounded text-[11px] truncate bg-blue-50/90 text-blue-900 dark:bg-blue-950/50 dark:text-blue-200 flex items-center gap-1 hover:brightness-95"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: cal?.color || '#3B82F6' }}
                      />
                      {ev.startTime && (
                        <span className="text-[10px] opacity-75 shrink-0 tabular-nums">
                          {formatTimeDisplay(ev.startTime)}
                        </span>
                      )}
                      <span className="truncate">{ev.title}</span>
                    </button>
                  );
                })}

                {scheduledTasks.slice(0, 2).map((task) => {
                  const proj = task.projectId
                    ? projectMap.get(task.projectId)
                    : undefined;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className={`w-full text-left px-1.5 py-0.5 rounded border text-[11px] truncate flex items-center gap-1 ${
                        task.status === 'done'
                          ? 'border-stone-200 dark:border-stone-800 text-stone-400 line-through'
                          : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {proj && <ProjectDot color={proj.color} size="xs" />}
                      {task.scheduledStartTime && (
                        <span className="text-[10px] text-stone-400 shrink-0 tabular-nums">
                          {formatTimeDisplay(task.scheduledStartTime)}
                        </span>
                      )}
                      <span className="truncate">{task.title}</span>
                    </button>
                  );
                })}

                {deadlines.slice(0, 2).map((task) => {
                  const overdue = isOverdueDate(task.dueDate, task.status);
                  return (
                    <button
                      key={`dl-${task.id}`}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className={`w-full text-left px-1.5 py-0.5 rounded border border-dashed text-[11px] truncate flex items-center gap-1 ${
                        overdue
                          ? 'border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-300'
                          : task.status === 'done'
                          ? 'border-stone-200 text-stone-400 line-through dark:border-stone-800'
                          : 'border-stone-300 text-stone-600 dark:border-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <Flag className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{task.title}</span>
                    </button>
                  );
                })}

                {gcalEvents.length + scheduledTasks.length + deadlines.length >
                  5 && (
                  <button
                    type="button"
                    onClick={() => onSelectDay(dateKey)}
                    className="text-[10px] text-stone-400 hover:text-stone-700 px-1"
                  >
                    + more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Week & Day Time Grid ---------- */
function WeekDayTimeGrid({
  dates,
  today,
  getItemsForDate,
  calendarMap,
  projectMap,
  onOpenTask,
  onStartFocus,
  onSelectExternal,
  onQuickCreate,
}: {
  dates: string[];
  today: string;
  getItemsForDate: (d: string) => {
    scheduledTasks: Task[];
    deadlines: Task[];
    gcalEvents: ExternalCalendarEvent[];
    focusBlocks: FocusSession[];
  };
  calendarMap: Map<string, { color: string; summary: string }>;
  projectMap: Map<string, Project>;
  onOpenTask: (t: Task) => void;
  onStartFocus: (t: Task) => void;
  onSelectExternal: (e: ExternalCalendarEvent) => void;
  onQuickCreate: (d: string) => void;
}) {
  const isDayMode = dates.length === 1;
  const HOUR_HEIGHT = 48;
  const START_HOUR = HOURS[0];

  function topPxForTime(timeHHMM: string): number {
    const mins = timeToMinutes(timeHHMM) - START_HOUR * 60;
    return Math.max(0, (mins / 60) * HOUR_HEIGHT);
  }

  function heightPxForDuration(durationMinutes: number): number {
    return Math.max(24, (durationMinutes / 60) * HOUR_HEIGHT);
  }

  return (
    <div className="overflow-x-auto">
      <div className={isDayMode ? 'min-w-[360px]' : 'min-w-[760px]'}>
        <div
          className="grid border-b border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40"
          style={{
            gridTemplateColumns: `56px repeat(${dates.length}, minmax(0, 1fr))`,
          }}
        >
          <div className="p-2 border-r border-stone-200 dark:border-stone-800" />
          {dates.map((dateKey) => {
            const isToday = dateKey === today;
            const d = parseLocalDate(dateKey);
            return (
              <div
                key={dateKey}
                className="px-2.5 py-2 border-r last:border-r-0 border-stone-200/80 dark:border-stone-800 flex items-center justify-between"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    {formatWeekdayShort(dateKey)}
                  </span>
                  <span
                    className={`text-xs font-semibold w-6 h-6 rounded-full flex items-center justify-center tabular-nums ${
                      isToday
                        ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                        : 'text-stone-800 dark:text-stone-200'
                    }`}
                  >
                    {d.getDate()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickCreate(dateKey)}
                  className="p-1 rounded text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                  title="Schedule task on this date"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* All-day & Deadlines band */}
        <div
          className="grid border-b border-stone-200 dark:border-stone-800 bg-stone-50/30 dark:bg-stone-950/20"
          style={{
            gridTemplateColumns: `56px repeat(${dates.length}, minmax(0, 1fr))`,
          }}
        >
          <div className="px-1.5 py-2 text-[10px] text-stone-400 text-right border-r border-stone-200 dark:border-stone-800">
            All day / Due
          </div>
          {dates.map((dateKey) => {
            const { scheduledTasks, deadlines, gcalEvents, focusBlocks } =
              getItemsForDate(dateKey);
            const allDayGcal = gcalEvents.filter(
              (e) => e.isAllDay || !e.startTime
            );
            const untimedTasks = scheduledTasks.filter(
              (t) => !t.scheduledStartTime
            );

            return (
              <div
                key={`ad-${dateKey}`}
                className="p-1.5 border-r last:border-r-0 border-stone-200/80 dark:border-stone-800 space-y-1 min-h-[38px]"
              >
                {allDayGcal.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectExternal(ev)}
                    className="w-full text-left px-1.5 py-0.5 rounded text-[11px] truncate bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200"
                  >
                    {ev.title}
                  </button>
                ))}
                {untimedTasks.map((task) => {
                  const proj = task.projectId
                    ? projectMap.get(task.projectId)
                    : undefined;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className="w-full text-left px-1.5 py-0.5 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-[11px] truncate flex items-center gap-1 text-stone-800 dark:text-stone-200"
                    >
                      {proj && <ProjectDot color={proj.color} size="xs" />}
                      <span className="truncate">{task.title}</span>
                    </button>
                  );
                })}
                {deadlines.map((task) => {
                  const overdue = isOverdueDate(task.dueDate, task.status);
                  return (
                    <button
                      key={`dl-${task.id}`}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className={`w-full text-left px-1.5 py-0.5 rounded border border-dashed text-[11px] truncate flex items-center gap-1 ${
                        overdue
                          ? 'border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-300'
                          : task.status === 'done'
                          ? 'border-stone-200 text-stone-400 line-through'
                          : 'border-stone-300 text-stone-600 dark:border-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <Flag className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">Due: {task.title}</span>
                    </button>
                  );
                })}
                {focusBlocks.length > 0 && (
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-400 px-1 flex items-center gap-1">
                    <Check className="w-2.5 h-2.5" />
                    {focusBlocks.length} focus session
                    {focusBlocks.length > 1 ? 's' : ''}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Hourly Grid */}
        <div
          className="grid relative"
          style={{
            gridTemplateColumns: `56px repeat(${dates.length}, minmax(0, 1fr))`,
          }}
        >
          <div className="border-r border-stone-200 dark:border-stone-800">
            {HOURS.map((hour) => (
              <div
                key={hour}
                style={{ height: `${HOUR_HEIGHT}px` }}
                className="pr-2 pt-0.5 text-right text-[10px] text-stone-400 tabular-nums border-b border-stone-100 dark:border-stone-800/50"
              >
                {formatTimeDisplay(`${hour < 10 ? '0' : ''}${hour}:00`)}
              </div>
            ))}
          </div>

          {dates.map((dateKey) => {
            const { scheduledTasks, gcalEvents } = getItemsForDate(dateKey);
            const timedTasks = scheduledTasks.filter((t) =>
              Boolean(t.scheduledStartTime)
            );
            const timedGcal = gcalEvents.filter(
              (e) => !e.isAllDay && Boolean(e.startTime)
            );

            return (
              <div
                key={`col-${dateKey}`}
                className="relative border-r last:border-r-0 border-stone-200/80 dark:border-stone-800"
                style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
              >
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="border-b border-stone-100 dark:border-stone-800/50"
                  />
                ))}

                {timedGcal.map((ev) => {
                  const cal = calendarMap.get(ev.calendarId);
                  const startMins = timeToMinutes(ev.startTime!);
                  const endMins = ev.endTime
                    ? timeToMinutes(ev.endTime)
                    : startMins + 45;
                  const duration = Math.max(20, endMins - startMins);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectExternal(ev)}
                      style={{
                        top: `${topPxForTime(ev.startTime!)}px`,
                        height: `${heightPxForDuration(duration)}px`,
                        borderLeftColor: cal?.color || '#3B82F6',
                      }}
                      className="absolute left-1 right-1 px-2 py-1 rounded-md bg-blue-50/95 dark:bg-blue-950/60 border-l-[3px] text-left overflow-hidden hover:brightness-95 z-10"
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

                {timedTasks.map((task) => {
                  const proj = task.projectId
                    ? projectMap.get(task.projectId)
                    : undefined;
                  const duration = task.estimatedDuration || 45;
                  return (
                    <div
                      key={task.id}
                      onClick={() => onOpenTask(task)}
                      style={{
                        top: `${topPxForTime(task.scheduledStartTime!)}px`,
                        height: `${heightPxForDuration(duration)}px`,
                      }}
                      className={`absolute left-1.5 right-1.5 px-2 py-1 rounded-md border bg-white dark:bg-stone-900 shadow-xs cursor-pointer overflow-hidden z-20 flex flex-col justify-between ${
                        task.status === 'done'
                          ? 'border-stone-200 dark:border-stone-800 opacity-65'
                          : 'border-stone-300 dark:border-stone-700 hover:border-stone-500'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          {proj && <ProjectDot color={proj.color} size="xs" />}
                          <span
                            className={`text-[11px] font-medium truncate ${
                              task.status === 'done'
                                ? 'line-through text-stone-400'
                                : 'text-stone-900 dark:text-stone-100'
                            }`}
                          >
                            {task.title}
                          </span>
                        </div>
                        {task.status !== 'done' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onStartFocus(task);
                            }}
                            className="p-0.5 rounded text-stone-400 hover:text-indigo-600"
                            title="Start Focus"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                        <span>
                          {formatTimeDisplay(task.scheduledStartTime!)} ·{' '}
                          {duration}m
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
            );
          })}
        </div>
      </div>
    </div>
  );
}
