import { NextRequest, NextResponse } from 'next/server';
import {
  decryptSessionPayload,
  GCAL_SESSION_COOKIE,
  isGoogleOAuthConfigured,
} from '@/lib/google-calendar-session';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const configured = isGoogleOAuthConfigured();
  if (!configured) {
    return NextResponse.json({
      configured: false,
      connected: false,
      email: null,
      scopeLevel: 'none',
    });
  }

  const rawCookie = request.cookies.get(GCAL_SESSION_COOKIE)?.value;
  if (!rawCookie) {
    return NextResponse.json({
      configured: true,
      connected: false,
      email: null,
      scopeLevel: 'none',
    });
  }

  const session = decryptSessionPayload(rawCookie);
  if (!session) {
    return NextResponse.json({
      configured: true,
      connected: false,
      email: null,
      scopeLevel: 'none',
    });
  }

  return NextResponse.json({
    configured: true,
    connected: true,
    email: session.email,
    scopeLevel: session.scopeLevel,
  });
}
