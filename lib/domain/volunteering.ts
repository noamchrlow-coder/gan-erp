import { VolunteerLog, VolunteerStatus } from './types';

export const VOLUNTEER_HOURS_PER_BLOCK = 10;
export const VOLUNTEER_DISCOUNT_PER_BLOCK = 650; // 65 ש"ח לשעה שקולה
export const MAX_MONTHLY_DISCOUNTED_HOURS = 20; // תקרה של 20 שעות = 1,300 ש"ח בחודש
export const PASSIVE_APPROVAL_DAYS = 7;

export function isCountedVolunteerStatus(status: VolunteerStatus): boolean {
  return status === 'approved' || status === 'auto_approved';
}

/**
 * בודק האם דיווח התנדבות עבר את חלון האישור הפסיבי וזכאי לאישור אוטומטי
 */
export function resolvePassiveApprovalStatus(
  log: VolunteerLog,
  nowIso: string = new Date().toISOString()
): VolunteerStatus {
  if (log.status !== 'pending' || !log.isPassiveEligible) {
    return log.status;
  }

  const nowMs = new Date(nowIso).getTime();
  const expiresMs = new Date(log.passiveExpiresAt).getTime();

  if (!Number.isNaN(nowMs) && !Number.isNaN(expiresMs) && nowMs >= expiresMs) {
    return 'auto_approved';
  }

  return log.status;
}

export interface MonthlyVolunteerSummary {
  householdId: string;
  monthKey: string;
  rolloverFromPrevMonth: number;
  approvedNewHours: number;
  pendingHours: number;
  totalAvailableHours: number;
  discountedHoursApplied: number; // עד תקרת 20 שעות לחודש
  discountAmountShekels: number; // בכפולות של 10 שעות = 650 ש"ח
  rolloverToNextMonth: number; // יתרה שגלשת מעבר ל-20 שעות המנוצלות
}

/**
 * מחשב סיכום התנדבות חודשי למשק בית:
 * - מביא בחשבון שעות שגלשו מהחודש הקודם + שעות שאושרו (או אושרו פסיבית) החודש
 * - מחשב הנחה לפי בלוקים של 10 שעות = 650 ש"ח, עד תקרה של 20 שעות (1,300 ש"ח)
 * - מחשב את היתרה שממשיכה לחודש הבא
 */
export function calculateMonthlyVolunteerSummary(params: {
  householdId: string;
  monthKey: string;
  rolloverFromPrevMonth: number;
  logs: VolunteerLog[];
  nowIso?: string;
}): MonthlyVolunteerSummary {
  const { householdId, monthKey, rolloverFromPrevMonth, logs, nowIso } = params;

  const cleanRolloverIn = Math.max(0, rolloverFromPrevMonth);

  const monthLogs = logs.filter(
    (log) => log.householdId === householdId && log.monthKey === monthKey
  );

  let approvedNewHours = 0;
  let pendingHours = 0;

  for (const log of monthLogs) {
    const resolvedStatus = resolvePassiveApprovalStatus(log, nowIso);
    if (isCountedVolunteerStatus(resolvedStatus)) {
      approvedNewHours += Math.max(0, log.hours);
    } else if (resolvedStatus === 'pending') {
      pendingHours += Math.max(0, log.hours);
    }
  }

  const totalAvailableHours = Number((cleanRolloverIn + approvedNewHours).toFixed(2));

  // תקרת ניצול להנחה בחודש נתון היא 20 שעות
  const cappedForDiscount = Math.min(totalAvailableHours, MAX_MONTHLY_DISCOUNTED_HOURS);

  // ההנחה מחושבת בבלוקים שלמים של 10 שעות (10 שעות = 650 ש"ח, 20 שעות = 1,300 ש"ח)
  const fullBlocks = Math.floor(cappedForDiscount / VOLUNTEER_HOURS_PER_BLOCK);
  const discountedHoursApplied = fullBlocks * VOLUNTEER_HOURS_PER_BLOCK;
  const discountAmountShekels = fullBlocks * VOLUNTEER_DISCOUNT_PER_BLOCK;

  // כל שעה מעבר לשעות שנוצלו להנחה החודש עוברת לחודש הבא
  const rolloverToNextMonth = Number(
    Math.max(0, totalAvailableHours - discountedHoursApplied).toFixed(2)
  );

  return {
    householdId,
    monthKey,
    rolloverFromPrevMonth: cleanRolloverIn,
    approvedNewHours: Number(approvedNewHours.toFixed(2)),
    pendingHours: Number(pendingHours.toFixed(2)),
    totalAvailableHours,
    discountedHoursApplied,
    discountAmountShekels,
    rolloverToNextMonth,
  };
}

/**
 * מחשב חיוב שכר לימוד חודשי נטו לאחר הנחת התנדבות
 */
export function calculateNetTuitionDue(params: {
  baseTuitionShekels: number;
  volunteerDiscountShekels: number;
  amountPaidShekels?: number;
}): {
  netDueShekels: number;
  remainingBalanceShekels: number;
} {
  const base = Math.max(0, params.baseTuitionShekels);
  const discount = Math.max(0, params.volunteerDiscountShekels);
  const paid = Math.max(0, params.amountPaidShekels ?? 0);

  const netDueShekels = Math.max(0, base - discount);
  const remainingBalanceShekels = Math.max(0, netDueShekels - paid);

  return {
    netDueShekels,
    remainingBalanceShekels,
  };
}