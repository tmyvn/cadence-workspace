'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  FolderKanban,
  GanttChart,
  Kanban,
  Menu,
  Moon,
  Pencil,
  Play,
  Plus,
  Settings as SettingsIcon,
  Sun,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveFocusState,
  AppSettings,
  ExternalCalendarEvent,
  FocusSession,
  FocusSessionType,
  GoogleCalendarConnection,
  PendingCalendarDelete,
  PrimarySection,
  Project,
  ProjectDeliverable,
  ProjectResource,
  ProjectStatus,
  ProjectViewMode,
  Task,
  TaskStatus,
  UiPreferences,
  WeeklyReviewNote,
} from '@/types';
import {
  buildSyncedEventFromTask,
  clearAllWorkspaceStorage,
  computeElapsedActiveSeconds,
  computeRemainingMs,
  createIdleActiveFocus,
  enableDemoCalendarConnection,
  generateId,
  getPlannedDurationSeconds,
  getProjectProgress,
  hasCalendarSyncFieldsChanged,
  loadWorkspaceSnapshot,
  saveActiveFocus,
  saveFocusHistory,
  saveGoogleCalendarState,
  saveLocalWork,
  saveReviewNotes,
  saveSettings,
  saveUiPrefs,
} from '@/store/workspaceStore';
import {
  createDefaultSettings,
  createDefaultUiPreferences,
  createDisconnectedGoogleCalendar,
  createSeedFocusSessions,
  createSeedProjects,
  createSeedReviewNotes,
  createSeedTasks,
} from '@/data/seedData';
import {
  createServerCalendarEvent,
  deleteServerCalendarEvent,
  disconnectServerCalendar,
  fetchServerCalendars,
  fetchServerCalendarStatus,
  fetchServerEvents,
  patchServerCalendarEvent,
} from '@/lib/calendarClient';
import {
  formatShortDate,
  formatTimerMMSS,
  getDetectedTimeZone,
  getTodayKey,
} from '@/utils/dates';
import { ProgressBar, ProjectDot } from './ui';
import { KanbanView } from './KanbanView';
import { TimelineView } from './TimelineView';
import { CalendarView } from './CalendarView';
import { FocusModeOverlay } from './FocusModeOverlay';
import { TodayView } from './TodayView';
import { ReviewView } from './ReviewView';
import { SettingsView } from './SettingsView';
import { TaskDetailModal } from './TaskDetailModal';
import { ProjectModal } from './ProjectModal';
import { ProjectDetailsPanel } from './ProjectDetailsPanel';
import { ThisWeekPanel } from './ThisWeekPanel';
import { DeleteProjectModal } from './DeleteProjectModal';
import { CalendarDeleteModal } from './CalendarDeleteModal';

function playSoftChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function App() {
  const defaultSettings = useMemo(() => createDefaultSettings(), []);

  const [hydrated, setHydrated] = useState(false);
  const [projects, setProjects] = useState<Project[]>(() => createSeedProjects());
  const [tasks, setTasks] = useState<Task[]>(() => createSeedTasks());
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(() =>
    createSeedFocusSessions()
  );
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState>(() =>
    createIdleActiveFocus(defaultSettings)
  );
  const [googleCalendar, setGoogleCalendar] =
    useState<GoogleCalendarConnection>(() => createDisconnectedGoogleCalendar());
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [externalEvents, setExternalEvents] = useState<ExternalCalendarEvent[]>(
    []
  );
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [uiPrefs, setUiPrefs] = useState<UiPreferences>(() =>
    createDefaultUiPreferences()
  );
  const [reviewNotes, setReviewNotes] = useState<WeeklyReviewNote[]>(() =>
    createSeedReviewNotes()
  );

  // Ephemeral UI state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [focusOverlayOpen, setFocusOverlayOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [projectModalState, setProjectModalState] = useState<{
    open: boolean;
    project: Project | null;
  }>({ open: false, project: null });
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [pendingCalendarDelete, setPendingCalendarDelete] =
    useState<PendingCalendarDelete | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    if (typeof window !== 'undefined') {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
    }
  }, []);

  // Hydrate client localStorage once on mount (prevents SSR defaults clobbering saved data)
  useEffect(() => {
    const snap = loadWorkspaceSnapshot();
    setProjects(snap.projects);
    setTasks(snap.tasks);
    setFocusSessions(snap.focusSessions);
    setActiveFocus(snap.activeFocus);
    setGoogleCalendar(snap.googleCalendar);
    setExternalEvents(snap.externalEvents);
    setSettings(snap.settings);
    setUiPrefs(snap.uiPrefs);
    setReviewNotes(snap.reviewNotes);
    setHydrated(true);
  }, []);

  // Check real server-side Google OAuth status and load live calendars/events if connected
  const syncLiveGoogleCalendar = useCallback(
    async (savedCalendarSelections?: Record<string, boolean>) => {
      try {
        const status = await fetchServerCalendarStatus();
        setOauthConfigured(status.configured);

        if (!status.configured || !status.connected) {
          setGoogleCalendar((prev) =>
            prev.mode === 'demo' ? prev : createDisconnectedGoogleCalendar()
          );
          return;
        }

        const calRes = await fetchServerCalendars();
        const tz =
          calRes.calendars.find((c) => c.primary)?.timeZone ||
          getDetectedTimeZone();
        const mergedCalendars = calRes.calendars.map((c) => ({
          ...c,
          selected:
            savedCalendarSelections && c.id in savedCalendarSelections
              ? savedCalendarSelections[c.id]
              : c.selected,
        }));
        const selectedIds = mergedCalendars
          .filter((c) => c.selected)
          .map((c) => c.id);
        const liveEvents = await fetchServerEvents({
          calendarIds: selectedIds,
          timeZone: tz,
        });

        setGoogleCalendar({
          status: 'connected',
          mode: 'oauth',
          accountEmail: calRes.email,
          timeZone: tz,
          scopeLevel: calRes.scopeLevel,
          calendars: mergedCalendars,
          lastSyncedAt: new Date().toISOString(),
          errorMessage: null,
        });
        setExternalEvents(liveEvents);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Google Calendar sync failed';
        setGoogleCalendar((prev) => ({
          ...prev,
          status: prev.mode === 'oauth' ? 'error' : prev.status,
          errorMessage: msg,
        }));
      }
    },
    []
  );

  useEffect(() => {
    if (!hydrated) return;
    const selectionMap: Record<string, boolean> = {};
    googleCalendar.calendars.forEach((c) => {
      selectionMap[c.id] = c.selected;
    });
    void syncLiveGoogleCalendar(selectionMap);

    // Handle OAuth callback query params cleanly
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const calParam = url.searchParams.get('calendar');
      const errParam = url.searchParams.get('calendar_error');
      if (calParam === 'connected') {
        showToast('Google Calendar connected.');
        url.searchParams.delete('calendar');
        window.history.replaceState({}, '', url.toString());
      } else if (errParam) {
        showToast(`Google Calendar sign-in error: ${errParam}`);
        url.searchParams.delete('calendar_error');
        window.history.replaceState({}, '', url.toString());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Modular persistence hooks (strictly gated on client hydration)
  useEffect(() => {
    if (hydrated) saveLocalWork(projects, tasks);
  }, [hydrated, projects, tasks]);
  useEffect(() => {
    if (hydrated) saveFocusHistory(focusSessions);
  }, [hydrated, focusSessions]);
  useEffect(() => {
    if (hydrated) saveActiveFocus(activeFocus);
  }, [hydrated, activeFocus]);
  useEffect(() => {
    if (hydrated) saveGoogleCalendarState(googleCalendar, externalEvents);
  }, [hydrated, googleCalendar, externalEvents]);
  useEffect(() => {
    if (hydrated) saveSettings(settings);
  }, [hydrated, settings]);
  useEffect(() => {
    if (hydrated) saveUiPrefs(uiPrefs);
  }, [hydrated, uiPrefs]);
  useEffect(() => {
    if (hydrated) saveReviewNotes(reviewNotes);
  }, [hydrated, reviewNotes]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const recordSessionIfNeeded = useCallback(
    (
      focusState: ActiveFocusState,
      finalStatus: 'completed' | 'interrupted' | 'cancelled',
      actualSeconds: number,
      endedAtIso: string
    ) => {
      if (!focusState.sessionId) return;
      if (focusState.recordedForSessionId === focusState.sessionId) return;
      const task = tasks.find((t) => t.id === focusState.taskId);
      const projId = task?.projectId ?? focusState.projectId;
      const proj = projId ? projects.find((p) => p.id === projId) : undefined;

      const entry: FocusSession = {
        id: focusState.sessionId,
        taskId: focusState.taskId,
        taskTitleSnapshot: task?.title || 'Unassigned focus session',
        projectId: projId || null,
        projectNameSnapshot: proj?.name,
        sessionType: focusState.sessionType,
        plannedDuration: focusState.plannedDuration,
        actualDuration: Math.max(0, actualSeconds),
        startedAt: focusState.startedAtMs
          ? new Date(focusState.startedAtMs).toISOString()
          : endedAtIso,
        endedAt: endedAtIso,
        status: finalStatus,
      };

      setFocusSessions((prev) => {
        if (prev.some((s) => s.id === entry.id)) return prev;
        return [entry, ...prev];
      });
    },
    [tasks, projects]
  );

  // Timestamp-accurate timer tick & reload recovery
  useEffect(() => {
    if (activeFocus.status !== 'running') return;

    const checkTick = () => {
      const current = Date.now();
      setNowMs(current);
      if (activeFocus.targetEndMs !== null && current >= activeFocus.targetEndMs) {
        const elapsed = computeElapsedActiveSeconds(
          activeFocus,
          activeFocus.targetEndMs
        );
        recordSessionIfNeeded(
          activeFocus,
          'completed',
          elapsed || activeFocus.plannedDuration,
          new Date(activeFocus.targetEndMs).toISOString()
        );
        setActiveFocus((prev) => ({
          ...prev,
          status: 'finished',
          targetEndMs: null,
          remainingMsWhenPaused: 0,
          accumulatedActiveMs: prev.plannedDuration * 1000,
          lastResumedAtMs: null,
          completedFocusCountInCycle:
            prev.sessionType === 'focus'
              ? prev.completedFocusCountInCycle + 1
              : prev.completedFocusCountInCycle,
          recordedForSessionId: prev.sessionId,
        }));
        if (settings.soundEnabled && current - activeFocus.targetEndMs < 5000) {
          playSoftChime();
        }
        showToast(
          activeFocus.sessionType === 'focus'
            ? 'Focus session complete — ready for a break or next step.'
            : 'Break finished — ready to focus again.'
        );
      }
    };

    checkTick();
    const interval = window.setInterval(checkTick, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkTick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeFocus, recordSessionIfNeeded, settings.soundEnabled, showToast]);

  const remainingMs = computeRemainingMs(activeFocus, nowMs);

  // --- Task Mutations ---
  const createTask = useCallback(
    (input: {
      title: string;
      projectId?: string | null;
      status?: TaskStatus;
      inInbox?: boolean;
      scheduledDate?: string;
      dueDate?: string;
    }): Task => {
      const nowIso = new Date().toISOString();
      const status = input.status ?? 'todo';
      const newTask: Task = {
        id: generateId('task'),
        title: input.title.trim(),
        projectId: input.projectId ?? null,
        inInbox: input.inInbox ?? false,
        status,
        priority: 'none',
        scheduledDate: input.scheduledDate,
        dueDate: input.dueDate,
        completedAt: status === 'done' ? nowIso : undefined,
        calendarSyncStatus: 'not_synced',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setTasks((prev) => [newTask, ...prev]);
      return newTask;
    },
    []
  );

  const updateTask = useCallback((taskId: string, patch: Partial<Task>) => {
    const nowIso = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const nextStatus = patch.status ?? t.status;
        let completedAt = t.completedAt;
        if (nextStatus === 'done' && t.status !== 'done') {
          completedAt = nowIso;
        } else if (nextStatus !== 'done' && t.status === 'done') {
          completedAt = undefined;
        }

        const candidate: Task = {
          ...t,
          ...patch,
          status: nextStatus,
          completedAt,
          updatedAt: nowIso,
        };

        if (
          candidate.googleEventId &&
          patch.calendarSyncStatus === undefined &&
          hasCalendarSyncFieldsChanged(t, candidate)
        ) {
          candidate.calendarSyncStatus = 'needs_update';
        }

        return candidate;
      })
    );
  }, []);

  const moveTaskStatus = useCallback(
    (taskId: string, nextStatus: TaskStatus) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      if (nextStatus === 'archived' && task.googleEventId) {
        setPendingCalendarDelete({ task, action: 'archive' });
        return;
      }
      updateTask(taskId, { status: nextStatus, inInbox: false });
    },
    [tasks, updateTask]
  );

  const handleTimeBlockTaskToday = useCallback(
    (taskId: string, startTimeHHMM: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      updateTask(taskId, {
        inInbox: false,
        scheduledDate: getTodayKey(),
        scheduledStartTime: startTimeHHMM,
        estimatedDuration: task.estimatedDuration || 60,
      });
      showToast(`Time-blocked “${task.title}” at ${startTimeHHMM}.`);
    },
    [tasks, updateTask, showToast]
  );

  const handleClearTaskTimeBlock = useCallback(
    (taskId: string) => {
      updateTask(taskId, { scheduledStartTime: undefined });
      showToast('Removed time block (task returned to Today’s list).');
    },
    [updateTask, showToast]
  );

  const requestDeleteOrArchiveTask = useCallback(
    (task: Task, action: 'delete' | 'archive') => {
      if (task.googleEventId) {
        setPendingCalendarDelete({ task, action });
        return;
      }
      if (action === 'delete') {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        if (editingTaskId === task.id) setEditingTaskId(null);
        showToast('Task deleted.');
      } else {
        updateTask(task.id, { status: 'archived' });
        if (editingTaskId === task.id) setEditingTaskId(null);
        showToast('Task archived.');
      }
    },
    [editingTaskId, showToast, updateTask]
  );

  const confirmCalendarDeleteAction = useCallback(
    async (alsoDeleteExternalEvent: boolean) => {
      if (!pendingCalendarDelete) return;
      const { task, action } = pendingCalendarDelete;

      if (alsoDeleteExternalEvent && task.googleEventId && task.googleCalendarId) {
        if (googleCalendar.mode === 'oauth') {
          try {
            await deleteServerCalendarEvent({
              calendarId: task.googleCalendarId,
              eventId: task.googleEventId,
            });
          } catch (err) {
            showToast(
              err instanceof Error
                ? `Could not delete Google Calendar event: ${err.message}`
                : 'Could not delete Google Calendar event.'
            );
          }
        }
        setExternalEvents((prev) =>
          prev.filter((ev) => ev.id !== task.googleEventId)
        );
      }

      if (action === 'delete') {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        showToast(
          alsoDeleteExternalEvent
            ? 'Task and linked Google Calendar event deleted.'
            : 'Task deleted. Google Calendar event kept.'
        );
      } else {
        updateTask(task.id, {
          status: 'archived',
          ...(alsoDeleteExternalEvent
            ? {
                googleEventId: undefined,
                googleCalendarId: undefined,
                calendarSyncStatus: 'not_synced',
              }
            : {}),
        });
        showToast(
          alsoDeleteExternalEvent
            ? 'Task archived and linked Google Calendar event deleted.'
            : 'Task archived. Google Calendar event kept.'
        );
      }
      if (editingTaskId === task.id) setEditingTaskId(null);
      setPendingCalendarDelete(null);
    },
    [
      pendingCalendarDelete,
      googleCalendar.mode,
      editingTaskId,
      showToast,
      updateTask,
    ]
  );

  // --- Project Mutations ---
  const saveProject = useCallback(
    (data: {
      id?: string;
      name: string;
      description: string;
      color: string;
      startDate?: string;
      targetDeadline?: string;
      status: ProjectStatus;
    }) => {
      const nowIso = new Date().toISOString();
      if (data.id) {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === data.id
              ? {
                  ...p,
                  name: data.name,
                  description: data.description,
                  color: data.color,
                  startDate: data.startDate,
                  targetDeadline: data.targetDeadline,
                  status: data.status,
                  updatedAt: nowIso,
                }
              : p
          )
        );
        showToast('Project updated.');
      } else {
        const newProj: Project = {
          id: generateId('proj'),
          name: data.name,
          description: data.description,
          color: data.color,
          startDate: data.startDate,
          targetDeadline: data.targetDeadline,
          status: 'active',
          resources: [],
          deliverables: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setProjects((prev) => [...prev, newProj]);
        setUiPrefs((prev) => ({
          ...prev,
          activeSection: 'projects',
          selectedProjectId: newProj.id,
        }));
        showToast(`Created project “${newProj.name}”.`);
      }
    },
    [showToast]
  );

  const handleAddResource = useCallback(
    (
      projectId: string,
      input: { title: string; url?: string; note?: string }
    ) => {
      const nowIso = new Date().toISOString();
      const resource: ProjectResource = {
        id: generateId('res'),
        title: input.title,
        url: input.url,
        note: input.note,
        createdAt: nowIso,
      };
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                resources: [resource, ...(p.resources || [])],
                updatedAt: nowIso,
              }
            : p
        )
      );
      showToast('Resource saved.');
    },
    [showToast]
  );

  const handleUpdateResource = useCallback(
    (
      projectId: string,
      resourceId: string,
      patch: Partial<ProjectResource>
    ) => {
      const nowIso = new Date().toISOString();
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                resources: (p.resources || []).map((r) =>
                  r.id === resourceId ? { ...r, ...patch } : r
                ),
                updatedAt: nowIso,
              }
            : p
        )
      );
    },
    []
  );

  const handleDeleteResource = useCallback(
    (projectId: string, resourceId: string) => {
      const nowIso = new Date().toISOString();
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                resources: (p.resources || []).filter(
                  (r) => r.id !== resourceId
                ),
                updatedAt: nowIso,
              }
            : p
        )
      );
    },
    []
  );

  const handleAddDeliverable = useCallback(
    (
      projectId: string,
      input: { title: string; dueDate?: string; note?: string }
    ): ProjectDeliverable => {
      const nowIso = new Date().toISOString();
      const created: ProjectDeliverable = {
        id: generateId('del'),
        title: input.title,
        status: 'planned',
        dueDate: input.dueDate,
        note: input.note,
        createdAt: nowIso,
      };
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                deliverables: [created, ...(p.deliverables || [])],
                updatedAt: nowIso,
              }
            : p
        )
      );
      return created;
    },
    []
  );

  const handleUpdateDeliverable = useCallback(
    (
      projectId: string,
      deliverableId: string,
      patch: Partial<ProjectDeliverable>
    ) => {
      const nowIso = new Date().toISOString();
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                deliverables: (p.deliverables || []).map((d) =>
                  d.id === deliverableId ? { ...d, ...patch } : d
                ),
                updatedAt: nowIso,
              }
            : p
        )
      );
    },
    []
  );

  const handleDeleteDeliverable = useCallback(
    (projectId: string, deliverableId: string) => {
      const nowIso = new Date().toISOString();
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                deliverables: (p.deliverables || []).filter(
                  (d) => d.id !== deliverableId
                ),
                updatedAt: nowIso,
              }
            : p
        )
      );
    },
    []
  );

  // --- Google Calendar Actions (Live OAuth API + Graceful Demo Mode Fallback) ---
  const handleConnectGoogleOAuth = useCallback((scope: 'readonly' | 'events') => {
    if (typeof window !== 'undefined') {
      window.location.href = `/api/google-calendar/auth?scope=${scope}`;
    }
  }, []);

  const handleEnableDemoCalendar = useCallback(() => {
    const result = enableDemoCalendarConnection(externalEvents);
    setGoogleCalendar(result.connection);
    setExternalEvents(result.events);
    showToast('Google Calendar Demonstration Mode enabled.');
  }, [externalEvents, showToast]);

  const handleDisconnectCalendar = useCallback(async () => {
    if (googleCalendar.mode === 'oauth') {
      await disconnectServerCalendar();
    }
    setGoogleCalendar(createDisconnectedGoogleCalendar());
    setExternalEvents([]);
    showToast('Google Calendar disconnected.');
  }, [googleCalendar.mode, showToast]);

  const handleRefreshCalendar = useCallback(async () => {
    if (googleCalendar.mode === 'oauth') {
      const selectionMap: Record<string, boolean> = {};
      googleCalendar.calendars.forEach((c) => {
        selectionMap[c.id] = c.selected;
      });
      await syncLiveGoogleCalendar(selectionMap);
      showToast('Google Calendar synced.');
    } else {
      setGoogleCalendar((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString(),
      }));
      showToast('Calendar events refreshed.');
    }
  }, [googleCalendar, syncLiveGoogleCalendar, showToast]);

  const handleToggleCalendarSelection = useCallback(
    (calendarId: string) => {
      setGoogleCalendar((prev) => {
        const updatedCals = prev.calendars.map((c) =>
          c.id === calendarId ? { ...c, selected: !c.selected } : c
        );
        if (prev.mode === 'oauth') {
          const ids = updatedCals.filter((c) => c.selected).map((c) => c.id);
          void fetchServerEvents({
            calendarIds: ids,
            timeZone: prev.timeZone,
          })
            .then((evs) => setExternalEvents(evs))
            .catch(() => {});
        }
        return { ...prev, calendars: updatedCals };
      });
    },
    []
  );

  const handleSetCalendarScope = useCallback((scope: 'readonly' | 'events') => {
    setGoogleCalendar((prev) => ({ ...prev, scopeLevel: scope }));
  }, []);

  const handleSyncTaskToCalendar = useCallback(
    async (task: Task, calendarId: string) => {
      if (
        googleCalendar.status !== 'connected' &&
        googleCalendar.status !== 'demo_connected'
      ) {
        showToast('Connect Google Calendar first to schedule this task.');
        return;
      }
      if (googleCalendar.scopeLevel !== 'events') {
        showToast('Enable event creation scope to add tasks to Google Calendar.');
        return;
      }

      if (googleCalendar.mode === 'oauth') {
        try {
          const res = task.googleEventId
            ? await patchServerCalendarEvent({
                task,
                calendarId,
                eventId: task.googleEventId,
                timeZone: googleCalendar.timeZone,
              })
            : await createServerCalendarEvent({
                task,
                calendarId,
                timeZone: googleCalendar.timeZone,
              });
          updateTask(task.id, {
            googleCalendarId: res.googleCalendarId,
            googleEventId: res.googleEventId,
            calendarSyncStatus: 'synced',
          });
          showToast('Task scheduled in Google Calendar.');
        } catch (err) {
          updateTask(task.id, { calendarSyncStatus: 'error' });
          showToast(
            err instanceof Error
              ? err.message
              : 'Failed to sync task to Google Calendar.'
          );
        }
        return;
      }

      // Demo Mode path
      const event = buildSyncedEventFromTask(
        task,
        calendarId,
        googleCalendar.timeZone,
        task.googleEventId
      );
      setExternalEvents((prev) => {
        const exists = prev.some((e) => e.id === event.id);
        return exists
          ? prev.map((e) => (e.id === event.id ? event : e))
          : [...prev, event];
      });
      updateTask(task.id, {
        googleCalendarId: calendarId,
        googleEventId: event.id,
        calendarSyncStatus: 'synced',
      });
      showToast('Task scheduled in Google Calendar (Demo Mode).');
    },
    [googleCalendar, showToast, updateTask]
  );

  const handleUpdateCalendarEvent = useCallback(
    async (task: Task) => {
      if (!task.googleEventId || !task.googleCalendarId) return;

      if (googleCalendar.mode === 'oauth') {
        try {
          await patchServerCalendarEvent({
            task,
            calendarId: task.googleCalendarId,
            eventId: task.googleEventId,
            timeZone: googleCalendar.timeZone,
          });
          updateTask(task.id, { calendarSyncStatus: 'synced' });
          showToast('Linked Google Calendar event updated.');
        } catch (err) {
          updateTask(task.id, { calendarSyncStatus: 'error' });
          showToast(
            err instanceof Error
              ? err.message
              : 'Failed to update Google Calendar event.'
          );
        }
        return;
      }

      const updatedEvent = buildSyncedEventFromTask(
        task,
        task.googleCalendarId,
        googleCalendar.timeZone,
        task.googleEventId
      );
      setExternalEvents((prev) => {
        const exists = prev.some((e) => e.id === updatedEvent.id);
        return exists
          ? prev.map((e) => (e.id === updatedEvent.id ? updatedEvent : e))
          : [...prev, updatedEvent];
      });
      updateTask(task.id, { calendarSyncStatus: 'synced' });
      showToast('Linked Google Calendar event updated.');
    },
    [googleCalendar.mode, googleCalendar.timeZone, showToast, updateTask]
  );

  const handleUnlinkCalendarEvent = useCallback(
    async (task: Task, deleteExternalEvent: boolean) => {
      if (deleteExternalEvent && task.googleEventId && task.googleCalendarId) {
        if (googleCalendar.mode === 'oauth') {
          await deleteServerCalendarEvent({
            calendarId: task.googleCalendarId,
            eventId: task.googleEventId,
          }).catch(() => {});
        }
        setExternalEvents((prev) =>
          prev.filter((e) => e.id !== task.googleEventId)
        );
      }
      updateTask(task.id, {
        googleCalendarId: undefined,
        googleEventId: undefined,
        calendarSyncStatus: 'not_synced',
      });
      showToast('Task unlinked from Google Calendar.');
    },
    [googleCalendar.mode, showToast, updateTask]
  );

  // --- Focus Mode Controls ---
  const openFocusForTask = useCallback(
    (task: Task) => {
      const planned = getPlannedDurationSeconds('focus', settings);
      setActiveFocus((prev) => {
        if (
          prev.taskId === task.id &&
          (prev.status === 'running' || prev.status === 'paused')
        ) {
          return prev;
        }
        return {
          ...prev,
          sessionId: null,
          taskId: task.id,
          projectId: task.projectId,
          sessionType: 'focus',
          plannedDuration: planned,
          status: 'idle',
          startedAtMs: null,
          targetEndMs: null,
          remainingMsWhenPaused: planned * 1000,
          accumulatedActiveMs: 0,
          lastResumedAtMs: null,
          recordedForSessionId: null,
        };
      });
      setFocusOverlayOpen(true);
    },
    [settings]
  );

  const openFocusForProject = useCallback(
    (project: Project) => {
      const firstOutstanding = tasks.find(
        (t) =>
          t.projectId === project.id &&
          !t.inInbox &&
          t.status !== 'done' &&
          t.status !== 'archived'
      );
      if (firstOutstanding) {
        openFocusForTask(firstOutstanding);
      } else {
        setActiveFocus((prev) => ({
          ...prev,
          projectId: project.id,
          taskId: null,
        }));
        setFocusOverlayOpen(true);
      }
    },
    [tasks, openFocusForTask]
  );

  const handleStartTimer = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setActiveFocus((prev) => {
      const planned = getPlannedDurationSeconds(prev.sessionType, settings);
      const durationMs =
        prev.status === 'idle' || prev.status === 'finished'
          ? planned * 1000
          : prev.remainingMsWhenPaused;
      return {
        ...prev,
        sessionId: generateId('fs'),
        plannedDuration: planned,
        status: 'running',
        startedAtMs: now,
        targetEndMs: now + durationMs,
        remainingMsWhenPaused: durationMs,
        accumulatedActiveMs: 0,
        lastResumedAtMs: now,
        recordedForSessionId: null,
      };
    });
  }, [settings]);

  const handlePauseTimer = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setActiveFocus((prev) => {
      if (prev.status !== 'running' || prev.targetEndMs === null) return prev;
      const rem = Math.max(0, prev.targetEndMs - now);
      const added =
        prev.lastResumedAtMs !== null
          ? Math.max(0, now - prev.lastResumedAtMs)
          : 0;
      return {
        ...prev,
        status: 'paused',
        targetEndMs: null,
        remainingMsWhenPaused: rem,
        accumulatedActiveMs: prev.accumulatedActiveMs + added,
        lastResumedAtMs: null,
      };
    });
  }, []);

  const handleResumeTimer = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setActiveFocus((prev) => {
      if (prev.status !== 'paused') return prev;
      const rem = Math.max(1000, prev.remainingMsWhenPaused);
      return {
        ...prev,
        status: 'running',
        targetEndMs: now + rem,
        lastResumedAtMs: now,
      };
    });
  }, []);

  const handleResetTimer = useCallback(() => {
    const planned = getPlannedDurationSeconds(activeFocus.sessionType, settings);
    setActiveFocus((prev) => ({
      ...prev,
      sessionId: null,
      plannedDuration: planned,
      status: 'idle',
      startedAtMs: null,
      targetEndMs: null,
      remainingMsWhenPaused: planned * 1000,
      accumulatedActiveMs: 0,
      lastResumedAtMs: null,
      recordedForSessionId: null,
    }));
  }, [activeFocus.sessionType, settings]);

  const handleEndSession = useCallback(() => {
    const now = Date.now();
    const elapsedSeconds = computeElapsedActiveSeconds(activeFocus, now);
    if (
      activeFocus.sessionId &&
      (activeFocus.status === 'running' || activeFocus.status === 'paused')
    ) {
      recordSessionIfNeeded(
        activeFocus,
        elapsedSeconds >= 10 ? 'interrupted' : 'cancelled',
        elapsedSeconds,
        new Date(now).toISOString()
      );
    }
    const planned = getPlannedDurationSeconds(activeFocus.sessionType, settings);
    setActiveFocus((prev) => ({
      ...prev,
      sessionId: null,
      plannedDuration: planned,
      status: 'idle',
      startedAtMs: null,
      targetEndMs: null,
      remainingMsWhenPaused: planned * 1000,
      accumulatedActiveMs: 0,
      lastResumedAtMs: null,
      recordedForSessionId: prev.sessionId,
    }));
    showToast('Focus session ended. Task remains active.');
  }, [activeFocus, recordSessionIfNeeded, settings, showToast]);

  const handleSwitchSessionType = useCallback(
    (type: FocusSessionType, autoStart = false) => {
      const now = Date.now();
      setNowMs(now);
      const planned = getPlannedDurationSeconds(type, settings);
      setActiveFocus((prev) => ({
        ...prev,
        sessionId: autoStart ? generateId('fs') : null,
        sessionType: type,
        plannedDuration: planned,
        status: autoStart ? 'running' : 'idle',
        startedAtMs: autoStart ? now : null,
        targetEndMs: autoStart ? now + planned * 1000 : null,
        remainingMsWhenPaused: planned * 1000,
        accumulatedActiveMs: 0,
        lastResumedAtMs: autoStart ? now : null,
        recordedForSessionId: null,
      }));
    },
    [settings]
  );

  const handleSkipSession = useCallback(() => {
    const nextType: FocusSessionType =
      activeFocus.sessionType === 'focus'
        ? (activeFocus.completedFocusCountInCycle + 1) %
            settings.longBreakInterval ===
          0
          ? 'long_break'
          : 'short_break'
        : 'focus';
    handleSwitchSessionType(nextType, false);
  }, [activeFocus, settings.longBreakInterval, handleSwitchSessionType]);

  const handleCompleteActiveTask = useCallback(
    (taskId: string) => {
      updateTask(taskId, { status: 'done' });
      showToast('Task marked Done and project progress updated.');
    },
    [updateTask, showToast]
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      setActiveFocus((af) => {
        if (af.status !== 'idle') return af;
        const planned = getPlannedDurationSeconds(af.sessionType, next);
        return {
          ...af,
          plannedDuration: planned,
          remainingMsWhenPaused: planned * 1000,
        };
      });
      return next;
    });
  }, []);

  const handleResetWorkspaceData = useCallback(() => {
    clearAllWorkspaceStorage();
    const defSettings = createDefaultSettings();
    setProjects(createSeedProjects());
    setTasks(createSeedTasks());
    setFocusSessions(createSeedFocusSessions());
    setActiveFocus(createIdleActiveFocus(defSettings));
    setSettings(defSettings);
    setUiPrefs(createDefaultUiPreferences());
    setReviewNotes(createSeedReviewNotes());
    showToast('All local workspace data cleared.');
  }, [showToast]);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'active'),
    [projects]
  );

  const selectedProject = useMemo(
    () =>
      uiPrefs.selectedProjectId === 'all'
        ? null
        : projects.find((p) => p.id === uiPrefs.selectedProjectId) || null,
    [projects, uiPrefs.selectedProjectId]
  );

  const editingTask = useMemo(
    () =>
      editingTaskId ? tasks.find((t) => t.id === editingTaskId) || null : null,
    [tasks, editingTaskId]
  );

  const inboxCount = useMemo(
    () => tasks.filter((t) => t.inInbox && t.status !== 'archived').length,
    [tasks]
  );

  const todayCount = useMemo(() => {
    const today = getTodayKey();
    return tasks.filter(
      (t) =>
        !t.inInbox &&
        t.status !== 'done' &&
        t.status !== 'archived' &&
        (t.scheduledDate === today ||
          t.dueDate === today ||
          (t.dueDate && t.dueDate < today) ||
          t.status === 'in_progress')
    ).length;
  }, [tasks]);

  const navItems: {
    id: PrimarySection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'today',
      label: 'Today',
      icon: CheckSquare,
      badge: todayCount + inboxCount,
    },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'review', label: 'Review', icon: ClipboardList },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  const isFocusLive =
    activeFocus.status === 'running' || activeFocus.status === 'paused';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 flex items-center justify-center text-xs font-bold tracking-tight">
            C
          </span>
          <span className="text-sm font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Cadence
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="md:hidden p-1 text-stone-400 hover:text-stone-700"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="px-2.5 space-y-0.5" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            uiPrefs.activeSection === item.id &&
            !(item.id === 'projects' && uiPrefs.selectedProjectId !== 'all');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setUiPrefs((prev) => ({
                  ...prev,
                  activeSection: item.id,
                  ...(item.id === 'projects'
                    ? { selectedProjectId: 'all' }
                    : {}),
                }));
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                active
                  ? 'bg-stone-200/80 dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-900 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 opacity-75" />
                {item.label}
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="text-[11px] tabular-nums text-stone-500 dark:text-stone-400">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-6 px-2.5 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between px-2.5 mb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Projects
          </span>
          <button
            type="button"
            onClick={() => setProjectModalState({ open: true, project: null })}
            className="p-0.5 rounded text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
            title="New project"
            aria-label="New project"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeProjects.length === 0 ? (
          <button
            type="button"
            onClick={() => setProjectModalState({ open: true, project: null })}
            className="w-full px-2.5 py-2 rounded-lg border border-dashed border-stone-300 dark:border-stone-800 text-[11px] text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 text-left transition-colors"
          >
            + Create your first project
          </button>
        ) : (
          <div className="space-y-0.5">
            {activeProjects.map((proj) => {
              const prog = getProjectProgress(proj.id, tasks);
              const isSelected =
                uiPrefs.activeSection === 'projects' &&
                uiPrefs.selectedProjectId === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    setUiPrefs((prev) => ({
                      ...prev,
                      activeSection: 'projects',
                      selectedProjectId: proj.id,
                    }));
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                    isSelected
                      ? 'bg-stone-200/80 dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-medium'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-900 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ProjectDot color={proj.color} size="xs" />
                    <span className="truncate">{proj.name}</span>
                  </span>
                  <span className="text-[10px] text-stone-400 tabular-nums shrink-0">
                    {prog.done}/{prog.total}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-3 border-t border-stone-200/80 dark:border-stone-800/80 flex items-center justify-between text-[11px] text-stone-400">
        <span>Local-first</span>
        <button
          type="button"
          onClick={() =>
            handleUpdateSettings({
              theme: settings.theme === 'light' ? 'dark' : 'light',
            })
          }
          className="p-1 rounded hover:bg-stone-200/60 dark:hover:bg-stone-800 text-stone-500 dark:text-stone-400"
          title="Toggle light/dark mode"
          aria-label="Toggle theme"
        >
          {settings.theme === 'light' ? (
            <Moon className="w-3.5 h-3.5" />
          ) : (
            <Sun className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F7] dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex">
      <aside className="hidden md:flex md:w-56 lg:w-60 shrink-0 border-r border-stone-200/90 dark:border-stone-800/90 bg-[#F5F4F1] dark:bg-stone-950 flex-col sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden bg-stone-950/40"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="w-64 h-full bg-[#F5F4F1] dark:bg-stone-950 border-r border-stone-200 dark:border-stone-800">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-stone-200/80 dark:border-stone-800/80 bg-[#FAF9F7]/90 dark:bg-stone-950/90 backdrop-blur-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400 truncate">
              {uiPrefs.activeSection === 'projects'
                ? selectedProject
                  ? `Projects / ${selectedProject.name}`
                  : 'Projects / All Active'
                : uiPrefs.activeSection === 'today'
                ? 'Today & Inbox'
                : uiPrefs.activeSection.charAt(0).toUpperCase() +
                  uiPrefs.activeSection.slice(1)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFocusOverlayOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isFocusLive
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90'
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              {isFocusLive ? (
                <span className="tabular-nums">
                  {formatTimerMMSS(remainingMs)}
                  {activeFocus.status === 'paused' ? ' (Paused)' : ''}
                </span>
              ) : (
                <span>Focus</span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {uiPrefs.activeSection === 'today' && (
            <TodayView
              projects={projects}
              tasks={tasks}
              focusSessions={focusSessions}
              googleCalendar={googleCalendar}
              oauthConfigured={oauthConfigured}
              externalEvents={externalEvents}
              onQuickCreateTodayTask={(title, projectId) => {
                createTask({
                  title,
                  projectId,
                  status: 'todo',
                  inInbox: false,
                  scheduledDate: getTodayKey(),
                });
                showToast('Task added to Today.');
              }}
              onCaptureInboxTask={(title) => {
                createTask({ title, inInbox: true, status: 'todo' });
                showToast('Captured to Inbox.');
              }}
              onProcessInboxTask={(taskId, projectId, scheduleForToday) => {
                updateTask(taskId, {
                  projectId,
                  inInbox: false,
                  status: 'todo',
                  ...(scheduleForToday ? { scheduledDate: getTodayKey() } : {}),
                });
                showToast(
                  scheduleForToday ? 'Moved to Today.' : 'Moved to To Do.'
                );
              }}
              onMoveTaskStatus={moveTaskStatus}
              onTimeBlockTaskToday={handleTimeBlockTaskToday}
              onClearTaskTimeBlock={handleClearTaskTimeBlock}
              onOpenTask={(t) => setEditingTaskId(t.id)}
              onDeleteTask={(t) => requestDeleteOrArchiveTask(t, 'delete')}
              onStartFocus={openFocusForTask}
              onConnectGoogleOAuth={() => handleConnectGoogleOAuth('readonly')}
              onEnableDemoCalendar={handleEnableDemoCalendar}
              onOpenFullCalendar={() =>
                setUiPrefs((prev) => ({
                  ...prev,
                  activeSection: 'projects',
                  projectViewMode: 'calendar',
                }))
              }
            />
          )}

          {uiPrefs.activeSection === 'projects' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {selectedProject && (
                      <ProjectDot color={selectedProject.color} size="md" />
                    )}
                    <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 truncate">
                      {selectedProject
                        ? selectedProject.name
                        : 'All Active Projects'}
                    </h1>
                    {selectedProject && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setProjectModalState({
                              open: true,
                              project: selectedProject,
                            })
                          }
                          className="p-1 rounded-md text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                          title="Edit project"
                          aria-label="Edit project"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingProject(selectedProject)}
                          className="p-1 rounded-md text-stone-400 hover:text-rose-600 dark:hover:text-rose-400"
                          title="Delete project"
                          aria-label="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {selectedProject && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 dark:text-stone-400">
                      {selectedProject.description && (
                        <span className="max-w-xl truncate">
                          {selectedProject.description}
                        </span>
                      )}
                      {selectedProject.startDate && (
                        <span className="tabular-nums">
                          Start: {formatShortDate(selectedProject.startDate)}
                        </span>
                      )}
                      {selectedProject.targetDeadline && (
                        <span className="tabular-nums">
                          Target: {formatShortDate(selectedProject.targetDeadline)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selectedProject && (
                    <button
                      type="button"
                      onClick={() => openFocusForProject(selectedProject)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      <Play className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Start Focus
                    </button>
                  )}

                  <div
                    className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-100/80 dark:bg-stone-900 p-0.5 text-xs"
                    role="tablist"
                    aria-label="Project workspace views"
                  >
                    {(
                      [
                        { id: 'board', label: 'Board', icon: Kanban },
                        { id: 'timeline', label: 'Timeline', icon: GanttChart },
                        { id: 'calendar', label: 'Calendar', icon: CalendarDays },
                      ] as {
                        id: ProjectViewMode;
                        label: string;
                        icon: React.ComponentType<{ className?: string }>;
                      }[]
                    ).map((view) => {
                      const Icon = view.icon;
                      const active = uiPrefs.projectViewMode === view.id;
                      return (
                        <button
                          key={view.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() =>
                            setUiPrefs((prev) => ({
                              ...prev,
                              projectViewMode: view.id,
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                            active
                              ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                              : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {view.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {selectedProject ? (
                <>
                  {(() => {
                    const prog = getProjectProgress(selectedProject.id, tasks);
                    return (
                      <div className="flex items-center gap-3">
                        <div className="flex-1 max-w-md">
                          <ProgressBar
                            percent={prog.percent}
                            color={selectedProject.color}
                          />
                        </div>
                        <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                          {prog.done} of {prog.total} done ({prog.percent}%)
                        </span>
                      </div>
                    );
                  })()}

                  <ProjectDetailsPanel
                    project={selectedProject}
                    onAddResource={handleAddResource}
                    onUpdateResource={handleUpdateResource}
                    onDeleteResource={handleDeleteResource}
                    onAddDeliverable={handleAddDeliverable}
                    onUpdateDeliverable={handleUpdateDeliverable}
                    onDeleteDeliverable={handleDeleteDeliverable}
                  />
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {activeProjects.map((p) => {
                    const prog = getProjectProgress(p.id, tasks);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setUiPrefs((prev) => ({
                            ...prev,
                            selectedProjectId: p.id,
                          }))
                        }
                        className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-stone-700"
                      >
                        <ProjectDot color={p.color} size="xs" />
                        <span>{p.name}</span>
                        <span className="text-[11px] text-stone-400 tabular-nums">
                          {prog.percent}%
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      setProjectModalState({ open: true, project: null })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-stone-300 dark:border-stone-700 text-xs text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
                  >
                    <Plus className="w-3 h-3" />
                    New project
                  </button>
                </div>
              )}

              {uiPrefs.projectViewMode === 'board' && (
                <>
                  <ThisWeekPanel
                    projects={projects}
                    tasks={tasks}
                    selectedProjectId={uiPrefs.selectedProjectId}
                    onOpenTask={(t) => setEditingTaskId(t.id)}
                    onMoveTaskStatus={moveTaskStatus}
                    onStartFocus={openFocusForTask}
                  />
                  <KanbanView
                    projects={projects}
                    tasks={tasks}
                    selectedProjectId={uiPrefs.selectedProjectId}
                    sortBy={uiPrefs.kanbanSortBy}
                    onChangeSortBy={(kanbanSortBy) =>
                      setUiPrefs((prev) => ({ ...prev, kanbanSortBy }))
                    }
                    onSelectProjectFilter={(selectedProjectId) =>
                      setUiPrefs((prev) => ({ ...prev, selectedProjectId }))
                    }
                    onMoveTaskStatus={moveTaskStatus}
                    onQuickCreateTask={(title, status, projectId) => {
                      createTask({ title, status, projectId, inInbox: false });
                    }}
                    onOpenTask={(t) => setEditingTaskId(t.id)}
                    onStartFocus={openFocusForTask}
                  />
                </>
              )}

              {uiPrefs.projectViewMode === 'timeline' && (
                <TimelineView
                  projects={projects}
                  tasks={tasks}
                  selectedProjectId={uiPrefs.selectedProjectId}
                  zoomLevel={uiPrefs.timelineZoomLevel}
                  onChangeZoom={(timelineZoomLevel) =>
                    setUiPrefs((prev) => ({ ...prev, timelineZoomLevel }))
                  }
                  onOpenProject={(proj) =>
                    setProjectModalState({ open: true, project: proj })
                  }
                  onOpenTask={(t) => setEditingTaskId(t.id)}
                />
              )}

              {uiPrefs.projectViewMode === 'calendar' && (
                <CalendarView
                  projects={projects}
                  tasks={tasks}
                  focusSessions={focusSessions}
                  selectedProjectId={uiPrefs.selectedProjectId}
                  displayMode={uiPrefs.calendarDisplayMode}
                  onChangeDisplayMode={(calendarDisplayMode) =>
                    setUiPrefs((prev) => ({ ...prev, calendarDisplayMode }))
                  }
                  googleCalendar={googleCalendar}
                  oauthConfigured={oauthConfigured}
                  externalEvents={externalEvents}
                  showFocusBlocks={settings.showFocusBlocksOnCalendar}
                  onToggleShowFocusBlocks={() =>
                    handleUpdateSettings({
                      showFocusBlocksOnCalendar:
                        !settings.showFocusBlocksOnCalendar,
                    })
                  }
                  onConnectGoogleOAuth={handleConnectGoogleOAuth}
                  onEnableDemoMode={handleEnableDemoCalendar}
                  onDisconnectCalendar={() => void handleDisconnectCalendar()}
                  onRefreshCalendar={handleRefreshCalendar}
                  onToggleCalendarSelection={handleToggleCalendarSelection}
                  onSetCalendarScope={handleSetCalendarScope}
                  onOpenTask={(t) => setEditingTaskId(t.id)}
                  onStartFocus={openFocusForTask}
                  onQuickCreateTaskOnDate={(dateKey) => {
                    const created = createTask({
                      title: 'Scheduled work session',
                      projectId:
                        uiPrefs.selectedProjectId !== 'all'
                          ? uiPrefs.selectedProjectId
                          : activeProjects[0]?.id || null,
                      status: 'todo',
                      inInbox: false,
                      scheduledDate: dateKey,
                    });
                    setEditingTaskId(created.id);
                  }}
                />
              )}
            </div>
          )}

          {uiPrefs.activeSection === 'review' && (
            <ReviewView
              projects={projects}
              tasks={tasks}
              focusSessions={focusSessions}
              reviewNotes={reviewNotes}
              onSaveReviewNote={(weekStart, notes) => {
                const nowIso = new Date().toISOString();
                setReviewNotes((prev) => {
                  const exists = prev.some((n) => n.weekStart === weekStart);
                  if (exists) {
                    return prev.map((n) =>
                      n.weekStart === weekStart
                        ? { ...n, notes, updatedAt: nowIso }
                        : n
                    );
                  }
                  return [...prev, { weekStart, notes, updatedAt: nowIso }];
                });
              }}
              onOpenProjectWorkspace={(projectId) =>
                setUiPrefs((prev) => ({
                  ...prev,
                  activeSection: 'projects',
                  selectedProjectId: projectId,
                }))
              }
              onGoToInbox={() => {
                setUiPrefs((prev) => ({ ...prev, activeSection: 'today' }));
                if (typeof window !== 'undefined') {
                  window.setTimeout(() => {
                    document
                      .getElementById('today-inbox-panel')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }, 60);
                }
              }}
              onOpenTask={(t) => setEditingTaskId(t.id)}
            />
          )}

          {uiPrefs.activeSection === 'settings' && (
            <SettingsView
              settings={settings}
              googleCalendar={googleCalendar}
              oauthConfigured={oauthConfigured}
              onUpdateSettings={handleUpdateSettings}
              onConnectGoogleOAuth={handleConnectGoogleOAuth}
              onEnableDemoCalendar={handleEnableDemoCalendar}
              onDisconnectCalendar={() => void handleDisconnectCalendar()}
              onResetWorkspaceData={handleResetWorkspaceData}
            />
          )}
        </main>
      </div>

      <FocusModeOverlay
        open={focusOverlayOpen}
        onExit={() => setFocusOverlayOpen(false)}
        activeFocus={activeFocus}
        remainingMs={remainingMs}
        tasks={tasks}
        projects={projects}
        focusSessions={focusSessions}
        settings={settings}
        defaultProjectFilterId={
          uiPrefs.selectedProjectId !== 'all' ? uiPrefs.selectedProjectId : null
        }
        onSelectTask={(task) => {
          setActiveFocus((prev) => ({
            ...prev,
            taskId: task?.id || null,
            projectId: task?.projectId || null,
          }));
        }}
        onQuickCreateAndSelectTask={(title, projectId) => {
          const created = createTask({
            title,
            projectId,
            status: 'in_progress',
            inInbox: false,
          });
          setActiveFocus((prev) => ({
            ...prev,
            taskId: created.id,
            projectId: created.projectId,
          }));
          showToast('Task created and saved to your workspace.');
          return created;
        }}
        onStartTimer={handleStartTimer}
        onPauseTimer={handlePauseTimer}
        onResumeTimer={handleResumeTimer}
        onResetTimer={handleResetTimer}
        onSkipSession={handleSkipSession}
        onSwitchSessionType={handleSwitchSessionType}
        onEndSession={handleEndSession}
        onCompleteActiveTask={handleCompleteActiveTask}
      />

      <TaskDetailModal
        task={editingTask}
        projects={projects}
        googleCalendar={googleCalendar}
        onClose={() => setEditingTaskId(null)}
        onSave={updateTask}
        onRequestDeleteOrArchive={requestDeleteOrArchiveTask}
        onStartFocus={openFocusForTask}
        onSyncToCalendar={(task, calId) => void handleSyncTaskToCalendar(task, calId)}
        onUpdateCalendarEvent={(task) => void handleUpdateCalendarEvent(task)}
        onUnlinkCalendarEvent={(task, delExt) =>
          void handleUnlinkCalendarEvent(task, delExt)
        }
        onEnableCalendarWriteScope={() => {
          if (googleCalendar.mode === 'oauth') {
            handleConnectGoogleOAuth('events');
          } else {
            handleSetCalendarScope('events');
            showToast('Event creation permission enabled.');
          }
        }}
        onOpenCalendarConnect={() => {
          setUiPrefs((prev) => ({
            ...prev,
            activeSection: 'projects',
            projectViewMode: 'calendar',
          }));
        }}
      />

      <ProjectModal
        open={projectModalState.open}
        project={projectModalState.project}
        onClose={() => setProjectModalState({ open: false, project: null })}
        onSave={saveProject}
      />

      <DeleteProjectModal
        project={deletingProject}
        taskCount={
          deletingProject
            ? tasks.filter((t) => t.projectId === deletingProject.id).length
            : 0
        }
        onCancel={() => setDeletingProject(null)}
        onConfirm={(deleteTasksToo) => {
          if (!deletingProject) return;
          const pid = deletingProject.id;
          const pname = deletingProject.name;
          setProjects((prev) => prev.filter((p) => p.id !== pid));
          if (deleteTasksToo) {
            setTasks((prev) => prev.filter((t) => t.projectId !== pid));
          } else {
            setTasks((prev) =>
              prev.map((t) =>
                t.projectId === pid ? { ...t, projectId: null } : t
              )
            );
          }
          setUiPrefs((prev) =>
            prev.selectedProjectId === pid
              ? { ...prev, selectedProjectId: 'all' }
              : prev
          );
          setDeletingProject(null);
          showToast(`Deleted project “${pname}”.`);
        }}
      />

      <CalendarDeleteModal
        pending={pendingCalendarDelete}
        onCancel={() => setPendingCalendarDelete(null)}
        onConfirm={(delExt) => void confirmCalendarDeleteAction(delExt)}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-3.5 py-2.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-medium shadow-lg flex items-center gap-2 max-w-sm"
        >
          <Calendar className="w-3.5 h-3.5 hidden" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
