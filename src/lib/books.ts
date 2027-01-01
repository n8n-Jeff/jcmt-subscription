import { JournalSource, type Loan, type DailyCollection } from "@prisma/client";
import {
  CHART,
  assertBalanced,
  billLines,
  billPaymentLines,
  cashRegisterLines,
  collectionInterest,
  collectionLines,
  loanReleaseLines,
  penaltyLines,
  transferOutLines,
  residualInterest,
  residualLines,
  roundMoney,
  type JournalLineDraft,
} from "@/domain/accounting";
import { getLoanStatus } from "@/domain/lending";
import { prisma } from "@/lib/prisma";

export class BooksError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BooksError";
  }
}

function periodParts(entryDate: Date): { year: number; month: number } {
  return { year: entryDate.getUTCFullYear(), month: entryDate.getUTCMonth() + 1 };
}

export async function ensureChart(organizationId: string) {
  for (const account of CHART) {
    await prisma.account.upsert({
      where: { organizationId_code: { organizationId, code: account.code } },
      update: { name: account.name, type: account.type },
      create: {
        organizationId,
        code: account.code,
        name: account.name,
        type: account.type,
      },
    });
  }
}

export async function isPeriodLocked(organizationId: string, entryDate: Date): Promise<boolean> {
  const { year, month } = periodParts(entryDate);
  const row = await prisma.accountingPeriod.findUnique({
    where: { organizationId_year_month: { organizationId, year, month } },
  });
  return Boolean(row);
}

async function assertPeriodOpen(organizationId: string, entryDate: Date) {
  if (await isPeriodLocked(organizationId, entryDate)) {
    throw new BooksError("PERIOD_LOCKED");
  }
}

export async function replaceJournal(input: {
  organizationId: string;
  entryDate: Date;
  memo: string;
  source: JournalSource;
  sourceKey: string;
  areaId?: string | null;
  lines: JournalLineDraft[];
}) {
  await ensureChart(input.organizationId);

  if (input.lines.length === 0) {
    const existing = await prisma.journalEntry.findUnique({
      where: {
        organizationId_sourceKey: {
          organizationId: input.organizationId,
          sourceKey: input.sourceKey,
        },
      },
    });
    if (existing) {
      await assertPeriodOpen(input.organizationId, existing.entryDate);
      await prisma.journalEntry.delete({ where: { id: existing.id } });
    }
    return;
  }

  assertBalanced(input.lines);
  await assertPeriodOpen(input.organizationId, input.entryDate);

  const accounts = await prisma.account.findMany({
    where: { organizationId: input.organizationId },
  });
  const byCode = new Map(accounts.map((account) => [account.code, account.id]));
  for (const line of input.lines) {
    if (!byCode.get(line.code)) throw new BooksError(`MISSING_ACCOUNT:${line.code}`);
  }

  const lineData = input.lines.map((line) => ({
    accountId: byCode.get(line.code)!,
    debit: line.debit,
    credit: line.credit,
  }));

  const existing = await prisma.journalEntry.findUnique({
    where: {
      organizationId_sourceKey: {
        organizationId: input.organizationId,
        sourceKey: input.sourceKey,
      },
    },
  });

  if (existing) {
    await assertPeriodOpen(input.organizationId, existing.entryDate);
    await prisma.journalLine.deleteMany({ where: { entryId: existing.id } });
    await prisma.journalEntry.update({
      where: { id: existing.id },
      data: {
        entryDate: input.entryDate,
        memo: input.memo,
        source: input.source,
        areaId: input.areaId ?? null,
        lines: { create: lineData },
      },
    });
    return;
  }

  await prisma.journalEntry.create({
    data: {
      organizationId: input.organizationId,
      entryDate: input.entryDate,
      memo: input.memo,
      source: input.source,
      sourceKey: input.sourceKey,
      areaId: input.areaId ?? null,
      lines: { create: lineData },
    },
  });
}

export async function postLoanRelease(loan: Loan) {
  const lines = loanReleaseLines({
    principal: loan.principal,
    interestAmount: loan.interestAmount,
    additionalInterest: loan.additionalInterest,
    serviceCharge: loan.serviceCharge,
    totalReceivable: loan.totalReceivable,
  });
  await replaceJournal({
    organizationId: loan.organizationId,
    entryDate: loan.loanDate,
    memo: `Loan release ${loan.jcmtNo}`,
    source: JournalSource.LOAN_RELEASE,
    sourceKey: `LOAN_RELEASE:${loan.id}`,
    areaId: loan.areaId,
    lines,
  });
}

/** Penalty adjustment for one loan (no entry when penalty is zero). */
export async function postLoanPenalty(loan: Loan) {
  await replaceJournal({
    organizationId: loan.organizationId,
    entryDate: loan.loanDate,
    memo: `Penalty ${loan.jcmtNo}`,
    source: JournalSource.LOAN_PENALTY,
    sourceKey: `LOAN_PENALTY:${loan.id}`,
    areaId: loan.areaId,
    lines: penaltyLines(loan.penalty),
  });
}

/** Loan moved to a different account: clearing account debit, receivable credit. */
export async function postLoanTransferOut(loan: Loan) {
  await replaceJournal({
    organizationId: loan.organizationId,
    entryDate: loan.transferOutDate ?? loan.dueDate,
    memo: `Transferred to another account ${loan.jcmtNo}`,
    source: JournalSource.LOAN_TRANSFER_OUT,
    sourceKey: `LOAN_TRANSFER_OUT:${loan.id}`,
    areaId: loan.areaId,
    lines: loan.transferredOut ? transferOutLines(loan.transferOutAmount) : [],
  });
}

async function postResidual(loan: Loan) {
  const collections = await prisma.dailyCollection.findMany({
    where: { organizationId: loan.organizationId, loanId: loan.id },
  });
  const earned = roundMoney(
    collections.reduce(
      (sum, row) => sum + collectionInterest(row.amount, loan.interestAmount, loan.totalReceivable),
      0
    )
  );
  const status = getLoanStatus(
    loan.balance,
    0,
    loan.totalPayment,
    loan.totalReceivable,
    loan.priorSystemFullyPaid
  );
  // A transferred loan is closed without collecting the rest, so its
  // unearned interest is not recognised as earned here.
  const fullyPaid = status === "FULLY PAID" && !loan.transferredOut;
  const left = residualInterest(loan.interestAmount, earned, fullyPaid);
  await replaceJournal({
    organizationId: loan.organizationId,
    entryDate: loan.dueDate,
    memo: `Interest leftover ${loan.jcmtNo}`,
    source: JournalSource.EARNED_RESIDUAL,
    sourceKey: `EARNED_RESIDUAL:${loan.id}`,
    areaId: loan.areaId,
    lines: residualLines(left),
  });
}

export async function postCollection(collection: DailyCollection, loan: Loan) {
  const lines = collectionLines({
    amount: collection.amount,
    shortOver: collection.shortOver,
    interestAmount: loan.interestAmount,
    totalReceivable: loan.totalReceivable,
  });
  await replaceJournal({
    organizationId: collection.organizationId,
    entryDate: collection.collectionDate,
    memo: `Collection ${loan.jcmtNo}`,
    source: JournalSource.COLLECTION,
    sourceKey: `COLLECTION:${collection.id}`,
    areaId: collection.areaId,
    lines,
  });
  await postResidual(loan);
}

export async function postCashEntry(entry: {
  id: string;
  organizationId: string;
  areaId: string | null;
  entryDate: Date;
  kind: string;
  description: string;
  amount: number;
}) {
  const kind = entry.kind === "OUT" ? "OUT" : "IN";
  await replaceJournal({
    organizationId: entry.organizationId,
    entryDate: entry.entryDate,
    memo: entry.description,
    source: JournalSource.CASH,
    sourceKey: `CASH:${entry.id}`,
    areaId: entry.areaId,
    lines: cashRegisterLines(kind, entry.amount),
  });
}

export async function postBill(bill: {
  id: string;
  organizationId: string;
  areaId: string | null;
  billDate: Date;
  payee: string;
  description: string;
  amount: number;
  expenseCode: string;
}) {
  await replaceJournal({
    organizationId: bill.organizationId,
    entryDate: bill.billDate,
    memo: `${bill.payee}: ${bill.description}`,
    source: JournalSource.BILL,
    sourceKey: `BILL:${bill.id}`,
    areaId: bill.areaId,
    lines: billLines(bill.expenseCode, bill.amount),
  });
}

export async function postBillPayment(payment: {
  id: string;
  organizationId: string;
  billId: string;
  paidDate: Date;
  amount: number;
  areaId: string | null;
  payee: string;
}) {
  await replaceJournal({
    organizationId: payment.organizationId,
    entryDate: payment.paidDate,
    memo: `Pay bill ${payment.payee}`,
    source: JournalSource.BILL_PAYMENT,
    sourceKey: `BILL_PAYMENT:${payment.id}`,
    areaId: payment.areaId,
    lines: billPaymentLines(payment.amount),
  });
}

export async function syncOrganizationBooks(organizationId: string) {
  await ensureChart(organizationId);
  const loans = await prisma.loan.findMany({ where: { organizationId } });
  for (const loan of loans) {
    try {
      await postLoanRelease(loan);
      await postLoanPenalty(loan);
      await postLoanTransferOut(loan);
    } catch (error) {
      if (!(error instanceof BooksError) || error.message !== "PERIOD_LOCKED") throw error;
    }
  }
  const collections = await prisma.dailyCollection.findMany({
    where: { organizationId },
    include: { loan: true },
  });
  for (const collection of collections) {
    try {
      await postCollection(collection, collection.loan);
    } catch (error) {
      if (!(error instanceof BooksError) || error.message !== "PERIOD_LOCKED") throw error;
    }
  }
  const cash = await prisma.cashEntry.findMany({ where: { organizationId } });
  for (const entry of cash) {
    try {
      await postCashEntry(entry);
    } catch (error) {
      if (!(error instanceof BooksError) || error.message !== "PERIOD_LOCKED") throw error;
    }
  }
  const bills = await prisma.bill.findMany({
    where: { organizationId },
    include: { payments: true },
  });
  for (const bill of bills) {
    try {
      await postBill(bill);
      for (const payment of bill.payments) {
        await postBillPayment({
          ...payment,
          areaId: bill.areaId,
          payee: bill.payee,
        });
      }
    } catch (error) {
      if (!(error instanceof BooksError) || error.message !== "PERIOD_LOCKED") throw error;
    }
  }
}

export async function lockPeriod(organizationId: string, year: number, month: number) {
  await prisma.accountingPeriod.upsert({
    where: { organizationId_year_month: { organizationId, year, month } },
    update: {},
    create: { organizationId, year, month },
  });
}
