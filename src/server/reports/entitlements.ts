import 'server-only';

import type { ReportAccessMode, ReportEntitlementDto, ReportStatus } from '@/entities/report';

/** Базовая стоимость подробного отчёта (копейки RUB) для отображения на экране закрытого доступа. */
export const DEFAULT_REPORT_PRICE_KOPECKS = 19_900;

/** Срок действия сформированного отчёта (72 часа). */
export const PUBLIC_REPORT_TTL_MS = 72 * 60 * 60 * 1000;

export function isReportsBillingEnabled(): boolean {
  return process.env.REPORTS_BILLING_ENABLED === 'true';
}

export function isReportExpired(
  report: { status: ReportStatus; expiresAt: Date | null },
  now = new Date(),
): boolean {
  if (report.status === 'expired') return true;
  return report.expiresAt !== null && report.expiresAt.getTime() <= now.getTime();
}

export function resolveReportEntitlement(
  report: {
    accessMode: ReportAccessMode;
    status: ReportStatus;
    expiresAt: Date | null;
  },
  now = new Date(),
): ReportEntitlementDto {
  const billingEnabled = isReportsBillingEnabled();
  const isReady = !isReportExpired(report, now);
  const unlocked = isReady && (
    report.accessMode === 'paid' ||
    (!billingEnabled && report.accessMode === 'test_free')
  );
  const canUnlockForTest = isReady && !billingEnabled && !unlocked;

  return {
    unlocked,
    accessMode: report.accessMode,
    billingEnabled,
    canUnlockForTest,
    priceRubKopecks: DEFAULT_REPORT_PRICE_KOPECKS,
  };
}
