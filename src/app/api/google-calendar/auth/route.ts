import { NextRequest, NextResponse } from 'next/server';
import { buildGoogleAuthUrl } from '@/lib/google-calendar-api';
import {
  GCAL_STATE_COOKIE,
  generateOAuthStateToken,
  getGoogleOAuthConfig,
  isGoogleOAuthConfigured,
} from '@/lib/google-calendar-session';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          'Google Calendar OAuth is not configured on this server. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and SESSION_SECRET in .env.local or Vercel Environment Variables.',
      },
      { status: 503 }
    );
  }

  const requestedScope =
    request.nextUrl.searchParams.get('scope') === 'events'
      ? 'events'
      : 'readonly';

  const { clientId, redirectUri } = getGoogleOAuthConfig(
    request.nextUrl.origin
  );
  const state = generateOAuthStateToken();
  const authUrl = buildGoogleAuthUrl({
    clientId,
    redirectUri,
    state,
    scopeLevel: requestedScope,
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(GCAL_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 10, // 10 minutes
  });
  return response;
}
