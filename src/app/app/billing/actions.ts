"use server";

import { revalidatePath } from "next/cache";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function submitGcashReferenceAction(formData: FormData) {
  const user = await requireOrgUser();
  const invoiceId = String(formData.get("invoiceId") || "");
  const gcashReference = String(formData.get("gcashReference") || "").trim();
  if (!invoiceId || !gcashReference) return;

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, organizationId: user.organizationId },
  });
  if (!invoice) return;

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      gcashReference,
      status: "SUBMITTED",
      submittedAt: new Date(),
    },
  });

  revalidatePath("/app/billing");
}

export async function createMonthlyInvoiceAction() {
  const user = await requireOrgUser();
  const sub = await prisma.subscription.findUnique({
    where: { organizationId: user.organizationId },
    include: { plan: true },
  });
  if (!sub) return;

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
}
