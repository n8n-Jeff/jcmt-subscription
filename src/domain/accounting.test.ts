import { describe, expect, it } from "vitest";
import {
  ACCOUNTS,
  assertBalanced,
  balanceSheet,
  billLines,
  cashFlow,
  cashRegisterLines,
  collectionInterest,
  collectionLines,
  incomeStatement,
  lineTotals,
  loanReleaseLines,
  residualInterest,
  shortOverLines,
  trialBalance,
  type StatementRow,
} from "./accounting";

const yurong = {
  principal: 5000,
  interestAmount: 1000,
  additionalInterest: 0,
  serviceCharge: 0,
  totalReceivable: 6000,
};

describe("Yurong collection split", () => {
  it("earns 100 of a 600 payment and leaves the entry balanced", () => {
    expect(collectionInterest(600, 1000, 6000)).toBe(100);
    const lines = collectionLines({
      amount: 600,
      shortOver: 0,
      interestAmount: 1000,
      totalReceivable: 6000,
    });
    expect(lines).toEqual([
      { code: ACCOUNTS.CASH, debit: 600, credit: 0 },
      { code: ACCOUNTS.LOAN_RECEIVABLE, debit: 0, credit: 600 },
      { code: ACCOUNTS.UNEARNED_INTEREST, debit: 100, credit: 0 },
      { code: ACCOUNTS.EARNED_INTEREST, debit: 0, credit: 100 },
    ]);
    expect(() => assertBalanced(lines)).not.toThrow();
  });

  it("does not dump the remaining 900 until the loan is fully paid", () => {
    const earned = collectionInterest(600, 1000, 6000);
    expect(residualInterest(1000, earned, false)).toBe(0);
    expect(residualInterest(1000, earned, true)).toBe(900);
  });
});

describe("loan release", () => {
  it("stays balanced when rounded parts disagree with the raw receivable", () => {
    const lines = loanReleaseLines({
      principal: 10.1,
      interestAmount: 1.004,
      additionalInterest: 1.004,
      serviceCharge: 0,
      totalReceivable: 12.108,
    });
    const totals = lineTotals(lines);
    expect(totals.debit).toBe(totals.credit);
    expect(totals.debit).toBe(12.1);
  });

  it("holds term interest and counts a service charge on release day", () => {
    const lines = loanReleaseLines({ ...yurong, serviceCharge: 100 });
    expect(lines).toContainEqual({ code: ACCOUNTS.CASH, debit: 0, credit: 4900 });
    expect(lines).toContainEqual({ code: ACCOUNTS.SERVICE_CHARGE, debit: 0, credit: 100 });
    expect(lines).toContainEqual({ code: ACCOUNTS.UNEARNED_INTEREST, debit: 0, credit: 1000 });
    expect(() => assertBalanced(lines)).not.toThrow();
  });
});

describe("short or over", () => {
  it("writes both sides for a short and for an over", () => {
    expect(shortOverLines(20)).toEqual([
      { code: ACCOUNTS.CASH, debit: 20, credit: 0 },
      { code: ACCOUNTS.SHORT_OVER, debit: 0, credit: 20 },
    ]);
    expect(shortOverLines(-15)).toEqual([
      { code: ACCOUNTS.SHORT_OVER, debit: 15, credit: 0 },
      { code: ACCOUNTS.CASH, debit: 0, credit: 15 },
    ]);
    expect(shortOverLines(0)).toEqual([]);
  });

  it("keeps a collection with a short balanced", () => {
    const lines = collectionLines({
      amount: 600,
      shortOver: 20,
      interestAmount: 1000,
      totalReceivable: 6000,
    });
    expect(() => assertBalanced(lines)).not.toThrow();
  });
});

describe("unbalanced entry", () => {
  it("rejects a one-sided line", () => {
    expect(() => assertBalanced([{ code: ACCOUNTS.CASH, debit: 100, credit: 0 }])).toThrow(/UNBALANCED/);
  });
});

describe("statements", () => {
  const rows: StatementRow[] = [
    { code: ACCOUNTS.CASH, name: "Cash", type: "BANK_CASH", debitNormal: true, debit: 600, credit: 5000, opening: 0 },
    { code: ACCOUNTS.LOAN_RECEIVABLE, name: "Loan Receivable", type: "CURRENT_ASSET", debitNormal: true, debit: 6000, credit: 600, opening: 0 },
    { code: ACCOUNTS.UNEARNED_INTEREST, name: "Unearned Interest", type: "CURRENT_LIABILITY", debitNormal: false, debit: 100, credit: 1000, opening: 0 },
    { code: ACCOUNTS.EARNED_INTEREST, name: "Earned Interest", type: "INCOME", debitNormal: false, debit: 0, credit: 100, opening: 0 },
  ];

  it("balances the trial balance and the balance sheet after Yurong's payment", () => {
    const trial = trialBalance(rows);
    expect(trial.balanced).toBe(true);
    expect(trial.debit).toBe(trial.credit);
    const sheet = balanceSheet(rows);
    expect(sheet.earnings).toBe(100);
    expect(sheet.balanced).toBe(true);
    expect(incomeStatement(rows).netIncome).toBe(100);
  });

  it("puts a bill payment in operating cash and a loan release in financing", () => {
    const flow = cashFlow([
      { source: "COLLECTION", debit: 600, credit: 0 },
      { source: "LOAN_RELEASE", debit: 0, credit: 5000 },
      { source: "BILL_PAYMENT", debit: 0, credit: 200 },
    ]);
    expect(flow.operatingIn).toBe(600);
    expect(flow.operatingOut).toBe(200);
    expect(flow.financingOut).toBe(5000);
    expect(flow.net).toBe(600 - 200 - 5000);
  });
});

describe("bills and cash register", () => {
  it("balances a bill and a cash-out", () => {
    expect(() => assertBalanced(billLines(ACCOUNTS.RENT, 1500))).not.toThrow();
    expect(cashRegisterLines("OUT", 100)[0]).toEqual({
      code: ACCOUNTS.OWNER_WITHDRAWAL,
      debit: 100,
      credit: 0,
    });
  });
});
