import { prisma } from "./prisma";
import type { SubscriptionStatus } from "@prisma/client";

export function subscriptionAllowsWrites(status: SubscriptionStatus | null | undefined): boolean {
  return status === "ACTIVE" || status === "TRIAL";
}

export async function getOrgBillingGate(organizationId: string) {
  const sub = await prisma.subscription.findUnique({
    where: { organizationId },
    include: { plan: true },
  });
  return {
    subscription: sub,
    canWrite: subscriptionAllowsWrites(sub?.status),
    status: sub?.status ?? null,
  };
}

export function gcashConfig() {
  return {
    number: process.env.GCASH_NUMBER || "09XXXXXXXXX",
    name: process.env.GCASH_NAME || "JCMT Subscription",
  };
}
