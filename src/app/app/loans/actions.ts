"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import { computeLoanFigures, normalizeInterestRate, parseDateOnly } from "@/domain/lending";
import { BooksError, isPeriodLocked, postLoanRelease } from "@/lib/books";
import { resolveAreaId } from "@/lib/tenant";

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

  const loanDay = parseDateOnly(loanDate);
  const dueDay = parseDateOnly(dueDate);
  const rate = normalizeInterestRate(interestRate);
  if (
    !clientId ||
    !jcmtNo ||
    !loanDay ||
    !dueDay ||
    !Number.isFinite(principal) ||
    principal <= 0 ||
    !Number.isFinite(serviceCharge) ||
    serviceCharge < 0 ||
    !Number.isFinite(additionalInterest) ||
    !Number.isInteger(termMonths) ||
    termMonths < 1 ||
    termMonths > 60 ||
    !Number.isFinite(interestRate) ||
    rate < 0 ||
    rate > 1
  ) {
    throw new Error("INVALID_LOAN");
  }
  if (serviceCharge > principal) throw new Error("SERVICE_CHARGE_EXCEEDS_PRINCIPAL");
  if (additionalInterest < 0 && principal + principal * termMonths * rate + additionalInterest < -0.005) {
    throw new Error("REBATE_EXCEEDS_RECEIVABLE");
  }
  if (await isPeriodLocked(user.organizationId, loanDay)) {
    throw new Error("That month is closed. Pick an open month.");
  }

  const client = await prisma.client.findFirst({
    where: { id: clientId, organizationId: user.organizationId },
  });
  if (!client) throw new Error("CLIENT_NOT_FOUND");
  const area = await resolveAreaId(user.organizationId, client.areaId);
  const areaId = area.ok ? area.areaId : null;

  const figs = computeLoanFigures({
    principal,
    termMonths,
    interestRate: rate,
    additionalInterest,
    totalPayment: 0,
    dueDate,
    referenceDate: loanDate,
  });

  const loan = await prisma.loan.create({
    data: {
      organizationId: user.organizationId,
      clientId,
      areaId,
      jcmtNo,
      loanDate: loanDay,
      dueDate: dueDay,
      principal,
      interestRate: rate,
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
