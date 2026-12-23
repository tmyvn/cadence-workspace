import { NextRequest, NextResponse } from 'next/server';
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  fetchGoogleEventsForCalendar,
  patchGoogleCalendarEvent,
  refreshAccessTokenIfNeeded,
  type TaskEventPayloadInput,
} from '@/lib/google-calendar-api';
import {
  decryptSessionPayload,
  GCAL_SESSION_COOKIE,
  getGoogleOAuthConfig,
  isGoogleOAuthConfigured,
  setSessionCookie,
} from '@/lib/google-calendar-session';

export const runtime = 'nodejs';

async function getAuthenticatedSession(request: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return { error: NextResponse.json({ error: 'Not configured' }, { status: 503 }) };
  }
  const raw = request.cookies.get(GCAL_SESSION_COOKIE)?.value;
  const session = raw ? decryptSessionPayload(raw) : null;
  if (!session) {
    return { error: NextResponse.json({ error: 'Not connected' }, { status: 401 }) };
  }
  const { clientId, clientSecret } = getGoogleOAuthConfig(request.nextUrl.origin);
  const { session: activeSession, refreshed } = await refreshAccessTokenIfNeeded(
    session,
    clientId,
    clientSecret
  );
  return { session: activeSession, refreshed };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthenticatedSession(request);
    if ('error' in auth && auth.error) return auth.error;

    const calendarIdsParam = request.nextUrl.searchParams.get('calendarIds') || 'primary';
    const calendarIds = calendarIdsParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const timeMin =
      request.nextUrl.searchParams.get('timeMin') ||
      new Date(Date.now() - 30 * 86_400_000).toISOString();
    const timeMax =
      request.nextUrl.searchParams.get('timeMax') ||
      new Date(Date.now() + 60 * 86_400_000).toISOString();
    const fallbackTimeZone =
      request.nextUrl.searchParams.get('timeZone') || 'UTC';

    const perCalendar = await Promise.all(
      calendarIds.map((calendarId) =>
        fetchGoogleEventsForCalendar({
          accessToken: auth.session.accessToken,
          calendarId,
          timeMin,
          timeMax,
          fallbackTimeZone,
        }).catch(() => [])
      )
    );

    const events = perCalendar.flat();
    const response = NextResponse.json({ events });
    if (auth.refreshed) setSessionCookie(response, auth.session);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch events';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthenticatedSession(request);
    if ('error' in auth && auth.error) return auth.error;

    if (auth.session.scopeLevel !== 'events') {
      return NextResponse.json(
        { error: 'Event creation permission (calendar.events) is required.' },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      calendarId: string;
      payload: TaskEventPayloadInput;
    };
    if (!body?.calendarId || !body?.payload?.title || !body?.payload?.date) {
      return NextResponse.json({ error: 'Invalid event payload' }, { status: 400 });
    }

    const created = await createGoogleCalendarEvent({
      accessToken: auth.session.accessToken,
      calendarId: body.calendarId,
      payload: body.payload,
    });

    const response = NextResponse.json({
      googleEventId: created.id,
      googleCalendarId: body.calendarId,
      htmlLink: created.htmlLink,
    });
    if (auth.refreshed) setSessionCookie(response, auth.session);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create event';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAuthenticatedSession(request);
    if ('error' in auth && auth.error) return auth.error;

    if (auth.session.scopeLevel !== 'events') {
      return NextResponse.json(
        { error: 'Event editing permission (calendar.events) is required.' },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      calendarId: string;
      eventId: string;
      payload: TaskEventPayloadInput;
    };
    if (!body?.calendarId || !body?.eventId || !body?.payload?.title) {
      return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
    }

    const updated = await patchGoogleCalendarEvent({
      accessToken: auth.session.accessToken,
      calendarId: body.calendarId,
      eventId: body.eventId,
      payload: body.payload,
    });

    const response = NextResponse.json({
      googleEventId: updated.id,
      googleCalendarId: body.calendarId,
      htmlLink: updated.htmlLink,
    });
    if (auth.refreshed) setSessionCookie(response, auth.session);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update event';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuthenticatedSession(request);
    if ('error' in auth && auth.error) return auth.error;

    if (auth.session.scopeLevel !== 'events') {
      return NextResponse.json(
        { error: 'Event deletion permission (calendar.events) is required.' },
        { status: 403 }
      );
    }

    const calendarId = request.nextUrl.searchParams.get('calendarId');
    const eventId = request.nextUrl.searchParams.get('eventId');
    if (!calendarId || !eventId) {
      return NextResponse.json(
        { error: 'calendarId and eventId query params are required' },
        { status: 400 }
      );
    }

    await deleteGoogleCalendarEvent({
      accessToken: auth.session.accessToken,
      calendarId,
      eventId,
    });

    const response = NextResponse.json({ deleted: true });
    if (auth.refreshed) setSessionCookie(response, auth.session);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete event';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
