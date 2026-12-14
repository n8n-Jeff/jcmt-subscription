"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { getOrgBillingGate } from "@/lib/billing";
import { lockPeriod } from "@/lib/books";
import { parseMonth } from "@/lib/statements";

export async function lockMonthAction(formData: FormData) {
  const user = await requireOrgUser();
  if (isReadOnly(user)) throw new Error("READ_ONLY");
  const gate = await getOrgBillingGate(user.organizationId);
  if (!gate.canWrite) throw new Error("BILLING_LOCKED");

  const month = parseMonth(String(formData.get("month") || ""));
  await lockPeriod(user.organizationId, month.year, month.month);
  revalidatePath("/app/reports");
  redirect(`/app/reports?month=${month.value}`);
}
