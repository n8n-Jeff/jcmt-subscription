import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const findFirst = vi.fn();
const create = vi.fn();
const update = vi.fn();

vi.mock("./prisma", () => ({
  prisma: {
    policy: {
      findMany: (...args: unknown[]) => findMany(...args),
      findFirst: (...args: unknown[]) => findFirst(...args),
      create: (...args: unknown[]) => create(...args),
      update: (...args: unknown[]) => update(...args),
    },
  },
}));

import {
  archivePolicy,
  createPolicy,
  listPolicies,
  parsePolicyInput,
  updatePolicy,
} from "./policies";

const sample = {
  id: "pol_1",
  organizationId: "org_a",
  title: "GCash cutoff",
  body: "Remit GCash before 6 PM.",
  category: "PAYMENTS" as const,
  effectiveDate: new Date("2027-01-01T00:00:00.000Z"),
  authorUserId: "user_a",
  authorName: "Demo Admin",
  archivedAt: null,
  createdAt: new Date("2027-01-01T01:00:00.000Z"),
  updatedAt: new Date("2027-01-01T01:00:00.000Z"),
};

describe("parsePolicyInput", () => {
  it("accepts a complete policy", () => {
    const parsed = parsePolicyInput({
      title: "GCash cutoff",
      body: "Remit GCash before 6 PM.",
      category: "PAYMENTS",
      effectiveDate: "2027-01-01",
    });
    expect(parsed.ok).toBe(true);
  });

  it("rejects a missing title and a fake date", () => {
    expect(
      parsePolicyInput({
        title: " ",
        body: "Text",
        category: "OTHER",
        effectiveDate: "2027-01-01",
      }).ok
    ).toBe(false);
    expect(
      parsePolicyInput({
        title: "Title",
        body: "Text",
        category: "OTHER",
        effectiveDate: "2027-02-31",
      }).ok
    ).toBe(false);
  });
});

describe("policy CRUD tenant scoping", () => {
  beforeEach(() => {
    findMany.mockReset();
    findFirst.mockReset();
    create.mockReset();
    update.mockReset();
  });

  it("lists only the signed-in workspace", async () => {
    findMany.mockResolvedValue([sample]);
    const rows = await listPolicies({ organizationId: "org_a", query: "GCash" });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "org_a",
          archivedAt: null,
        }),
      })
    );
    expect(rows[0]?.organizationId).toBe("org_a");
  });

  it("creates a policy on the signed-in workspace only", async () => {
    create.mockResolvedValue(sample);
    await createPolicy({
      organizationId: "org_a",
      authorUserId: "user_a",
      authorName: "Demo Admin",
      input: {
        title: sample.title,
        body: sample.body,
        category: "PAYMENTS",
        effectiveDate: sample.effectiveDate,
      },
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_a",
        authorUserId: "user_a",
      }),
    });
  });

  it("does not update a policy that belongs to another workspace", async () => {
    findFirst.mockResolvedValue(null);
    const result = await updatePolicy({
      organizationId: "org_a",
      policyId: "pol_other",
      input: {
        title: sample.title,
        body: sample.body,
        category: "PAYMENTS",
        effectiveDate: sample.effectiveDate,
      },
    });
    expect(result).toBeNull();
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: "pol_other",
        organizationId: "org_a",
        archivedAt: null,
      },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("archives by setting archivedAt instead of deleting the row", async () => {
    findFirst.mockResolvedValue(sample);
    update.mockResolvedValue({ ...sample, archivedAt: new Date("2027-01-02") });
    const result = await archivePolicy({
      organizationId: "org_a",
      policyId: "pol_1",
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: "pol_1" },
      data: { archivedAt: expect.any(Date) },
    });
    expect(result?.archivedAt).toBeTruthy();
  });
});
