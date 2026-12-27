import { UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { getJwtSecret } from './session.util';

export const DELIVERY_PARTNER_USERNAME_PREFIX = 'dp_';

export function isDeliveryPartnerUser(user: {
  role?: string | null;
  username?: string | null;
} | null | undefined): boolean {
  if (!user) return false;
  return (
    String(user.role || '').toUpperCase() === 'STAFF' &&
    String(user.username || '')
      .trim()
      .toLowerCase()
      .startsWith(DELIVERY_PARTNER_USERNAME_PREFIX)
  );
}

export interface RiderStopTokenClaims {
  scope: 'RIDER_STOP';
  taskId: string;
  tenantId: string;
  orderId: string;
  iat: number;
  exp: number;
}

export function signRiderStopToken(params: {
  taskId: string;
  tenantId: string;
  orderId: string;
  ttlSeconds?: number;
}): { token: string; expiresAt: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = params.ttlSeconds ?? 24 * 60 * 60; // 24 hours
  const exp = nowSec + ttl;

  const headerB64 = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    'utf8',
  ).toString('base64url');
  const payload: RiderStopTokenClaims = {
    scope: 'RIDER_STOP',
    taskId: params.taskId,
    tenantId: params.tenantId,
    orderId: params.orderId,
    iat: nowSec,
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = createHmac('sha256', getJwtSecret())
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  return {
    token: `${headerB64}.${payloadB64}.${sigB64}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyRiderStopToken(token: string): RiderStopTokenClaims {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 3) {
    throw new UnauthorizedException('This delivery stop link is invalid.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const expectedSig = createHmac('sha256', getJwtSecret())
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new UnauthorizedException('This delivery stop link is invalid.');
  }

  let payload: any;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new UnauthorizedException('This delivery stop link is invalid.');
  }

  if (
    payload?.scope !== 'RIDER_STOP' ||
    !payload?.taskId ||
    !payload?.tenantId ||
    !payload?.orderId
  ) {
    throw new UnauthorizedException('This delivery stop link is invalid.');
  }

  if (payload.exp && Date.now() >= Number(payload.exp) * 1000) {
    throw new UnauthorizedException(
      'This delivery stop link has expired. Ask the store for a fresh link.',
    );
  }

  return payload as RiderStopTokenClaims;
}
