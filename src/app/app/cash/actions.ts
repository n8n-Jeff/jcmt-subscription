"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseDateOnly } from "@/domain/lending";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { getOrgBillingGate } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { BooksError, isPeriodLocked, postCashEntry } from "@/lib/books";
import { resolveAreaId } from "@/lib/tenant";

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

  const entryDay = parseDateOnly(entryDate);
  if (
    !description ||
    !entryDay ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    (kind !== "IN" && kind !== "OUT")
  ) {
    throw new Error("INVALID");
  }
  const area = await resolveAreaId(user.organizationId, areaId);
  if (!area.ok) throw new Error("AREA_NOT_FOUND");
  if (await isPeriodLocked(user.organizationId, entryDay)) {
    throw new Error("That month is closed.");
  }

  const entry = await prisma.cashEntry.create({
    data: {
      organizationId: user.organizationId,
      areaId: area.areaId,
      kind,
      description,
      amount,
      entryDate: entryDay,
    },
  });

  try {
    await postCashEntry(entry);
  } catch (error) {
    if (error instanceof BooksError && error.message === "PERIOD_LOCKED") {
      throw new Error("That month is closed.");
    }
    throw error;
  }

  revalidatePath("/app/cash");
  redirect("/app/cash");
}
