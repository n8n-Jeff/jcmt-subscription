import { describe, expect, it } from "vitest";
import { allowAttempt } from "./rate-limit";

describe("allowAttempt", () => {
  it("blocks once the window is full", () => {
    const key = `login-test-${Math.random()}`;
    expect(allowAttempt(key, 2, 60_000, 1_000)).toBe(true);
    expect(allowAttempt(key, 2, 60_000, 1_001)).toBe(true);
    expect(allowAttempt(key, 2, 60_000, 1_002)).toBe(false);
    expect(allowAttempt(key, 2, 60_000, 61_001)).toBe(true);
  });
});
