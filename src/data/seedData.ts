import {
  AppSettings,
  ExternalCalendarEvent,
  FocusSession,
  GoogleCalendarConnection,
  GoogleCalendarItem,
  Project,
  Task,
  UiPreferences,
  WeeklyReviewNote,
} from '../types';
import { addDays, getDetectedTimeZone, getTodayKey } from '../utils/dates';

export const PROJECT_COLORS = [
  '#4F46E5', // Indigo
  '#0D9488', // Teal
  '#D97706', // Amber
  '#0284C7', // Sky
  '#7C3AED', // Violet
  '#059669', // Emerald
  '#E11D48', // Rose
  '#57534E', // Stone
];

/**
 * Clean, empty initial state so the user starts fresh and tests with their own real data.
 */
export function createSeedProjects(): Project[] {
  return [];
}

export function createSeedTasks(): Task[] {
  return [];
}

export function createSeedFocusSessions(): FocusSession[] {
  return [];
}

export function createSeedReviewNotes(): WeeklyReviewNote[] {
  return [];
}

export function createDefaultSettings(): AppSettings {
  return {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    soundEnabled: true,
    theme: 'light',
    defaultCalendarId: 'demo-primary',
    showFocusBlocksOnCalendar: true,
  };
}

export function createDefaultUiPreferences(): UiPreferences {
  return {
    activeSection: 'today',
    projectViewMode: 'board',
    selectedProjectId: 'all',
    calendarDisplayMode: 'week',
    timelineZoomLevel: 'week',
    kanbanSortBy: 'default',
  };
}

export function createDisconnectedGoogleCalendar(): GoogleCalendarConnection {
  return {
    status: 'disconnected',
    mode: 'unconfigured',
    accountEmail: null,
    timeZone: getDetectedTimeZone(),
    scopeLevel: 'none',
    calendars: [],
    lastSyncedAt: null,
    errorMessage: null,
  };
}

/**
 * Opt-in Demonstration Mode calendars & sample external events.
 * Strictly NOT loaded on start — only shown if the user explicitly enables Demonstration Mode
 * to preview how external Google Calendar events appear for time-blocking.
 */
export function createDemoGoogleCalendars(timeZone: string): GoogleCalendarItem[] {
  return [
    {
      id: 'demo-primary',
      summary: 'Personal (Primary)',
      color: '#3B82F6',
      selected: true,
      primary: true,
      accessRole: 'owner',
      timeZone,
    },
    {
      id: 'demo-commitments',
      summary: 'Meetings & Appointments',
      color: '#8B5CF6',
      selected: true,
      accessRole: 'writer',
      timeZone,
    },
  ];
}

export function createDemoExternalEvents(timeZone: string): ExternalCalendarEvent[] {
  const today = getTodayKey();
  return [
    {
      id: 'gcal-ext-1',
      calendarId: 'demo-commitments',
      title: 'Sample Meeting (Demo)',
      date: today,
      startTime: '11:00',
      endTime: '12:00',
      isAllDay: false,
      location: 'Video call',
      description: 'Opt-in demonstration event showing how external Google Calendar commitments appear while you time-block.',
      timeZone,
      source: 'google_external',
    },
    {
      id: 'gcal-ext-2',
      calendarId: 'demo-primary',
      title: 'Sample Appointment (Demo)',
      date: today,
      startTime: '15:30',
      endTime: '16:15',
      isAllDay: false,
      timeZone,
      source: 'google_external',
    },
    {
      id: 'gcal-ext-3',
      calendarId: 'demo-commitments',
      title: 'Tomorrow Check-in (Demo)',
      date: addDays(today, 1),
      startTime: '10:00',
      endTime: '10:45',
      isAllDay: false,
      timeZone,
      source: 'google_external',
    },
  ];
}
