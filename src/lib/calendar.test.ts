import { describe, expect, it } from "vitest";
import {
  buildLoanCalendar,
  highlightForCounts,
  monthBounds,
  parseCalendarMonth,
  shiftMonth,
} from "./calendar";

describe("monthBounds / shiftMonth", () => {
  it("bounds February 2026", () => {
    expect(monthBounds(2026, 2)).toEqual({
      startYmd: "2026-02-01",
      endYmd: "2026-02-28",
      daysInMonth: 28,
    });
  });

  it("shifts across year", () => {
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2025, 12, 1)).toEqual({ year: 2026, month: 1 });
  });
});

describe("parseCalendarMonth", () => {
  it("defaults to today and clamps bad values", () => {
    expect(parseCalendarMonth(undefined, undefined, "2026-12-14")).toEqual({
      year: 2026,
      month: 12,
    });
    expect(parseCalendarMonth("99", "1999", "2026-12-14")).toEqual({
      year: 2026,
      month: 12,
    });
  });
});

describe("buildLoanCalendar", () => {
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

  it("counts open loans on due date with live status", () => {
    const { cells, summary } = buildLoanCalendar({
      year: 2026,
      month: 1,
      todayYmd: "2026-01-06",
      loans: [
        { ...baseLoan, id: "1", dueDate: "2026-01-06", clientName: "A" },
        { ...baseLoan, id: "2", dueDate: "2026-01-06", clientName: "B" },
        {
          ...baseLoan,
          id: "3",
          dueDate: "2026-01-10",
          clientName: "C",
          // fully paid → excluded
          totalPayment: 12000,
          priorSystemFullyPaid: true,
        },
      ],
    });

    const day = cells.find((c) => c.ymd === "2026-01-06" && c.inMonth);
    expect(day?.counts.total).toBe(2);
    expect(day?.counts.clientIds).toBe(2);
    expect(day?.counts.dueToday).toBe(2);
    expect(day?.highlight).toBe("due-today");
    expect(summary.dueCount).toBe(2);
  });

  it("highlight prefers overdue", () => {
    expect(
      highlightForCounts({
        active: 1,
        forDue: 1,
        dueToday: 1,
        pastDue: 1,
        overDue: 1,
        total: 5,
        principal: 0,
        balance: 0,
        clientIds: 5,
      })
    ).toBe("overdue");
  });
});
