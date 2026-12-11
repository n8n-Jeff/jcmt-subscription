"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";

export async function createClientAction(formData: FormData) {
  const user = await requireOrgUser();
  if (isReadOnly(user)) throw new Error("READ_ONLY");
  const gate = await getOrgBillingGate(user.organizationId);
  if (!gate.canWrite) throw new Error("BILLING_LOCKED");

  const name = String(formData.get("name") || "").trim();
  const areaId = String(formData.get("areaId") || "") || null;
  const contactNumber = String(formData.get("contactNumber") || "").trim() || null;
  const address = String(formData.get("address") || "").trim() || null;
  if (!name) throw new Error("NAME_REQUIRED");

  await prisma.client.create({
    data: {
      organizationId: user.organizationId,
      name,
      areaId,
      contactNumber,
      address,
    },
  });

  revalidatePath("/app/clients");
  redirect("/app/clients");
}
