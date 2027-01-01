import type { PolicyCategory } from "@prisma/client";

export const POLICY_CATEGORIES = [
  "LOANS_APPROVAL",
  "COLLECTIONS",
  "INTEREST_PENALTIES",
  "PAYMENTS",
  "STAFF_COLLECTORS",
  "CLIENTS",
  "OTHER",
] as const satisfies readonly PolicyCategory[];

export type PolicyCategoryId = (typeof POLICY_CATEGORIES)[number];

export const POLICY_CATEGORY_LABELS: Record<PolicyCategoryId, string> = {
  LOANS_APPROVAL: "Loans & Approval",
  COLLECTIONS: "Collections",
  INTEREST_PENALTIES: "Interest & Penalties",
  PAYMENTS: "Payments (GCash/cash)",
  STAFF_COLLECTORS: "Staff & Collectors",
  CLIENTS: "Clients",
  OTHER: "Other",
};

export function isPolicyCategory(value: unknown): value is PolicyCategoryId {
  return (
    typeof value === "string" &&
    (POLICY_CATEGORIES as readonly string[]).includes(value)
  );
}

export function policyCategoryLabel(category: string): string {
  return isPolicyCategory(category)
    ? POLICY_CATEGORY_LABELS[category]
    : POLICY_CATEGORY_LABELS.OTHER;
}
