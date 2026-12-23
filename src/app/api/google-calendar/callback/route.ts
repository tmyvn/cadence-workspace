import { NextRequest, NextResponse } from 'next/server';
import {
  exchangeCodeForTokens,
  fetchGoogleAccountEmail,
} from '@/lib/google-calendar-api';
import {
  decryptSessionPayload,
  GCAL_SESSION_COOKIE,
  GCAL_STATE_COOKIE,
  getGoogleOAuthConfig,
  isGoogleOAuthConfigured,
  setSessionCookie,
  verifyOAuthStateToken,
} from '@/lib/google-calendar-session';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const { clientId, clientSecret, appUrl, redirectUri } = getGoogleOAuthConfig(
    request.nextUrl.origin
  );

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${appUrl}/?calendar_error=not_configured`);
  }

  const errorParam = request.nextUrl.searchParams.get('error');
  if (errorParam) {
    return NextResponse.redirect(
      `${appUrl}/?calendar_error=${encodeURIComponent(errorParam)}`
    );
  }

  const code = request.nextUrl.searchParams.get('code');
  const receivedState = request.nextUrl.searchParams.get('state');
  const expectedState = request.cookies.get(GCAL_STATE_COOKIE)?.value;

  if (!code || !verifyOAuthStateToken(expectedState, receivedState)) {
    return NextResponse.redirect(`${appUrl}/?calendar_error=invalid_state`);
  }

  try {
    const tokens = await exchangeCodeForTokens({
      code,
      clientId,
      clientSecret,
      redirectUri,
    });

    const email = await fetchGoogleAccountEmail(tokens.accessToken);
    const existingRaw = request.cookies.get(GCAL_SESSION_COOKIE)?.value;
    const existingSession = existingRaw ? decryptSessionPayload(existingRaw) : null;

    const grantedWriteScope = tokens.scope.includes(
      'https://www.googleapis.com/auth/calendar.events'
    );

    const nextSession = {
      accessToken: tokens.accessToken,
      // Preserve previously issued refresh_token if Google omitted it on incremental scope upgrade
      refreshToken: tokens.refreshToken || existingSession?.refreshToken,
      expiresAtMs: tokens.expiresAtMs,
      email,
      scopeLevel: (grantedWriteScope ? 'events' : 'readonly') as 'readonly' | 'events',
    };

    const response = NextResponse.redirect(`${appUrl}/?calendar=connected`);
    setSessionCookie(response, nextSession);
    response.cookies.set(GCAL_STATE_COOKIE, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return response;
  } catch (err) {
    console.error('Google Calendar OAuth callback error:', err);
    return NextResponse.redirect(`${appUrl}/?calendar_error=token_exchange_failed`);
  }
}
