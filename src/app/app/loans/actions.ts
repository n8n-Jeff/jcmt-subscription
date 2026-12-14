"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import { computeLoanFigures } from "@/domain/lending";
import { BooksError, postLoanRelease } from "@/lib/books";

export async function createLoanAction(formData: FormData) {
  const user = await requireOrgUser();
  if (isReadOnly(user)) throw new Error("READ_ONLY");
  const gate = await getOrgBillingGate(user.organizationId);
  if (!gate.canWrite) throw new Error("BILLING_LOCKED");

  const clientId = String(formData.get("clientId") || "");
  const jcmtNo = String(formData.get("jcmtNo") || "").trim();
  const principal = Number(formData.get("principal") || 0);
  const interestRate = Number(formData.get("interestRate") || 0.1);
  const termMonths = Number(formData.get("termMonths") || 2);
  const additionalInterest = Number(formData.get("additionalInterest") || 0);
  const serviceCharge = Number(formData.get("serviceCharge") || 0);
  const loanDate = String(formData.get("loanDate") || "");
  const dueDate = String(formData.get("dueDate") || "");

  if (!clientId || !jcmtNo || !loanDate || !dueDate || principal <= 0 || serviceCharge < 0) {
    throw new Error("INVALID_LOAN");
  }
  if (serviceCharge > principal) throw new Error("SERVICE_CHARGE_EXCEEDS_PRINCIPAL");

  const client = await prisma.client.findFirst({
    where: { id: clientId, organizationId: user.organizationId },
  });
  if (!client) throw new Error("CLIENT_NOT_FOUND");

  const figs = computeLoanFigures({
    principal,
    termMonths,
    interestRate,
    additionalInterest,
    totalPayment: 0,
    dueDate,
    referenceDate: loanDate,
  });

  const loan = await prisma.loan.create({
    data: {
      organizationId: user.organizationId,
      clientId,
      areaId: client.areaId,
      jcmtNo,
      loanDate: new Date(loanDate),
      dueDate: new Date(dueDate),
      principal,
      interestRate,
      termMonths,
      additionalInterest,
      serviceCharge,
      interestAmount: figs.interestAmount,
      totalReceivable: figs.totalReceivable,
      dailyPayment: figs.dailyPayment,
      totalPayment: 0,
      balance: figs.balance,
      statusStored: figs.status.toLowerCase(),
    },
  });

  try {
    await postLoanRelease(loan);
  } catch (error) {
    if (error instanceof BooksError && error.message === "PERIOD_LOCKED") {
      throw new Error("That month is closed. Pick an open month.");
    }
    throw error;
  }

  revalidatePath("/app/loans");
  redirect("/app/loans");
}
