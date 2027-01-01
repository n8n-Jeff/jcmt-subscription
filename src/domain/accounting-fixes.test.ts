
import { describe, expect, it } from "vitest";
import { ACCOUNTS, CHART, lineTotals, loanReleaseLines, penaltyLines, transferOutLines } from "./accounting";

describe("rebate (negative additional interest)", () => {
  it("lowers the receivable and debits Additional Interest", () => {
    const lines = loanReleaseLines({
      principal: 5000,
      interestAmount: 1000,
      additionalInterest: -200,
      serviceCharge: 100,
      totalReceivable: 5800,
    });
    expect(lines).toContainEqual({ code: ACCOUNTS.LOAN_RECEIVABLE, debit: 5800, credit: 0 });
    expect(lines).toContainEqual({ code: ACCOUNTS.ADDITIONAL_INTEREST, debit: 200, credit: 0 });
    const t = lineTotals(lines);
    expect(t.debit).toBe(t.credit);
  });

  it("keeps a positive additional interest as income", () => {
    const lines = loanReleaseLines({
      principal: 5000,
      interestAmount: 1000,
      additionalInterest: 200,
      serviceCharge: 0,
      totalReceivable: 6200,
    });
    expect(lines).toContainEqual({ code: ACCOUNTS.ADDITIONAL_INTEREST, debit: 0, credit: 200 });
  });
});

describe("penalty lines", () => {
  it("posts a negative penalty as a receivable reduction against Penalties", () => {
    const lines = penaltyLines(-100);
    expect(lines).toContainEqual({ code: ACCOUNTS.PENALTIES, debit: 100, credit: 0 });
    expect(lines).toContainEqual({ code: ACCOUNTS.LOAN_RECEIVABLE, debit: 0, credit: 100 });
  });
  it("posts a charged penalty to 4400 Penalties", () => {
    const lines = penaltyLines(50);
    expect(lines).toContainEqual({ code: ACCOUNTS.LOAN_RECEIVABLE, debit: 50, credit: 0 });
    expect(lines).toContainEqual({ code: ACCOUNTS.PENALTIES, debit: 0, credit: 50 });
    expect(penaltyLines(0)).toEqual([]);
  });
});

describe("transfer out", () => {
  it("moves the balance to the clearing account with no income or expense", () => {
    const lines = transferOutLines(11500);
    expect(lines).toEqual([
      { code: ACCOUNTS.LOANS_TRANSFERRED_OUT, debit: 11500, credit: 0 },
      { code: ACCOUNTS.LOAN_RECEIVABLE, debit: 0, credit: 11500 },
    ]);
    const account = CHART.find((a) => a.code === "1250");
    expect(account?.name).toBe("Loans Transferred Out / Due from Other Account");
    expect(account?.type).toBe("CURRENT_ASSET");
  });
});
