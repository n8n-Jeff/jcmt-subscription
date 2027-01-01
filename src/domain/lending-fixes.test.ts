
import { describe, expect, it } from "vitest";
import { computeLoanFigures, getLoanStatus } from "./lending";

describe("overpaid loans", () => {
  it("treats a negative balance as FULLY PAID, not overdue", () => {
    expect(getLoanStatus(-500, -45, 6500, 6000)).toBe("FULLY PAID");
    expect(getLoanStatus(-0.5, -10, 6000.5, 6000)).toBe("FULLY PAID");
  });

  it("still marks cancelled zero loans as CANCELLED", () => {
    expect(getLoanStatus(0, -45, 0, 0)).toBe("CANCELLED");
  });
});

describe("penalty and transfer-out", () => {
  const base = {
    principal: 7000,
    termMonths: 2,
    interestRate: 0.1,
    additionalInterest: 0,
    totalPayment: 8300,
    dueDate: "2025-04-14",
    referenceDate: "2027-01-02",
  };

  it("adds a signed penalty to the balance", () => {
    expect(computeLoanFigures(base).balance).toBe(100);
    const f = computeLoanFigures({ ...base, penalty: -100 });
    expect(f.balance).toBe(0);
    expect(f.status).toBe("FULLY PAID");
    expect(computeLoanFigures({ ...base, totalPayment: 8400, penalty: 250 }).balance).toBe(250);
  });

  it("zeroes a transferred loan and labels it transferred to another account", () => {
    const open = { ...base, totalPayment: 1700 };
    expect(computeLoanFigures(open).status).toBe("OVER DUE");
    const f = computeLoanFigures({ ...open, transferredOut: true });
    expect(f.balance).toBe(0);
    expect(f.status).toBe("Transferred to another account");
  });
});
