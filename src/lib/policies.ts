import type { Policy, PolicyCategory } from "@prisma/client";
import { prisma } from "./prisma";
import { isPolicyCategory, type PolicyCategoryId } from "./policy-categories";

export const POLICY_TITLE_MAX = 160;
export const POLICY_BODY_MAX = 8000;

export type PolicyInput = {
  title: string;
  body: string;
  category: PolicyCategoryId;
  effectiveDate: Date;
};

export type PolicyRecord = {
  id: string;
  organizationId: string;
  title: string;
  body: string;
  category: PolicyCategory;
  effectiveDate: string;
  authorUserId: string;
  authorName: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function ymdFromDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function parseEffectiveDate(value: unknown): Date | null {
  const raw = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  if (ymdFromDate(date) !== raw) return null;
  return date;
}

export function parsePolicyInput(input: {
  title?: unknown;
  body?: unknown;
  category?: unknown;
  effectiveDate?: unknown;
}): { ok: true; data: PolicyInput } | { ok: false; error: string } {
  const title = String(input.title ?? "").trim();
  const body = String(input.body ?? "").trim();
  if (!title) return { ok: false, error: "Title is required." };
  if (title.length > POLICY_TITLE_MAX) {
    return { ok: false, error: "Title is too long." };
  }
  if (!body) return { ok: false, error: "Policy text is required." };
  if (body.length > POLICY_BODY_MAX) {
    return { ok: false, error: "Policy text is too long." };
  }
  if (!isPolicyCategory(input.category)) {
    return { ok: false, error: "Choose a valid category." };
  }
  const effectiveDate = parseEffectiveDate(input.effectiveDate);
  if (!effectiveDate) {
    return { ok: false, error: "Effective date must be a real calendar day." };
  }
  return {
    ok: true,
    data: { title, body, category: input.category, effectiveDate },
  };
}

export function serializePolicy(policy: Policy): PolicyRecord {
  return {
    id: policy.id,
    organizationId: policy.organizationId,
    title: policy.title,
    body: policy.body,
    category: policy.category,
    effectiveDate: ymdFromDate(policy.effectiveDate),
    authorUserId: policy.authorUserId,
    authorName: policy.authorName,
    archivedAt: policy.archivedAt ? policy.archivedAt.toISOString() : null,
    createdAt: policy.createdAt.toISOString(),
    updatedAt: policy.updatedAt.toISOString(),
  };
}

export async function listPolicies(options: {
  organizationId: string;
  query?: string;
  includeArchived?: boolean;
}): Promise<PolicyRecord[]> {
  const query = (options.query || "").trim();
  const policies = await prisma.policy.findMany({
    where: {
      organizationId: options.organizationId,
      ...(options.includeArchived ? {} : { archivedAt: null }),
      ...(query
        ? {
            OR: [
              { title: { contains: query } },
              { body: { contains: query } },
              { authorName: { contains: query } },
            ],
          }
        : {}),
    },
    orderBy: [{ archivedAt: "asc" }, { effectiveDate: "desc" }, { createdAt: "desc" }],
  });
  return policies.map(serializePolicy);
}

export async function createPolicy(options: {
  organizationId: string;
  authorUserId: string;
  authorName: string;
  input: PolicyInput;
}): Promise<PolicyRecord> {
  const policy = await prisma.policy.create({
    data: {
      organizationId: options.organizationId,
      title: options.input.title,
      body: options.input.body,
      category: options.input.category,
      effectiveDate: options.input.effectiveDate,
      authorUserId: options.authorUserId,
      authorName: options.authorName,
    },
  });
  return serializePolicy(policy);
}

export async function updatePolicy(options: {
  organizationId: string;
  policyId: string;
  input: PolicyInput;
}): Promise<PolicyRecord | null> {
  const existing = await prisma.policy.findFirst({
    where: {
      id: options.policyId,
      organizationId: options.organizationId,
      archivedAt: null,
    },
  });
  if (!existing) return null;
  const policy = await prisma.policy.update({
    where: { id: existing.id },
    data: {
      title: options.input.title,
      body: options.input.body,
      category: options.input.category,
      effectiveDate: options.input.effectiveDate,
    },
  });
  return serializePolicy(policy);
}

export async function archivePolicy(options: {
  organizationId: string;
  policyId: string;
}): Promise<PolicyRecord | null> {
  const existing = await prisma.policy.findFirst({
    where: {
      id: options.policyId,
      organizationId: options.organizationId,
      archivedAt: null,
    },
  });
  if (!existing) return null;
  const policy = await prisma.policy.update({
    where: { id: existing.id },
    data: { archivedAt: new Date() },
  });
  return serializePolicy(policy);
}
