import { ForbiddenException } from '@nestjs/common';

export function hasActiveProSubscription(tenant: any, now = new Date()): boolean {
  if (!tenant) return false;
  const planTier = String(tenant.planTier || '').trim().toUpperCase();
  const subStatus = String(tenant.subscriptionStatus || '').trim().toUpperCase();
  const tenantStatus = String(tenant.status || 'ACTIVE').trim().toUpperCase();

  if (planTier !== 'PRO') return false;
  if (subStatus !== 'ACTIVE') return false;
  if (tenantStatus === 'SUSPENDED') return false;
  if (!tenant.currentPeriodEnd) return false;

  const periodEnd = new Date(tenant.currentPeriodEnd);
  if (Number.isNaN(periodEnd.getTime())) return false;
  if (now.getTime() > periodEnd.getTime()) return false;

  return true;
}

export function assertActiveProSubscription(tenant: any): void {
  if (!hasActiveProSubscription(tenant)) {
    throw new ForbiddenException({
      code: 'PRO_SUBSCRIPTION_REQUIRED',
      message:
        'Customer Feedback Service is available exclusively to stores with an active PRO subscription.',
    });
  }
}
