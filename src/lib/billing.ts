import { prisma } from "./prisma";
import type { SubscriptionStatus } from "@prisma/client";

/** Placeholder GCash number shown until Hostinger env is set. */
export const GCASH_PLACEHOLDER_NUMBER = "09XXXXXXXXX";

export type BillingGateInput = {
  status: SubscriptionStatus | null | undefined;
  currentPeriodEnd?: Date | null;
  now?: Date;
};

/**
 * Writes allowed only for TRIAL/ACTIVE and only while the current period
 * has not ended. PAST_DUE / SUSPENDED / CANCELLED / missing / expired → locked.
 * Does not mutate the database.
 */
export function subscriptionAllowsWrites(
  status: SubscriptionStatus | null | undefined,
  currentPeriodEnd?: Date | null,
  now: Date = new Date()
): boolean {
  if (status !== "ACTIVE" && status !== "TRIAL") return false;
  if (currentPeriodEnd && currentPeriodEnd.getTime() < now.getTime()) {
    return false;
  }
  return true;
}

/** Effective status for UI: expired TRIAL/ACTIVE surfaces as PAST_DUE. */
export function effectiveSubscriptionStatus(
  status: SubscriptionStatus | null | undefined,
  currentPeriodEnd?: Date | null,
  now: Date = new Date()
): SubscriptionStatus | null {
  if (!status) return null;
  if (
    (status === "ACTIVE" || status === "TRIAL") &&
    currentPeriodEnd &&
    currentPeriodEnd.getTime() < now.getTime()
  ) {
    return "PAST_DUE";
  }
  return status;
}

export async function getOrgBillingGate(organizationId: string, now: Date = new Date()) {
  const sub = await prisma.subscription.findUnique({
    where: { organizationId },
    include: { plan: true },
  });
  const status = sub?.status ?? null;
  const periodEnd = sub?.currentPeriodEnd ?? null;
  return {
    subscription: sub,
    canWrite: subscriptionAllowsWrites(status, periodEnd, now),
    status,
    effectiveStatus: effectiveSubscriptionStatus(status, periodEnd, now),
  };
}

export function gcashConfig() {
  const number = process.env.GCASH_NUMBER || GCASH_PLACEHOLDER_NUMBER;
  const name = process.env.GCASH_NAME || "Lending Subscription";
  return {
    number,
    name,
    isPlaceholder: number === GCASH_PLACEHOLDER_NUMBER || !process.env.GCASH_NUMBER,
  };
}

/**
 * Upgrade invoice amount: difference in setup fees (Growth − current),
 * floored at Growth monthly price so upgrades are never free.
 */
export function upgradeAmountPhp(
  currentSetupFeePhp: number,
  targetSetupFeePhp: number,
  targetMonthlyPricePhp: number
): number {
  const delta = targetSetupFeePhp - currentSetupFeePhp;
  return Math.max(delta, targetMonthlyPricePhp);
}

/**
 * Add calendar months without overflowing the day.
 * 31 Jan + 1 month is 28 Feb (or 29 in a leap year), not March.
 * Uses the date's local calendar fields, same as the previous setMonth calls.
 */
export function addMonthsClamped(start: Date, months: number): Date {
  const year = start.getFullYear();
  const month = start.getMonth();
  const day = start.getDate();
  const hours = start.getHours();
  const minutes = start.getMinutes();
  const seconds = start.getSeconds();
  const ms = start.getMilliseconds();
  const target = new Date(year, month + months, 1, hours, minutes, seconds, ms);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return target;
}

const GCASH_REFERENCE = /^[A-Za-z0-9][A-Za-z0-9._-]{3,63}$/;

/** Trim a GCash receipt reference. Null when it is empty or not a receipt id. */
export function normalizeGcashReference(raw: string): string | null {
  const value = raw.trim().replace(/\s+/g, "");
  if (!GCASH_REFERENCE.test(value)) return null;
  return value;
}
