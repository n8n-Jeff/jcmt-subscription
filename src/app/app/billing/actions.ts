"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeGcashReference, upgradeAmountPhp } from "@/lib/billing";

function billingError(message: string): never {
  redirect(`/app/billing?error=${encodeURIComponent(message)}`);
}

export async function submitGcashReferenceAction(formData: FormData) {
  const user = await requireOrgUser();
  const invoiceId = String(formData.get("invoiceId") || "");
  const gcashReference = normalizeGcashReference(
    String(formData.get("gcashReference") || "")
  );
  if (!invoiceId || !gcashReference) {
    billingError("Enter the GCash reference from the receipt (4–64 letters or digits).");
  }

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, organizationId: user.organizationId },
  });
  if (!invoice) {
    billingError("Invoice not found.");
  }
  if (invoice.status === "PAID" || invoice.status === "CANCELLED") {
    billingError("That invoice can no longer accept a reference.");
  }

  const duplicate = await prisma.invoice.findFirst({
    where: {
      id: { not: invoice.id },
      gcashReference,
      status: { in: ["SUBMITTED", "PAID"] },
    },
    select: { id: true },
  });
  if (duplicate) {
    billingError("That GCash reference is already used on another invoice.");
  }

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      gcashReference,
      status: "SUBMITTED",
      submittedAt: new Date(),
    },
  });

  revalidatePath("/app/billing");
  redirect("/app/billing?ok=" + encodeURIComponent("Reference submitted. Waiting for owner confirmation."));
}

export async function createMonthlyInvoiceAction() {
  const user = await requireOrgUser();
  const sub = await prisma.subscription.findUnique({
    where: { organizationId: user.organizationId },
    include: { plan: true },
  });
  if (!sub) {
    billingError("No subscription on this workspace.");
  }

  const openMonthly = await prisma.invoice.findFirst({
    where: {
      organizationId: user.organizationId,
      kind: "MONTHLY",
      status: { in: ["DUE", "SUBMITTED"] },
    },
  });
  if (openMonthly) {
    billingError("You already have an open monthly invoice. Submit its GCash reference first.");
  }

  await prisma.invoice.create({
    data: {
      organizationId: user.organizationId,
      kind: "MONTHLY",
      status: "DUE",
      amountPhp: sub.plan.monthlyPricePhp,
      description: `${sub.plan.name} monthly subscription`,
      periodStart: sub.currentPeriodStart,
      periodEnd: sub.currentPeriodEnd,
    },
  });

  revalidatePath("/app/billing");
  redirect("/app/billing?ok=" + encodeURIComponent("Monthly invoice created."));
}

export async function requestGrowthUpgradeAction() {
  const user = await requireOrgUser();
  const [sub, growth] = await Promise.all([
    prisma.subscription.findUnique({
      where: { organizationId: user.organizationId },
      include: { plan: true },
    }),
    prisma.plan.findUnique({ where: { code: "GROWTH" } }),
  ]);

  if (!sub) {
    billingError("No subscription on this workspace.");
  }
  if (!growth) {
    billingError("Growth plan is not available.");
  }
  if (sub.plan.code === "GROWTH") {
    billingError("This workspace is already on Growth.");
  }

  const openUpgrade = await prisma.invoice.findFirst({
    where: {
      organizationId: user.organizationId,
      kind: "UPGRADE",
      status: { in: ["DUE", "SUBMITTED"] },
    },
  });
  if (openUpgrade) {
    billingError("You already have an open Growth upgrade invoice.");
  }

  const amount = upgradeAmountPhp(
    sub.plan.setupFeePhp,
    growth.setupFeePhp,
    growth.monthlyPricePhp
  );

  await prisma.invoice.create({
    data: {
      organizationId: user.organizationId,
      kind: "UPGRADE",
      status: "DUE",
      amountPhp: amount,
      description: `Upgrade to ${growth.name} (${growth.maxAreas} areas / ${growth.maxUsers} users)`,
      targetPlanId: growth.id,
    },
  });

  revalidatePath("/app/billing");
  redirect(
    "/app/billing?ok=" +
      encodeURIComponent(
        `Growth upgrade invoice created (₱${amount.toLocaleString("en-PH")}). Pay via GCash and submit the reference.`
      )
  );
}
