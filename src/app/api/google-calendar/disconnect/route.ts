import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookies,
  decryptSessionPayload,
  GCAL_SESSION_COOKIE,
} from '@/lib/google-calendar-session';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const raw = request.cookies.get(GCAL_SESSION_COOKIE)?.value;
  const session = raw ? decryptSessionPayload(raw) : null;

  if (session?.accessToken) {
    try {
      const tokenToRevoke = session.refreshToken || session.accessToken;
      await fetch(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`,
        { method: 'POST' }
      );
    } catch {
      // Best-effort revocation; always clear local session cookie regardless
    }
  }

  const response = NextResponse.json({ disconnected: true });
  clearSessionCookies(response);
  return response;
}
