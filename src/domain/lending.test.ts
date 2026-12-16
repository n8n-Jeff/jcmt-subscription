import { describe, expect, it } from "vitest";
import {
  dailyPayment,
  dateOnlyNext,
  dueDayDiff,
  getLoanStatus,
  interestAmount,
  loanBalance,
  normalizeInterestRate,
  parseDateOnly,
  totalReceivable,
  computeLoanFigures,
} from "./lending";

describe("normalizeInterestRate", () => {
  it("handles percent and decimal forms", () => {
    expect(normalizeInterestRate(0.12)).toBeCloseTo(0.12);
    expect(normalizeInterestRate(12)).toBeCloseTo(0.12);
    expect(normalizeInterestRate("12%")).toBeCloseTo(0.12);
  });
});

describe("money formulas", () => {
  it("interest = principal × term × rate", () => {
    expect(interestAmount(10000, 2, 0.1)).toBeCloseTo(2000);
  });

  it("total receivable adds additional interest", () => {
    expect(totalReceivable(10000, 2, 0.1, 500)).toBeCloseTo(12500);
  });

  it("daily payment = receivable / (term × 30)", () => {
    // 12500 / 60
    expect(dailyPayment(10000, 2, 0.1, 500)).toBeCloseTo(12500 / 60);
  });

  it("balance = receivable − payments + shortOver", () => {
    expect(loanBalance(12500, 0, 0)).toBe(12500);
    expect(loanBalance(12500, 2500, 100)).toBeCloseTo(10100);
    expect(loanBalance(1000, 0, 25)).toBe(1025);
  });

  it("rounds interest and daily payment to centavos", () => {
    expect(interestAmount(3333.33, 3, 0.07)).toBe(700);
    expect(dailyPayment(10000, 2, 0.1, 500)).toBe(208.33);
  });
});

describe("dueDayDiff", () => {
  it("is calendar-day based", () => {
    expect(dueDayDiff("2025-11-10", "2025-11-06")).toBe(4);
    expect(dueDayDiff("2025-11-06", "2025-11-06")).toBe(0);
    expect(dueDayDiff("2025-11-01", "2025-11-06")).toBe(-5);
    expect(dueDayDiff("2025-09-28", "2025-11-06")).toBeLessThanOrEqual(-30);
  });
});

describe("getLoanStatus", () => {
  it("matches JCMT buckets", () => {
    expect(getLoanStatus(0, 10, 0, 0)).toBe("CANCELLED");
    expect(getLoanStatus(0, 10, 1000, 1000)).toBe("FULLY PAID");
    expect(getLoanStatus(1000, 0, 0, 1000)).toBe("DUE TODAY");
    expect(getLoanStatus(1000, 3, 0, 1000)).toBe("FOR DUE");
    expect(getLoanStatus(1000, 10, 0, 1000)).toBe("ACTIVE");
    expect(getLoanStatus(1000, -10, 0, 1000)).toBe("PAST DUE");
    expect(getLoanStatus(1000, -30, 0, 1000)).toBe("OVER DUE");
    expect(getLoanStatus(1000, -45, 0, 1000)).toBe("OVER DUE");
  });

  it("prior system fully paid forces FULLY PAID", () => {
    expect(getLoanStatus(5000, -10, 0, 5000, 1)).toBe("FULLY PAID");
  });

  it("treats a fraction of a centavo as fully paid", () => {
    expect(getLoanStatus(0.004, -10, 100, 100)).toBe("FULLY PAID");
    expect(getLoanStatus("nope", 0, 0, 0)).toBe("");
  });
});

describe("parseDateOnly", () => {
  it("keeps the calendar day in UTC and rejects impossible dates", () => {
    const date = parseDateOnly("2026-03-01");
    expect(date?.toISOString().slice(0, 10)).toBe("2026-03-01");
    expect(parseDateOnly("2026-02-31")).toBeNull();
    expect(parseDateOnly("03/01/2026")).toBeNull();
    expect(date && dateOnlyNext(date).toISOString().slice(0, 10)).toBe("2026-03-02");
  });
});

describe("computeLoanFigures golden samples", () => {
  it("AREA-style active loan vs sheet date", () => {
    const f = computeLoanFigures({
      principal: 10000,
      termMonths: 2,
      interestRate: 0.1,
      additionalInterest: 0,
      totalPayment: 2000,
      shortOver: 0,
      dueDate: "2026-01-06",
      referenceDate: "2025-11-06",
    });
    expect(f.interestAmount).toBeCloseTo(2000);
    expect(f.totalReceivable).toBeCloseTo(12000);
    expect(f.dailyPayment).toBeCloseTo(200);
    expect(f.balance).toBeCloseTo(10000);
    expect(f.status).toBe("ACTIVE");
  });

  it("overdue when sheet date is far past due", () => {
    const f = computeLoanFigures({
      principal: 10000,
      termMonths: 2,
      interestRate: 0.1,
      totalPayment: 1000,
      dueDate: "2025-09-28",
      referenceDate: "2025-11-06",
    });
    expect(f.status).toBe("OVER DUE");
  });
});
