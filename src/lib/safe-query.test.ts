import { describe, expect, it } from "vitest";
import { safeQueryText } from "./safe-query";

describe("safeQueryText", () => {
  it("decodes a normal message and keeps a literal percent", () => {
    expect(safeQueryText("hello%20there")).toBe("hello there");
    expect(safeQueryText("100%")).toBe("100%");
    expect(safeQueryText(undefined)).toBe("");
  });
});
