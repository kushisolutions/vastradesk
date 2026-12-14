import { PrismaService } from '../prisma/prisma.service';
import { getQuotaForTier } from './wa-plans.config';

export interface WhatsAppQuotaSnapshot {
  monthlyQuota: number;
  usedCurrent: number;
  addonRemaining: number;
  totalQuota: number;
  remainingTotal: number;
}

export interface ConsumeWhatsAppQuotaResult {
  allowed: boolean;
  source?: 'BASE' | 'ADDON';
  remainingTotal: number;
  reason?: 'QUOTA_EXHAUSTED' | 'TENANT_NOT_FOUND';
  message?: string;
  quota?: WhatsAppQuotaSnapshot;
}

export function buildQuotaSnapshot(params: {
  planTier?: string | null;
  waQuotaMonthly?: number | null;
  waUsedCurrent?: number | null;
  waAddonRemaining?: number | null;
}): WhatsAppQuotaSnapshot {
  const monthlyQuota = Math.max(
    0,
    Number(params.waQuotaMonthly ?? getQuotaForTier(params.planTier)),
  );
  const usedCurrent = Math.max(0, Number(params.waUsedCurrent ?? 0));
  const addonRemaining = Math.max(0, Number(params.waAddonRemaining ?? 0));

  const baseRemaining = Math.max(0, monthlyQuota - usedCurrent);
  const totalQuota = monthlyQuota + addonRemaining;
  const remainingTotal = baseRemaining + addonRemaining;

  return {
    monthlyQuota,
    usedCurrent,
    addonRemaining,
    totalQuota,
    remainingTotal,
  };
}

export async function consumeWhatsAppQuota(
  prisma: PrismaService,
  tenantId: string,
  count = 1,
): Promise<ConsumeWhatsAppQuotaResult> {
  const qty = Math.max(1, Math.floor(count));

  return prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        planTier: true,
        waQuotaMonthly: true,
        waUsedCurrent: true,
        waAddonRemaining: true,
      },
    });

    if (!tenant) {
      return {
        allowed: false,
        remainingTotal: 0,
        reason: 'TENANT_NOT_FOUND',
        message: 'Store account not found for WhatsApp quota verification.',
      };
    }

    const monthlyQuota = Number(
      tenant.waQuotaMonthly || getQuotaForTier(tenant.planTier),
    );
    const usedCurrent = Math.max(0, Number(tenant.waUsedCurrent || 0));
    const addonRemaining = Math.max(0, Number(tenant.waAddonRemaining || 0));
    const baseRemaining = Math.max(0, monthlyQuota - usedCurrent);

    if (baseRemaining >= qty) {
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          waUsedCurrent: { increment: qty },
        },
      });

      const nextUsed = usedCurrent + qty;
      const snapshot = buildQuotaSnapshot({
        planTier: tenant.planTier,
        waQuotaMonthly: monthlyQuota,
        waUsedCurrent: nextUsed,
        waAddonRemaining: addonRemaining,
      });

      return {
        allowed: true,
        source: 'BASE',
        remainingTotal: snapshot.remainingTotal,
        quota: snapshot,
      };
    }

    if (baseRemaining + addonRemaining >= qty) {
      const fromAddon = qty - baseRemaining;
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          ...(baseRemaining > 0
            ? { waUsedCurrent: { increment: baseRemaining } }
            : {}),
          waAddonRemaining: { decrement: fromAddon },
        },
      });

      const nextUsed = usedCurrent + baseRemaining;
      const nextAddon = addonRemaining - fromAddon;
      const snapshot = buildQuotaSnapshot({
        planTier: tenant.planTier,
        waQuotaMonthly: monthlyQuota,
        waUsedCurrent: nextUsed,
        waAddonRemaining: nextAddon,
      });

      return {
        allowed: true,
        source: 'ADDON',
        remainingTotal: snapshot.remainingTotal,
        quota: snapshot,
      };
    }

    const snapshot = buildQuotaSnapshot({
      planTier: tenant.planTier,
      waQuotaMonthly: monthlyQuota,
      waUsedCurrent: usedCurrent,
      waAddonRemaining: addonRemaining,
    });

    return {
      allowed: false,
      remainingTotal: snapshot.remainingTotal,
      reason: 'QUOTA_EXHAUSTED',
      message:
        'WhatsApp message quota exhausted. Buy a WhatsApp Quota Add-On pack to send customer alerts.',
      quota: snapshot,
    };
  });
}