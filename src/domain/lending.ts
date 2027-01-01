/**
 * Centralized JCMT lending formulas (ported from jcmt-backup-20261211).
 * Timezone for calendar status: Asia/Manila (date-only, no clock time).
 * Money results are rounded to centavos (PHP).
 */

import { roundPhp } from "@/lib/money";

export type LoanStatusLabel =
  | ""
  | "CANCELLED"
  | "FULLY PAID"
  | "DUE TODAY"
  | "FOR DUE"
  | "ACTIVE"
  | "PAST DUE"
  | "OVER DUE"
  | "Transferred to another account";

/** Normalize interest rate: "12%" or 12 => 0.12; 0.12 stays 0.12 */
export function normalizeInterestRate(rate: number | string): number {
  if (typeof rate === "string") {
    const trimmed = rate.trim();
    if (trimmed.includes("%")) {
      return parseFloat(trimmed.replace("%", "")) / 100;
    }
    const n = parseFloat(trimmed);
    if (Number.isNaN(n)) return 0;
    return n > 1 ? n / 100 : n;
  }
  if (Number.isNaN(rate)) return 0;
  return rate > 1 ? rate / 100 : rate;
}

/** interestAmount = principal × termMonths × rate, in centavos */
export function interestAmount(
  principal: number,
  termMonths: number,
  interestRate: number | string
): number {
  return roundPhp(
    roundPhp(principal) * termMonths * normalizeInterestRate(interestRate)
  );
}

/** totalReceivable = principal + interestAmount + additionalInterest */
export function totalReceivable(
  principal: number,
  termMonths: number,
  interestRate: number | string,
  additionalInterest = 0
): number {
  return roundPhp(
    roundPhp(principal) +
      interestAmount(principal, termMonths, interestRate) +
      roundPhp(additionalInterest)
  );
}

/** dailyPayment = totalReceivable / (termMonths × 30) */
export function dailyPayment(
  principal: number,
  termMonths: number,
  interestRate: number | string,
  additionalInterest = 0
): number {
  const receivable = totalReceivable(
    principal,
    termMonths,
    interestRate,
    additionalInterest
  );
  const days = termMonths * 30;
  return days > 0 ? roundPhp(receivable / days) : 0;
}

/**
 * balance = totalReceivable − totalPayment + shortOver, in centavos.
 * A short still counts when nothing has been collected yet.
 */
export function loanBalance(
  receivable: number,
  totalPayment: number,
  shortOver = 0
): number {
  return roundPhp(receivable - totalPayment + shortOver);
}

/** YYYY-MM-DD only */
export function toYmd(input: string | Date): string {
  if (typeof input === "string") {
    return input.slice(0, 10);
  }
  const y = input.getUTCFullYear();
  const m = String(input.getUTCMonth() + 1).padStart(2, "0");
  const d = String(input.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** UTC midnight for a YYYY-MM-DD calendar day. Rejects impossible dates such as Feb 31. */
export function parseDateOnly(input: string | null | undefined): Date | null {
  if (!input) return null;
  const ymd = input.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(5, 7));
  const day = Number(ymd.slice(8, 10));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

/** Exclusive end of a date-only UTC day (next midnight). */
export function dateOnlyNext(date: Date): Date {
  return new Date(date.getTime() + 86_400_000);
}

/**
 * Calendar-day difference: due − reference.
 * Positive = due in the future, 0 = due on reference day, negative = already past.
 * Matches jcm_due_day_diff (Asia/Manila date-only semantics via YMD strings).
 */
export function dueDayDiff(
  dueDate: string | Date | null | undefined,
  referenceDate?: string | Date | null
): number {
  if (dueDate === null || dueDate === undefined || dueDate === "" || dueDate === "0000-00-00") {
    return 0;
  }
  const dueYmd = toYmd(dueDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueYmd)) return 0;

  let refYmd: string;
  if (referenceDate === null || referenceDate === undefined || referenceDate === "") {
    refYmd = manilaTodayYmd();
  } else {
    refYmd = toYmd(referenceDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(refYmd)) {
      refYmd = manilaTodayYmd();
    }
  }

  const dueMs = Date.UTC(
    Number(dueYmd.slice(0, 4)),
    Number(dueYmd.slice(5, 7)) - 1,
    Number(dueYmd.slice(8, 10))
  );
  const refMs = Date.UTC(
    Number(refYmd.slice(0, 4)),
    Number(refYmd.slice(5, 7)) - 1,
    Number(refYmd.slice(8, 10))
  );
  return Math.round((dueMs - refMs) / 86400000);
}

export function manilaTodayYmd(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Port of getLoanStatus from loan_client.php / daily_collection_sheet.php
 */
export function getLoanStatus(
  balance: number | string | null | undefined,
  dueDiff: number,
  totalPayment: number,
  totalReceivable = 0,
  priorSystemFullyPaid: number | boolean = 0
): LoanStatusLabel {
  if (balance === "" || balance === null || balance === undefined) {
    return "";
  }
  const parsed = typeof balance === "string" ? parseFloat(balance) : balance;
  if (!Number.isFinite(parsed)) return "";
  const bal = roundPhp(parsed);
  const prior = priorSystemFullyPaid === true || priorSystemFullyPaid === 1;

  if (bal === 0 && totalPayment === 0 && totalReceivable === 0) {
    return "CANCELLED";
  }
  // Overpaid loans (negative balance) are settled, never overdue.
  if (bal <= 0 || prior) {
    return "FULLY PAID";
  }
  if (dueDiff === 0) {
    return "DUE TODAY";
  }
  if (dueDiff > 0 && dueDiff <= 5) {
    return "FOR DUE";
  }
  if (dueDiff > 5) {
    return "ACTIVE";
  }
  if (dueDiff < 0 && dueDiff > -30) {
    return "PAST DUE";
  }
  if (dueDiff <= -30) {
    return "OVER DUE";
  }
  return "";
}

export function computeLoanFigures(input: {
  principal: number;
  termMonths: number;
  interestRate: number | string;
  additionalInterest?: number;
  totalPayment?: number;
  shortOver?: number;
  priorSystemFullyPaid?: boolean;
  /** Signed penalty adjustment: positive adds to the balance, negative reduces it. */
  penalty?: number;
  /** Loan moved to a different account: balance becomes zero in this area. */
  transferredOut?: boolean;
  dueDate: string | Date;
  referenceDate?: string | Date;
}) {
  const additionalInterest = input.additionalInterest ?? 0;
  const interest = interestAmount(
    input.principal,
    input.termMonths,
    input.interestRate
  );
  const receivable = totalReceivable(
    input.principal,
    input.termMonths,
    input.interestRate,
    additionalInterest
  );
  const daily = dailyPayment(
    input.principal,
    input.termMonths,
    input.interestRate,
    additionalInterest
  );
  let totalPayment = input.totalPayment ?? 0;
  let balance = loanBalance(receivable, totalPayment, input.shortOver ?? 0);
  if (input.penalty) {
    balance = roundPhp(balance + roundPhp(input.penalty));
  }
  if (input.priorSystemFullyPaid) {
    balance = 0;
    totalPayment = receivable;
  }
  if (input.transferredOut) {
    balance = 0;
  }
  const diff = dueDayDiff(input.dueDate, input.referenceDate);
  const status: LoanStatusLabel = input.transferredOut
    ? "Transferred to another account"
    : getLoanStatus(
        balance,
        diff,
        totalPayment,
        receivable,
        input.priorSystemFullyPaid ? 1 : 0
      );
  return {
    interestAmount: interest,
    totalReceivable: receivable,
    dailyPayment: daily,
    balance,
    totalPayment,
    dueDiff: diff,
    status,
  };
}

export function statusCssKey(status: string): string {
  return status.toLowerCase().replace(/\s+/g, "-");
}
