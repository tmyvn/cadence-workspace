import type { ExternalCalendarEvent, GoogleCalendarItem, Task } from '@/types';

export interface ServerCalendarStatus {
  configured: boolean;
  connected: boolean;
  email: string | null;
  scopeLevel: 'none' | 'readonly' | 'events';
}

export async function fetchServerCalendarStatus(): Promise<ServerCalendarStatus> {
  try {
    const resp = await fetch('/api/google-calendar/status', {
      cache: 'no-store',
    });
    if (!resp.ok) {
      return { configured: false, connected: false, email: null, scopeLevel: 'none' };
    }
    return (await resp.json()) as ServerCalendarStatus;
  } catch {
    return { configured: false, connected: false, email: null, scopeLevel: 'none' };
  }
}

export async function fetchServerCalendars(): Promise<{
  email: string;
  scopeLevel: 'readonly' | 'events';
  calendars: GoogleCalendarItem[];
}> {
  const resp = await fetch('/api/google-calendar/calendars', {
    cache: 'no-store',
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: 'Failed to load calendars' }));
    throw new Error(err.error || 'Failed to load Google Calendars');
  }
  return resp.json();
}

export async function fetchServerEvents(params: {
  calendarIds: string[];
  timeZone: string;
}): Promise<ExternalCalendarEvent[]> {
  if (params.calendarIds.length === 0) return [];
  const timeMin = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const timeMax = new Date(Date.now() + 90 * 86_400_000).toISOString();
  const query = new URLSearchParams({
    calendarIds: params.calendarIds.join(','),
    timeMin,
    timeMax,
    timeZone: params.timeZone,
  });
  const resp = await fetch(`/api/google-calendar/events?${query.toString()}`, {
    cache: 'no-store',
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: 'Failed to load events' }));
    throw new Error(err.error || 'Failed to load Google Calendar events');
  }
  const data = (await resp.json()) as { events: ExternalCalendarEvent[] };
  return data.events || [];
}

export async function createServerCalendarEvent(params: {
  task: Task;
  calendarId: string;
  timeZone: string;
}): Promise<{ googleEventId: string; googleCalendarId: string }> {
  const date =
    params.task.scheduledDate ||
    params.task.dueDate ||
    new Date().toISOString().slice(0, 10);
  const resp = await fetch('/api/google-calendar/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      calendarId: params.calendarId,
      payload: {
        taskId: params.task.id,
        title: params.task.title,
        notes: params.task.notes,
        date,
        startTime: params.task.scheduledStartTime,
        durationMinutes: params.task.estimatedDuration,
        timeZone: params.timeZone,
      },
    }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: 'Failed to create event' }));
    throw new Error(err.error || 'Failed to create Google Calendar event');
  }
  return resp.json();
}

export async function patchServerCalendarEvent(params: {
  task: Task;
  calendarId: string;
  eventId: string;
  timeZone: string;
}): Promise<{ googleEventId: string; googleCalendarId: string }> {
  const date =
    params.task.scheduledDate ||
    params.task.dueDate ||
    new Date().toISOString().slice(0, 10);
  const resp = await fetch('/api/google-calendar/events', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      calendarId: params.calendarId,
      eventId: params.eventId,
      payload: {
        taskId: params.task.id,
        title: params.task.title,
        notes: params.task.notes,
        date,
        startTime: params.task.scheduledStartTime,
        durationMinutes: params.task.estimatedDuration,
        timeZone: params.timeZone,
      },
    }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: 'Failed to update event' }));
    throw new Error(err.error || 'Failed to update Google Calendar event');
  }
  return resp.json();
}

export async function deleteServerCalendarEvent(params: {
  calendarId: string;
  eventId: string;
}): Promise<void> {
  const query = new URLSearchParams({
    calendarId: params.calendarId,
    eventId: params.eventId,
  });
  const resp = await fetch(`/api/google-calendar/events?${query.toString()}`, {
    method: 'DELETE',
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: 'Failed to delete event' }));
    throw new Error(err.error || 'Failed to delete Google Calendar event');
  }
}

export async function disconnectServerCalendar(): Promise<void> {
  await fetch('/api/google-calendar/disconnect', { method: 'POST' });
}
