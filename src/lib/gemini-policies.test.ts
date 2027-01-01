import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyPolicyTranscript } from "./gemini-policies";

describe("classifyPolicyTranscript", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
  });

  it("uses the keyword classifier when no Gemini key is set", async () => {
    delete process.env.GEMINI_API_KEY;
    const result = await classifyPolicyTranscript(
      "Collectors must remit all GCash payments before 6 PM."
    );
    expect(result.source).toBe("keywords");
    expect(result.policies[0]?.category).toBe("PAYMENTS");
  });

  it("falls back to keywords when Gemini returns an error", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 }))
    );
    const result = await classifyPolicyTranscript(
      "Do not approve a loan without a co-maker."
    );
    expect(result.source).toBe("keywords");
    expect(result.policies[0]?.category).toBe("LOANS_APPROVAL");
  });
});
