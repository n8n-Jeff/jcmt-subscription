"use server";

import { randomUUID } from "crypto";
import { JournalSource } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { chartByCode, expenseAccounts } from "@/domain/accounting";
import { parseDateOnly } from "@/domain/lending";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { getOrgBillingGate } from "@/lib/billing";
import { BooksError, ensureChart, isPeriodLocked, replaceJournal } from "@/lib/books";
import { prisma } from "@/lib/prisma";
import { resolveAreaId } from "@/lib/tenant";

async function writer() {
  const user = await requireOrgUser();
  if (isReadOnly(user)) throw new Error("READ_ONLY");
  const gate = await getOrgBillingGate(user.organizationId);
  if (!gate.canWrite) throw new Error("BILLING_LOCKED");
  return user;
}

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

export async function saveOpeningBalanceAction(formData: FormData) {
  const user = await writer();
  await ensureChart(user.organizationId);
  const code = String(formData.get("code") || "");
  const amount = Number(formData.get("amount") || 0);
  if (!chartByCode(code) || !Number.isFinite(amount)) {
    fail("/app/accounting", "Choose an account and an amount.");
  }
  await prisma.account.update({
    where: { organizationId_code: { organizationId: user.organizationId, code } },
    data: { openingBalance: amount },
  });
  revalidatePath("/app/accounting");
  revalidatePath("/app/reports");
  redirect("/app/accounting");
}

export async function saveJournalAction(formData: FormData) {
  const user = await writer();
  const entryDate = String(formData.get("entryDate") || "");
  const memo = String(formData.get("memo") || "").trim();
  const areaRaw = String(formData.get("areaId") || "") || null;
  const entryDay = parseDateOnly(entryDate);
  if (!entryDay || !memo) fail("/app/accounting/journal", "Date and memo are required.");
  const area = await resolveAreaId(user.organizationId, areaRaw);
  if (!area.ok) fail("/app/accounting/journal", "Area not found.");
  if (await isPeriodLocked(user.organizationId, entryDay)) {
    fail("/app/accounting/journal", "That month is closed.");
  }

  const lines = [];
  for (let i = 0; i < 6; i += 1) {
    const code = String(formData.get(`code_${i}`) || "");
    const debit = Number(formData.get(`debit_${i}`) || 0);
    const credit = Number(formData.get(`credit_${i}`) || 0);
    if (!code || (debit === 0 && credit === 0)) continue;
    if (debit < 0 || credit < 0 || (debit > 0 && credit > 0) || !chartByCode(code)) {
      fail("/app/accounting/journal", "Each line needs one account and either a debit or a credit.");
    }
    lines.push({ code, debit, credit });
  }
  if (lines.length < 2) fail("/app/accounting/journal", "A journal entry needs at least two lines.");

  try {
    await replaceJournal({
      organizationId: user.organizationId,
      entryDate: entryDay,
      memo,
      source: JournalSource.MANUAL,
      sourceKey: `MANUAL:${randomUUID()}`,
      areaId: area.areaId,
      lines,
    });
  } catch (error) {
    if (error instanceof BooksError && error.message === "PERIOD_LOCKED") {
      fail("/app/accounting/journal", "That month is closed.");
    }
    if (error instanceof Error && error.message.startsWith("UNBALANCED")) {
      fail("/app/accounting/journal", "Debits and credits do not match. Nothing was saved.");
    }
    throw error;
  }

  revalidatePath("/app/accounting/journal");
  revalidatePath("/app/accounting/ledger");
  revalidatePath("/app/reports");
  redirect("/app/accounting/journal");
}

export async function saveBillAction(formData: FormData) {
  const user = await writer();
  const billDate = String(formData.get("billDate") || "");
  const payee = String(formData.get("payee") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const amount = Number(formData.get("amount") || 0);
  const expenseCode = String(formData.get("expenseCode") || "");
  const areaRaw = String(formData.get("areaId") || "") || null;
  const billDay = parseDateOnly(billDate);
  const allowed = expenseAccounts().some((account) => account.code === expenseCode);
  if (!billDay || !payee || !description || !Number.isFinite(amount) || amount <= 0 || !allowed) {
    fail("/app/accounting/bills", "Payee, date, amount, and an expense account are required.");
  }
  const area = await resolveAreaId(user.organizationId, areaRaw);
  if (!area.ok) fail("/app/accounting/bills", "Area not found.");
  if (await isPeriodLocked(user.organizationId, billDay)) {
    fail("/app/accounting/bills", "That month is closed.");
  }

  const bill = await prisma.bill.create({
    data: {
      organizationId: user.organizationId,
      areaId: area.areaId,
      billDate: billDay,
      payee,
      description,
      amount,
      expenseCode,
    },
  });

  try {
    const { postBill } = await import("@/lib/books");
    await postBill(bill);
  } catch (error) {
    if (error instanceof BooksError && error.message === "PERIOD_LOCKED") {
      fail("/app/accounting/bills", "That month is closed.");
    }
    throw error;
  }

  revalidatePath("/app/accounting/bills");
  revalidatePath("/app/reports");
  redirect("/app/accounting/bills");
}

export async function payBillAction(formData: FormData) {
  const user = await writer();
  const billId = String(formData.get("billId") || "");
  const paidDate = String(formData.get("paidDate") || "");
  const paidDay = parseDateOnly(paidDate);
  const amount = Number(formData.get("amount") || 0);
  const bill = await prisma.bill.findFirst({
    where: { id: billId, organizationId: user.organizationId },
    include: { payments: true },
  });
  if (!bill || !paidDay || !Number.isFinite(amount) || amount <= 0) {
    fail("/app/accounting/bills", "Choose a bill and an amount.");
  }
  const paid = bill.payments.reduce((sum, row) => sum + row.amount, 0);
  if (amount > bill.amount - paid + 0.001) {
    fail("/app/accounting/bills", "That payment is more than the bill still owes.");
  }
  if (await isPeriodLocked(user.organizationId, paidDay)) {
    fail("/app/accounting/bills", "That month is closed.");
  }

  const payment = await prisma.billPayment.create({
    data: {
      organizationId: user.organizationId,
      billId: bill.id,
      paidDate: paidDay,
      amount,
    },
  });

  try {
    const { postBillPayment } = await import("@/lib/books");
    await postBillPayment({
      ...payment,
      areaId: bill.areaId,
      payee: bill.payee,
    });
  } catch (error) {
    if (error instanceof BooksError && error.message === "PERIOD_LOCKED") {
      fail("/app/accounting/bills", "That month is closed.");
    }
    throw error;
  }

  revalidatePath("/app/accounting/bills");
  revalidatePath("/app/reports");
  redirect("/app/accounting/bills");
}

/** Explicit rebuild of the automatic journal entries (replaces the old per-view sync). */
export async function rebuildBooksAction() {
  const user = await writer();
  const { syncOrganizationBooks } = await import("@/lib/books");
  await syncOrganizationBooks(user.organizationId);
  revalidatePath("/app/accounting");
  revalidatePath("/app/accounting/ledger");
  revalidatePath("/app/reports");
  redirect("/app/accounting");
}
