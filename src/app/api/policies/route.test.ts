import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth";

const getSessionUser = vi.fn();
const getOrgBillingGate = vi.fn();
const listPolicies = vi.fn();
const createPolicy = vi.fn();
const updatePolicy = vi.fn();
const archivePolicy = vi.fn();
const classifyPolicyTranscript = vi.fn();

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getSessionUser: (...args: unknown[]) => getSessionUser(...args),
  };
});

vi.mock("@/lib/billing", () => ({
  getOrgBillingGate: (...args: unknown[]) => getOrgBillingGate(...args),
}));

vi.mock("@/lib/policies", async () => {
  const actual = await vi.importActual<typeof import("@/lib/policies")>(
    "@/lib/policies"
  );
  return {
    ...actual,
    listPolicies: (...args: unknown[]) => listPolicies(...args),
    createPolicy: (...args: unknown[]) => createPolicy(...args),
    updatePolicy: (...args: unknown[]) => updatePolicy(...args),
    archivePolicy: (...args: unknown[]) => archivePolicy(...args),
  };
});

vi.mock("@/lib/gemini-policies", () => ({
  classifyPolicyTranscript: (...args: unknown[]) =>
    classifyPolicyTranscript(...args),
}));

vi.mock("@/lib/request-url", () => ({
  isSameOriginPost: () => true,
}));

import { GET, POST } from "./route";
import { PATCH, DELETE } from "./[id]/route";
import { POST as classify } from "./classify/route";

function user(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "user_a",
    email: "admin@demo-lending.local",
    fullName: "Demo Admin",
    role: "ADMIN",
    isSuperAdmin: false,
    organizationId: "org_a",
    organizationName: "Demo Lending Co.",
    membershipRole: "ADMIN",
    ...overrides,
  };
}

function jsonRequest(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("policies API auth and tenant scoping", () => {
  beforeEach(() => {
    getSessionUser.mockReset();
    getOrgBillingGate.mockReset();
    listPolicies.mockReset();
    createPolicy.mockReset();
    updatePolicy.mockReset();
    archivePolicy.mockReset();
    classifyPolicyTranscript.mockReset();
    getOrgBillingGate.mockResolvedValue({ canWrite: true });
  });

  it("rejects unsigned list requests", async () => {
    getSessionUser.mockResolvedValue(null);
    const response = await GET(new Request("http://localhost:3000/api/policies"));
    expect(response.status).toBe(401);
    expect(listPolicies).not.toHaveBeenCalled();
  });

  it("lists policies for the signed-in workspace only", async () => {
    getSessionUser.mockResolvedValue(user());
    listPolicies.mockResolvedValue([]);
    const response = await GET(
      new Request("http://localhost:3000/api/policies?q=gcash")
    );
    expect(response.status).toBe(200);
    expect(listPolicies).toHaveBeenCalledWith({
      organizationId: "org_a",
      query: "gcash",
      includeArchived: false,
    });
  });

  it("lets an employee read policies but not create them", async () => {
    getSessionUser.mockResolvedValue(
      user({ role: "EMPLOYEE", membershipRole: "EMPLOYEE" })
    );
    listPolicies.mockResolvedValue([]);
    const list = await GET(new Request("http://localhost:3000/api/policies"));
    expect(list.status).toBe(200);

    const created = await POST(
      jsonRequest("http://localhost:3000/api/policies", "POST", {
        title: "GCash cutoff",
        body: "Remit GCash before 6 PM.",
        category: "PAYMENTS",
        effectiveDate: "2027-01-01",
      })
    );
    expect(created.status).toBe(403);
    expect(createPolicy).not.toHaveBeenCalled();
  });

  it("creates a policy on the admin workspace", async () => {
    getSessionUser.mockResolvedValue(user());
    createPolicy.mockResolvedValue({ id: "pol_1" });
    const response = await POST(
      jsonRequest("http://localhost:3000/api/policies", "POST", {
        title: "GCash cutoff",
        body: "Remit GCash before 6 PM.",
        category: "PAYMENTS",
        effectiveDate: "2027-01-01",
      })
    );
    expect(response.status).toBe(201);
    expect(createPolicy).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org_a",
        authorUserId: "user_a",
      })
    );
  });

  it("updates and archives only inside the signed-in workspace", async () => {
    getSessionUser.mockResolvedValue(user());
    updatePolicy.mockResolvedValue({ id: "pol_1" });
    archivePolicy.mockResolvedValue({ id: "pol_1", archivedAt: "2027-01-02" });

    const patched = await PATCH(
      jsonRequest("http://localhost:3000/api/policies/pol_1", "PATCH", {
        title: "GCash cutoff",
        body: "Remit GCash before 5 PM.",
        category: "PAYMENTS",
        effectiveDate: "2027-01-01",
      }),
      { params: Promise.resolve({ id: "pol_1" }) }
    );
    expect(patched.status).toBe(200);
    expect(updatePolicy).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org_a",
        policyId: "pol_1",
      })
    );

    const archived = await DELETE(
      jsonRequest("http://localhost:3000/api/policies/pol_1", "DELETE"),
      { params: Promise.resolve({ id: "pol_1" }) }
    );
    expect(archived.status).toBe(200);
    expect(archivePolicy).toHaveBeenCalledWith({
      organizationId: "org_a",
      policyId: "pol_1",
    });
  });

  it("returns 404 when the policy is not in this workspace", async () => {
    getSessionUser.mockResolvedValue(user());
    updatePolicy.mockResolvedValue(null);
    const response = await PATCH(
      jsonRequest("http://localhost:3000/api/policies/missing", "PATCH", {
        title: "GCash cutoff",
        body: "Remit GCash before 5 PM.",
        category: "PAYMENTS",
        effectiveDate: "2027-01-01",
      }),
      { params: Promise.resolve({ id: "missing" }) }
    );
    expect(response.status).toBe(404);
  });

  it("classifies a transcript for an admin and uses the fallback result", async () => {
    getSessionUser.mockResolvedValue(user());
    classifyPolicyTranscript.mockResolvedValue({
      source: "keywords",
      policies: [
        {
          category: "PAYMENTS",
          title: "GCash cutoff",
          body: "Remit GCash before 6 PM.",
        },
      ],
    });
    const response = await classify(
      jsonRequest("http://localhost:3000/api/policies/classify", "POST", {
        transcript: "Collectors must remit GCash before 6 PM.",
      })
    );
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.source).toBe("keywords");
    expect(payload.policies[0].category).toBe("PAYMENTS");
  });
});
