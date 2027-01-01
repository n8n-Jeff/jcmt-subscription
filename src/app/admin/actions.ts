"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { addMonthsClamped } from "@/lib/billing";
import { prisma } from "@/lib/prisma";

async function requireSuperAdmin() {
  const user = await requireUser();
  if (!user.isSuperAdmin) throw new Error("FORBIDDEN");
  return user;
}

export async function confirmInvoicePaidAction(formData: FormData) {
  const admin = await requireSuperAdmin();
  const invoiceId = String(formData.get("invoiceId") || "");
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice) throw new Error("NOT_FOUND");
  if (invoice.status === "PAID" || invoice.status === "CANCELLED") {
    revalidatePath("/admin");
    return;
  }

  const periodStart = new Date();
  const periodEnd = addMonthsClamped(periodStart, 1);

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.invoice.updateMany({
      where: { id: invoiceId, status: { in: ["DUE", "SUBMITTED"] } },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paidByUserId: admin.id,
      },
    });
    if (claimed.count !== 1) return;

    if (invoice.kind === "SETUP_FEE") {
      await tx.organization.update({
        where: { id: invoice.organizationId },
        data: { setupComplete: true },
      });
    }

    const subUpdate: {
      status: "ACTIVE";
      currentPeriodStart: Date;
      currentPeriodEnd: Date;
      planId?: string;
    } = {
      status: "ACTIVE",
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
    };

    if (invoice.kind === "UPGRADE" && invoice.targetPlanId) {
      const target = await tx.plan.findUnique({
        where: { id: invoice.targetPlanId },
      });
      if (target) {
        subUpdate.planId = target.id;
      }
    }

    await tx.subscription.update({
      where: { organizationId: invoice.organizationId },
      data: subUpdate,
    });
  });

  revalidatePath("/admin");
  revalidatePath("/app/billing");
  revalidatePath("/app/setup");
}

export async function suspendOrgAction(formData: FormData) {
  await requireSuperAdmin();
  const organizationId = String(formData.get("organizationId") || "");
  await prisma.subscription.update({
    where: { organizationId },
    data: { status: "SUSPENDED" },
  });
  revalidatePath("/admin");
}

export async function reactivateOrgAction(formData: FormData) {
  await requireSuperAdmin();
  const organizationId = String(formData.get("organizationId") || "");
  const periodStart = new Date();
  const periodEnd = addMonthsClamped(periodStart, 1);
  await prisma.subscription.update({
    where: { organizationId },
    data: {
      status: "ACTIVE",
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
    },
  });
  revalidatePath("/admin");
  revalidatePath("/app/billing");
}
