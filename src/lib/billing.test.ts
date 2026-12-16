import { describe, expect, it } from "vitest";
import {
  GCASH_PLACEHOLDER_NUMBER,
  effectiveSubscriptionStatus,
  addMonthsClamped,
  gcashConfig,
  normalizeGcashReference,
  subscriptionAllowsWrites,
  upgradeAmountPhp,
} from "./billing";

describe("subscriptionAllowsWrites", () => {
  const now = new Date("2026-12-12T12:00:00+08:00");
  const future = new Date("2026-12-26T12:00:00+08:00");
  const past = new Date("2026-12-01T12:00:00+08:00");

  it("allows TRIAL and ACTIVE within period", () => {
    expect(subscriptionAllowsWrites("TRIAL", future, now)).toBe(true);
    expect(subscriptionAllowsWrites("ACTIVE", future, now)).toBe(true);
    expect(subscriptionAllowsWrites("ACTIVE", null, now)).toBe(true);
  });

  it("locks PAST_DUE, SUSPENDED, CANCELLED, and missing", () => {
    expect(subscriptionAllowsWrites("PAST_DUE", future, now)).toBe(false);
    expect(subscriptionAllowsWrites("SUSPENDED", future, now)).toBe(false);
    expect(subscriptionAllowsWrites("CANCELLED", future, now)).toBe(false);
    expect(subscriptionAllowsWrites(null, future, now)).toBe(false);
  });

  it("locks expired TRIAL and ACTIVE even if status not updated", () => {
    expect(subscriptionAllowsWrites("TRIAL", past, now)).toBe(false);
    expect(subscriptionAllowsWrites("ACTIVE", past, now)).toBe(false);
  });
});

describe("effectiveSubscriptionStatus", () => {
  const now = new Date("2026-12-12T12:00:00+08:00");
  const past = new Date("2026-12-01T12:00:00+08:00");

  it("maps expired TRIAL/ACTIVE to PAST_DUE for display", () => {
    expect(effectiveSubscriptionStatus("TRIAL", past, now)).toBe("PAST_DUE");
    expect(effectiveSubscriptionStatus("ACTIVE", past, now)).toBe("PAST_DUE");
    expect(effectiveSubscriptionStatus("SUSPENDED", past, now)).toBe("SUSPENDED");
  });
});

describe("gcashConfig", () => {
  it("flags placeholder number when env unset or default", () => {
    const prevN = process.env.GCASH_NUMBER;
    const prevName = process.env.GCASH_NAME;
    delete process.env.GCASH_NUMBER;
    delete process.env.GCASH_NAME;
    const cfg = gcashConfig();
    expect(cfg.number).toBe(GCASH_PLACEHOLDER_NUMBER);
    expect(cfg.isPlaceholder).toBe(true);
    if (prevN !== undefined) process.env.GCASH_NUMBER = prevN;
    else delete process.env.GCASH_NUMBER;
    if (prevName !== undefined) process.env.GCASH_NAME = prevName;
    else delete process.env.GCASH_NAME;
  });
});

describe("addMonthsClamped", () => {
  it("clamps month-end dates instead of spilling into the following month", () => {
    expect(addMonthsClamped(new Date(2026, 0, 31, 15, 30, 0), 1)).toEqual(
      new Date(2026, 1, 28, 15, 30, 0)
    );
    expect(addMonthsClamped(new Date(2024, 0, 31, 8, 0, 0), 1)).toEqual(
      new Date(2024, 1, 29, 8, 0, 0)
    );
    expect(addMonthsClamped(new Date(2026, 2, 31, 0, 0, 0), 1)).toEqual(
      new Date(2026, 3, 30, 0, 0, 0)
    );
  });
});

describe("normalizeGcashReference", () => {
  it("accepts a receipt id and rejects blanks", () => {
    expect(normalizeGcashReference(" 1234 5678 9012 ")).toBe("123456789012");
    expect(normalizeGcashReference("ab")).toBeNull();
    expect(normalizeGcashReference("ref with spaces and!")).toBeNull();
  });
});

describe("upgradeAmountPhp", () => {
  it("uses setup fee delta when larger than target monthly", () => {
    expect(upgradeAmountPhp(15000, 25000, 4999)).toBe(10000);
  });

  it("floors at target monthly when delta is small", () => {
    expect(upgradeAmountPhp(24000, 25000, 4999)).toBe(4999);
  });
});
