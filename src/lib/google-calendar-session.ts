import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { NextResponse } from 'next/server';

export const GCAL_SESSION_COOKIE = 'cadence_gcal_session';
export const GCAL_STATE_COOKIE = 'cadence_gcal_oauth_state';

export interface GoogleCalendarSession {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs: number;
  email: string;
  scopeLevel: 'readonly' | 'events';
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      (process.env.SESSION_SECRET?.trim()?.length ?? 0) >= 16
  );
}

export function getGoogleOAuthConfig(requestOrigin: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || requestOrigin).replace(
    /\/+$/,
    ''
  );
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `${appUrl}/api/google-calendar/callback`;

  return { clientId, clientSecret, appUrl, redirectUri };
}

function getEncryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET must be configured with at least 16 characters.');
  }
  return createHash('sha256').update(secret).digest();
}

export function encryptSessionPayload(session: GoogleCalendarSession): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(session), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64url');
}

export function decryptSessionPayload(token: string): GoogleCalendarSession | null {
  try {
    const key = getEncryptionKey();
    const buf = Buffer.from(token, 'base64url');
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const authTag = buf.subarray(12, 28);
    const ciphertext = buf.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(decrypted) as GoogleCalendarSession;
    if (!parsed || typeof parsed.accessToken !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function generateOAuthStateToken(): string {
  return randomBytes(24).toString('base64url');
}

export function verifyOAuthStateToken(expected: string | undefined, received: string | null): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function setSessionCookie(res: NextResponse, session: GoogleCalendarSession): void {
  const value = encryptSessionPayload(session);
  res.cookies.set(GCAL_SESSION_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export function clearSessionCookies(res: NextResponse): void {
  res.cookies.set(GCAL_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(GCAL_STATE_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
