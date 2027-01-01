import { describe, expect, it } from "vitest";
import {
  classifyPoliciesWithKeywords,
  cleanPolicyText,
  normalizeSuggestedPolicies,
  splitPolicyTranscript,
  titleFromBody,
} from "./policy-classifier";

describe("classifyPoliciesWithKeywords", () => {
  it("puts a GCash remittance rule under Payments", () => {
    const [policy] = classifyPoliciesWithKeywords(
      "Collectors must remit all GCash payments before 6 PM and keep the receipt."
    );
    expect(policy.category).toBe("PAYMENTS");
    expect(policy.body.toLowerCase()).toContain("gcash");
    expect(policy.title.length).toBeGreaterThan(5);
  });

  it("puts a late-payment multa under Interest & Penalties", () => {
    const [policy] = classifyPoliciesWithKeywords(
      "Kapag late ang hulog, may 5% multa at additional interest."
    );
    expect(policy.category).toBe("INTEREST_PENALTIES");
  });

  it("puts a loan approval rule under Loans & Approval", () => {
    const [policy] = classifyPoliciesWithKeywords(
      "Do not approve a new loan unless the client has a valid ID and co-maker."
    );
    expect(policy.category).toBe("LOANS_APPROVAL");
  });

  it("puts a collector conduct rule under Staff & Collectors", () => {
    const [policy] = classifyPoliciesWithKeywords(
      "Every collector must report attendance before the daily route."
    );
    expect(policy.category).toBe("STAFF_COLLECTORS");
  });

  it("puts a collector cash remittance under Payments, not Staff", () => {
    const [policy] = classifyPoliciesWithKeywords(
      "Collectors must remit cash today."
    );
    expect(policy.category).toBe("PAYMENTS");
  });

  it("falls back to Other when no lending keywords match", () => {
    const [policy] = classifyPoliciesWithKeywords(
      "The office pantry should be cleaned every Friday afternoon."
    );
    expect(policy.category).toBe("OTHER");
  });

  it("splits one spoken note that contains two different policies", () => {
    const policies = classifyPoliciesWithKeywords(
      "1. Do not approve a loan without a co-maker. 2. Collectors must remit GCash payments the same day."
    );
    expect(policies.length).toBeGreaterThanOrEqual(2);
    expect(policies[0].category).toBe("LOANS_APPROVAL");
    expect(policies[1].category).toBe("PAYMENTS");
  });

  it("returns nothing for a blank transcript", () => {
    expect(classifyPoliciesWithKeywords("   ")).toEqual([]);
  });
});

describe("splitPolicyTranscript", () => {
  it("keeps a single sentence as one policy", () => {
    expect(
      splitPolicyTranscript("Clients must present a valid ID before release.")
    ).toHaveLength(1);
  });
});

describe("titleFromBody", () => {
  it("shortens a long first sentence so the card title is not a copy of the body", () => {
    expect(
      titleFromBody("Collectors must remit all GCash payments before 6 PM.")
    ).toBe("Collectors must remit all GCash payments before 6…");
  });
});

describe("cleanPolicyText", () => {
  it("strips filler and capitalizes the sentence", () => {
    expect(cleanPolicyText("  um collectors must remit gcash  ")).toBe(
      "Collectors must remit gcash"
    );
  });
});

describe("normalizeSuggestedPolicies", () => {
  it("accepts Gemini JSON and repairs an unknown category", () => {
    const policies = normalizeSuggestedPolicies({
      policies: [
        {
          category: "NOT_A_CATEGORY",
          title: "GCash cutoff",
          body: "Remit GCash collections before 6 PM.",
        },
      ],
    });
    expect(policies).toEqual([
      {
        category: "PAYMENTS",
        title: "GCash cutoff",
        body: "Remit GCash collections before 6 PM.",
      },
    ]);
  });
});
