import { PrismaService } from '../../common/prisma/prisma.service';
import { getQuotaForTier } from '../../common/billing/wa-plans.config';

export async function consumeWhatsAppQuota(
  prisma: PrismaService,
  tenantId: string,
  count = 1,
): Promise<{ allowed: boolean; source?: 'BASE' | 'ADDON'; remainingTotal: number }> {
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
      return { allowed: false, remainingTotal: 0 };
    }

    const monthlyQuota = Number(tenant.waQuotaMonthly || getQuotaForTier(tenant.planTier));
    const usedCurrent = Number(tenant.waUsedCurrent || 0);
    const addonRemaining = Number(tenant.waAddonRemaining || 0);
    const baseRemaining = Math.max(0, monthlyQuota - usedCurrent);

    if (baseRemaining >= qty) {
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          waUsedCurrent: { increment: qty },
        },
      });
      return {
        allowed: true,
        source: 'BASE',
        remainingTotal: baseRemaining - qty + addonRemaining,
      };
    }

    if (baseRemaining + addonRemaining >= qty) {
      const fromAddon = qty - baseRemaining;
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          ...(baseRemaining > 0 ? { waUsedCurrent: { increment: baseRemaining } } : {}),
          waAddonRemaining: { decrement: fromAddon },
        },
      });
      return {
        allowed: true,
        source: 'ADDON',
        remainingTotal: baseRemaining + addonRemaining - qty,
      };
    }

    return {
      allowed: false,
      remainingTotal: baseRemaining + addonRemaining,
    };
  });
}