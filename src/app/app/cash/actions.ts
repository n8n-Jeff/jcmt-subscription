"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { getOrgBillingGate } from "@/lib/billing";
import { prisma } from "@/lib/prisma";

export async function createCashEntryAction(formData: FormData) {
  const user = await requireOrgUser();
  if (isReadOnly(user)) throw new Error("READ_ONLY");
  const gate = await getOrgBillingGate(user.organizationId);
  if (!gate.canWrite) throw new Error("BILLING_LOCKED");

  const kind = String(formData.get("kind") || "IN");
  const description = String(formData.get("description") || "").trim();
  const amount = Number(formData.get("amount") || 0);
  const entryDate = String(formData.get("entryDate") || "");
  const areaId = String(formData.get("areaId") || "") || null;

  if (!description || !entryDate || amount <= 0 || (kind !== "IN" && kind !== "OUT")) {
    throw new Error("INVALID");
  }

  await prisma.cashEntry.create({
    data: {
      organizationId: user.organizationId,
      areaId,
      kind,
      description,
      amount,
      entryDate: new Date(entryDate),
    },
  });

  revalidatePath("/app/cash");
  redirect("/app/cash");
}
