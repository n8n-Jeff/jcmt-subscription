
import { describe, expect, it } from "vitest";
import { buildLoanCalendar } from "./calendar";

const baseLoan = {
  id: "1",
  jcmtNo: "JCMT-1",
  principal: 10000,
  termMonths: 2,
  interestRate: 0.1,
  additionalInterest: 0,
  totalPayment: 0,
  shortOver: 0,
  priorSystemFullyPaid: false,
  clientName: "A",
};

describe("calendar Past / over card", () => {
  it("sums past-due principal as of today across all months", () => {
    const { summary } = buildLoanCalendar({
      year: 2027,
      month: 1,
      todayYmd: "2027-01-02",
      loans: [
        { ...baseLoan, id: "a", dueDate: "2026-11-15" },
        { ...baseLoan, id: "b", dueDate: "2026-12-20", principal: 5000 },
        { ...baseLoan, id: "c", dueDate: "2027-01-10" },
        { ...baseLoan, id: "d", dueDate: "2026-10-01", totalPayment: 12000 },
        { ...baseLoan, id: "e", dueDate: "2026-10-01", transferredOut: true },
      ],
    });
    expect(summary.pastPrincipal).toBe(15000);
  });

  it("leaves transferred loans off the calendar", () => {
    const { byDay } = buildLoanCalendar({
      year: 2027,
      month: 1,
      todayYmd: "2027-01-02",
      loans: [{ ...baseLoan, id: "e", dueDate: "2027-01-05", transferredOut: true }],
    });
    expect(byDay.get("2027-01-05")).toBeUndefined();
  });
});
