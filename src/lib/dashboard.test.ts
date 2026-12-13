import { describe, expect, it } from "vitest";
import { buildDashboardPayload } from "./dashboard";

describe("buildDashboardPayload", () => {
  it("aggregates area collectibles and status counts", () => {
    const payload = buildDashboardPayload({
      clients: 2,
      areas: 1,
      collectors: 1,
      today: "2026-12-13",
      areaNames: [{ id: "a1", name: "AREA 1" }],
      todayCollections: [{ areaId: "a1", amount: 58 }],
      loans: [
        {
          principal: 2900,
          termMonths: 2,
          interestRate: 0.1,
          additionalInterest: 0,
          totalPayment: 58,
          shortOver: 0,
          priorSystemFullyPaid: false,
          dueDate: new Date("2026-01-03"),
          areaId: "a1",
        },
      ],
    });

    expect(payload.clients).toBe(2);
    expect(payload.collectedTodayAmount).toBe(58);
    expect(payload.byArea[0]?.areaName).toBe("AREA 1");
    expect(payload.byArea[0]?.collectedToday).toBe(58);
    expect(Object.keys(payload.statusCounts).length).toBeGreaterThan(0);
  });
});
