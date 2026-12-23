import type { ExternalCalendarEvent, GoogleCalendarItem } from '@/types';
import { addDays, addMinutesToTime, pad2 } from '@/utils/dates';
import type { GoogleCalendarSession } from './google-calendar-session';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';

export const READONLY_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
];

export const EVENTS_WRITE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/userinfo.email',
];

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  scopeLevel: 'readonly' | 'events';
}): string {
  const scopes =
    params.scopeLevel === 'events' ? EVENTS_WRITE_SCOPES : READONLY_SCOPES;
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    scope: scopes.join(' '),
    state: params.state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresAtMs: number;
  scope: string;
}> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
  });

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Google token exchange failed (${resp.status}): ${text}`);
  }

  const data = (await resp.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000,
    scope: data.scope || '',
  };
}

export async function refreshAccessTokenIfNeeded(
  session: GoogleCalendarSession,
  clientId: string,
  clientSecret: string
): Promise<{ session: GoogleCalendarSession; refreshed: boolean }> {
  // Refresh if expiring within 2 minutes
  if (session.expiresAtMs - Date.now() > 120_000) {
    return { session, refreshed: false };
  }
  if (!session.refreshToken) {
    return { session, refreshed: false };
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: session.refreshToken,
    grant_type: 'refresh_token',
  });

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!resp.ok) {
    throw new Error(`Failed to refresh Google access token (${resp.status})`);
  }

  const data = (await resp.json()) as {
    access_token: string;
    expires_in?: number;
    scope?: string;
  };

  const hasEventsScope =
    session.scopeLevel === 'events' ||
    Boolean(data.scope?.includes('calendar.events'));

  return {
    refreshed: true,
    session: {
      ...session,
      accessToken: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000,
      scopeLevel: hasEventsScope ? 'events' : 'readonly',
    },
  };
}

export async function fetchGoogleAccountEmail(accessToken: string): Promise<string> {
  const resp = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) return 'Connected Google Account';
  const data = (await resp.json()) as { email?: string };
  return data.email || 'Connected Google Account';
}

export async function fetchGoogleCalendars(
  accessToken: string
): Promise<GoogleCalendarItem[]> {
  const resp = await fetch(`${GOOGLE_CALENDAR_API}/users/me/calendarList`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google Calendar list failed (${resp.status}): ${errText}`);
  }
  const data = (await resp.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      summaryOverride?: string;
      backgroundColor?: string;
      primary?: boolean;
      selected?: boolean;
      accessRole?: string;
      timeZone?: string;
    }>;
  };

  return (data.items || []).map((item) => {
    const role: GoogleCalendarItem['accessRole'] =
      item.accessRole === 'owner'
        ? 'owner'
        : item.accessRole === 'writer'
        ? 'writer'
        : 'reader';
    return {
      id: item.id,
      summary: item.summaryOverride || item.summary || item.id,
      color: item.backgroundColor || '#3B82F6',
      selected: Boolean(item.primary || item.selected),
      primary: Boolean(item.primary),
      accessRole: role,
      timeZone: item.timeZone || 'UTC',
    };
  });
}

/**
 * Formats an ISO dateTime string into { date: YYYY-MM-DD, time: HH:mm } inside the target IANA timezone
 * so timed events never suffer UTC date shifts.
 */
export function extractDateTimeInZone(
  isoString: string,
  timeZone: string
): { date: string; time: string } {
  const d = new Date(isoString);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(d);

    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value || '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return {
      date: `${get('year')}-${get('month')}-${get('day')}`,
      time: `${hour}:${get('minute')}`,
    };
  } catch {
    return {
      date: `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`,
      time: `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`,
    };
  }
}

export interface RawGoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  extendedProperties?: { private?: Record<string, string> };
}

export function normalizeGoogleEvent(
  raw: RawGoogleEvent,
  calendarId: string,
  fallbackTimeZone: string
): ExternalCalendarEvent | null {
  if (!raw.id || raw.status === 'cancelled' || !raw.start) return null;
  const tz = raw.start.timeZone || fallbackTimeZone || 'UTC';
  const linkedTaskId = raw.extendedProperties?.private?.cadenceTaskId;

  if (raw.start.date && !raw.start.dateTime) {
    // Google all-day end.date is exclusive; convert to inclusive for display
    const exclusiveEnd = raw.end?.date;
    const inclusiveEnd =
      exclusiveEnd && exclusiveEnd > raw.start.date
        ? addDays(exclusiveEnd, -1)
        : raw.start.date;

    return {
      id: raw.id,
      calendarId,
      title: raw.summary || '(No title)',
      date: raw.start.date,
      endDate: inclusiveEnd !== raw.start.date ? inclusiveEnd : undefined,
      isAllDay: true,
      location: raw.location,
      description: raw.description,
      timeZone: tz,
      source: linkedTaskId ? 'synced_task' : 'google_external',
      linkedTaskId,
    };
  }

  if (raw.start.dateTime) {
    const startParts = extractDateTimeInZone(raw.start.dateTime, tz);
    const endParts = raw.end?.dateTime
      ? extractDateTimeInZone(raw.end.dateTime, tz)
      : null;
    return {
      id: raw.id,
      calendarId,
      title: raw.summary || '(No title)',
      date: startParts.date,
      startTime: startParts.time,
      endTime: endParts?.time,
      isAllDay: false,
      location: raw.location,
      description: raw.description,
      timeZone: tz,
      source: linkedTaskId ? 'synced_task' : 'google_external',
      linkedTaskId,
    };
  }

  return null;
}

export async function fetchGoogleEventsForCalendar(params: {
  accessToken: string;
  calendarId: string;
  timeMin: string;
  timeMax: string;
  fallbackTimeZone: string;
}): Promise<ExternalCalendarEvent[]> {
  const query = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: params.timeMin,
    timeMax: params.timeMax,
    maxResults: '250',
  });
  const url = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(
    params.calendarId
  )}/events?${query.toString()}`;

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  if (!resp.ok) {
    throw new Error(`Failed to fetch events for ${params.calendarId} (${resp.status})`);
  }
  const data = (await resp.json()) as {
    timeZone?: string;
    items?: RawGoogleEvent[];
  };
  const tz = data.timeZone || params.fallbackTimeZone;
  return (data.items || [])
    .map((item) => normalizeGoogleEvent(item, params.calendarId, tz))
    .filter((ev): ev is ExternalCalendarEvent => ev !== null);
}

export interface TaskEventPayloadInput {
  taskId: string;
  title: string;
  notes?: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  durationMinutes?: number;
  timeZone: string;
}

export function buildGoogleCalendarEventBody(input: TaskEventPayloadInput) {
  const base = {
    summary: input.title,
    description: input.notes || 'Scheduled from Cadence personal workspace',
    extendedProperties: {
      private: {
        cadenceTaskId: input.taskId,
      },
    },
  };

  if (!input.startTime) {
    return {
      ...base,
      start: { date: input.date },
      end: { date: addDays(input.date, 1) },
    };
  }

  const duration = Math.max(5, input.durationMinutes || 60);
  const [startH, startM] = input.startTime.split(':').map(Number);
  const totalEndMinutes = (startH || 0) * 60 + (startM || 0) + duration;
  const endDate =
    totalEndMinutes >= 1440 ? addDays(input.date, 1) : input.date;
  const endTime = addMinutesToTime(input.startTime, duration);

  return {
    ...base,
    start: {
      dateTime: `${input.date}T${input.startTime}:00`,
      timeZone: input.timeZone,
    },
    end: {
      dateTime: `${endDate}T${endTime}:00`,
      timeZone: input.timeZone,
    },
  };
}

export async function createGoogleCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  payload: TaskEventPayloadInput;
}): Promise<{ id: string; htmlLink?: string }> {
  const url = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(
    params.calendarId
  )}/events`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildGoogleCalendarEventBody(params.payload)),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Google Calendar create event failed (${resp.status}): ${err}`);
  }
  return (await resp.json()) as { id: string; htmlLink?: string };
}

export async function patchGoogleCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  eventId: string;
  payload: TaskEventPayloadInput;
}): Promise<{ id: string; htmlLink?: string }> {
  const url = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(
    params.calendarId
  )}/events/${encodeURIComponent(params.eventId)}`;
  const resp = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildGoogleCalendarEventBody(params.payload)),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Google Calendar update event failed (${resp.status}): ${err}`);
  }
  return (await resp.json()) as { id: string; htmlLink?: string };
}

export async function deleteGoogleCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  eventId: string;
}): Promise<void> {
  const url = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(
    params.calendarId
  )}/events/${encodeURIComponent(params.eventId)}`;
  const resp = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  // Treat 404/410 as already deleted cleanly
  if (!resp.ok && resp.status !== 404 && resp.status !== 410) {
    const err = await resp.text();
    throw new Error(`Google Calendar delete event failed (${resp.status}): ${err}`);
  }
}
