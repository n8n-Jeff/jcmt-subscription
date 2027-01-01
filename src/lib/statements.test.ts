import { describe, expect, it } from "vitest";
import { parseMonth } from "./statements";

describe("parseMonth", () => {
  it("uses the Manila calendar month instead of UTC when the query is empty", () => {
    const month = parseMonth(undefined, "2026-01-01");
    expect(month.value).toBe("2026-01");
    expect(month.month).toBe(1);
    expect(month.year).toBe(2026);
  });

  it("falls back when the query is not YYYY-MM", () => {
    expect(parseMonth("March", "2026-12-16").value).toBe("2026-12");
    expect(parseMonth("2026-03", "2026-01-01").label).toContain("2026");
  });
});
