import { UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { isJtiRevoked } from '../../modules/auth/auth.controller';

export const SESSION_COOKIE_NAME = 'vd_session';

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'vastradesk_local_jwt_secret_change_in_prod';
}

export function verifyHs256Token(token: string, secret = getJwtSecret()): any {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Malformed token');
  const [headerB64, payloadB64, sigB64] = parts;
  const expectedSig = createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new Error('Invalid signature');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  if (payload.exp && Date.now() >= payload.exp * 1000) {
    throw new Error('Token expired');
  }
  if (payload.jti && isJtiRevoked(payload.jti)) {
    throw new Error('Token revoked');
  }
  return payload;
}

export function extractTokenFromRequest(req: any, _authHeader?: string): string | null {
  const cookieHeader: string | undefined = req?.headers?.cookie;
  if (!cookieHeader) return null;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const val = decodeURIComponent(pair.slice(eqIdx + 1).trim());
      if (val) return val;
    }
  }
  return null;
}

export function verifyRequestSession(req: any, authHeader?: string): any {
  const token = extractTokenFromRequest(req, authHeader);
  if (!token) {
    throw new UnauthorizedException('Please sign in to continue.');
  }
  try {
    return verifyHs256Token(token, getJwtSecret());
  } catch {
    throw new UnauthorizedException('Session expired. Please sign in again.');
  }
}

function resolveCookieSecurity(req?: any): { isHttps: boolean; sameSite: 'None' | 'Lax' } {
  const isHttps =
    Boolean(req?.secure) ||
    String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase() === 'https' ||
    process.env.NODE_ENV === 'production';
  return {
    isHttps,
    sameSite: isHttps ? 'None' : 'Lax',
  };
}

export function buildSessionCookie(token: string, req?: any): string {
  const { isHttps, sameSite } = resolveCookieSecurity(req);
  const maxAge = 7 * 24 * 60 * 60; // 7 days
  return [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `SameSite=${sameSite}`,
    `Max-Age=${maxAge}`,
    ...(isHttps ? ['Secure'] : []),
  ].join('; ');
}

export function buildClearSessionCookie(req?: any): string {
  const { isHttps, sameSite } = resolveCookieSecurity(req);
  return [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    `SameSite=${sameSite}`,
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ...(isHttps ? ['Secure'] : []),
  ].join('; ');
}