import { UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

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
  return payload;
}

export function extractTokenFromRequest(req: any, authHeader?: string): string | null {
  const cookieHeader: string | undefined = req?.headers?.cookie;
  if (cookieHeader) {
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
  }

  const bearer = (authHeader || req?.headers?.authorization || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  return bearer || null;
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

export function buildSessionCookie(token: string, req?: any): string {
  const isHttps =
    Boolean(req?.secure) ||
    String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase() === 'https';
  const maxAge = 7 * 24 * 60 * 60; // 7 days
  return [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
    ...(isHttps ? ['Secure'] : []),
  ].join('; ');
}

export function buildClearSessionCookie(req?: any): string {
  const isHttps =
    Boolean(req?.secure) ||
    String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase() === 'https';
  return [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    ...(isHttps ? ['Secure'] : []),
  ].join('; ');
}