"use server";

import { revalidatePath } from "next/cache";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import { computeLoanFigures, parseDateOnly } from "@/domain/lending";
import { roundPhp } from "@/lib/money";
import { BooksError, isPeriodLocked, postCollection } from "@/lib/books";
import { resolveAreaId } from "@/lib/tenant";

export async function saveCollectionSheetAction(formData: FormData) {
  const user = await requireOrgUser();
  if (isReadOnly(user)) {
    return { ok: false as const, error: "COO is read-only" };
  }

  const gate = await getOrgBillingGate(user.organizationId);
  if (!gate.canWrite) {
    return { ok: false as const, error: "Subscription locked — pay via GCash billing first" };
  }

  const sheetDate = String(formData.get("sheetDate") || "");
  const areaRaw = String(formData.get("areaId") || "");
  const collectorIdRaw = String(formData.get("collectorId") || "").trim();
  const collectorId = collectorIdRaw || null;
  const sheetDay = parseDateOnly(sheetDate);
  if (!sheetDay || !areaRaw) {
    return { ok: false as const, error: "Sheet date and area are required" };
  }
  const area = await resolveAreaId(user.organizationId, areaRaw);
  if (!area.ok || !area.areaId) {
    return { ok: false as const, error: "Area not found" };
  }
  const areaId = area.areaId;
  if (await isPeriodLocked(user.organizationId, sheetDay)) {
    return { ok: false as const, error: "That month is closed." };
  }

  if (collectorId) {
    const collector = await prisma.collector.findFirst({
      where: { id: collectorId, organizationId: user.organizationId },
    });
    if (!collector) {
      return { ok: false as const, error: "Collector not found" };
    }

    await prisma.collectorAssignment.upsert({
      where: {
        organizationId_areaId_assignmentDate: {
          organizationId: user.organizationId,
          areaId,
          assignmentDate: sheetDay,
        },
      },
      update: { collectorId },
      create: {
        organizationId: user.organizationId,
        areaId,
        collectorId,
        assignmentDate: sheetDay,
      },
    });
  }

  const loanIds = formData.getAll("loanId").map(String);
  let saved = 0;

  for (const loanId of loanIds) {
    const amountRaw = Number(formData.get(`amount_${loanId}`) || 0);
    const shortRaw = Number(formData.get(`shortOver_${loanId}`) || 0);
    if (!Number.isFinite(amountRaw) || !Number.isFinite(shortRaw) || amountRaw < 0) {
      return { ok: false as const, error: "Collection amounts cannot be negative." };
    }
    const amount = roundPhp(amountRaw);
    const shortOver = roundPhp(shortRaw);
    if (amount === 0 && shortOver === 0) continue;

    const loan = await prisma.loan.findFirst({
      where: { id: loanId, organizationId: user.organizationId },
    });
    if (!loan) continue;

    const existing = await prisma.dailyCollection.findFirst({
      where: {
        organizationId: user.organizationId,
        loanId,
        collectionDate: sheetDay,
      },
    });

    const savedRow = existing
      ? await prisma.dailyCollection.update({
          where: { id: existing.id },
          data: { amount, shortOver, areaId, collectorId },
        })
      : await prisma.dailyCollection.create({
          data: {
            organizationId: user.organizationId,
            loanId,
            areaId,
            collectorId,
            collectionDate: sheetDay,
            amount,
            shortOver,
          },
        });

    // Recompute loan totals from all collections, then post the same row to the journal.
    const sums = await prisma.dailyCollection.aggregate({
      where: { loanId, organizationId: user.organizationId },
      _sum: { amount: true, shortOver: true },
    });
    const totalPayment = roundPhp(sums._sum.amount ?? 0);
    const totalShort = roundPhp(sums._sum.shortOver ?? 0);
    const figs = computeLoanFigures({
      principal: loan.principal,
      termMonths: loan.termMonths,
      interestRate: loan.interestRate,
      additionalInterest: loan.additionalInterest,
      totalPayment,
      shortOver: totalShort,
      priorSystemFullyPaid: loan.priorSystemFullyPaid,
      penalty: loan.penalty,
      transferredOut: loan.transferredOut,
      dueDate: loan.dueDate,
      referenceDate: sheetDate,
    });

    const updatedLoan = await prisma.loan.update({
      where: { id: loan.id },
      data: {
        totalPayment,
        shortOver: totalShort,
        balance: figs.balance,
        totalReceivable: figs.totalReceivable,
        dailyPayment: figs.dailyPayment,
        interestAmount: figs.interestAmount,
        statusStored: figs.status.toLowerCase(),
      },
    });
    try {
      await postCollection(savedRow, updatedLoan);
    } catch (error) {
      if (error instanceof BooksError && error.message === "PERIOD_LOCKED") {
        return { ok: false as const, error: "That month is closed." };
      }
      if (error instanceof Error && error.message.startsWith("UNBALANCED")) {
        return { ok: false as const, error: "The entry does not balance, so it was not posted." };
      }
      throw error;
    }
    saved += 1;
  }

  revalidatePath("/app/collection");
  revalidatePath("/app/loans");
  return { ok: true as const, saved };
}
