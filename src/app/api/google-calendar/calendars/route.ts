import { NextRequest, NextResponse } from 'next/server';
import {
  fetchGoogleCalendars,
  refreshAccessTokenIfNeeded,
} from '@/lib/google-calendar-api';
import {
  decryptSessionPayload,
  GCAL_SESSION_COOKIE,
  getGoogleOAuthConfig,
  isGoogleOAuthConfigured,
  setSessionCookie,
} from '@/lib/google-calendar-session';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  }

  const raw = request.cookies.get(GCAL_SESSION_COOKIE)?.value;
  const session = raw ? decryptSessionPayload(raw) : null;
  if (!session) {
    return NextResponse.json({ error: 'Not connected' }, { status: 401 });
  }

  try {
    const { clientId, clientSecret } = getGoogleOAuthConfig(
      request.nextUrl.origin
    );
    const { session: activeSession, refreshed } =
      await refreshAccessTokenIfNeeded(session, clientId, clientSecret);

    const calendars = await fetchGoogleCalendars(activeSession.accessToken);
    const response = NextResponse.json({
      email: activeSession.email,
      scopeLevel: activeSession.scopeLevel,
      calendars,
    });
    if (refreshed) {
      setSessionCookie(response, activeSession);
    }
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Calendar list error';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
