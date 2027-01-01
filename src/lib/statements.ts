import { JournalSource } from "@prisma/client";
import {
  ACCOUNTS,
  accountBalance,
  balanceSheet,
  cashFlow,
  incomeStatement,
  trialBalance,
  CHART,
  type CashMovement,
  type StatementRow,
} from "@/domain/accounting";
import { manilaTodayYmd } from "@/domain/lending";
import { syncOrganizationBooks } from "@/lib/books";
import { prisma } from "@/lib/prisma";

export function parseMonth(value: string | undefined, todayYmd = manilaTodayYmd()) {
  const fallback = /^\d{4}-\d{2}-\d{2}$/.test(todayYmd)
    ? todayYmd.slice(0, 7)
    : manilaTodayYmd().slice(0, 7);
  const raw = value && /^\d{4}-\d{2}$/.test(value) ? value : fallback;
  const [year, month] = raw.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const label = start.toLocaleDateString("en-PH", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return { year, month, start, end, label, value: raw };
}

function sourceGroup(source: JournalSource): CashMovement["source"] {
  if (source === "LOAN_RELEASE") return "LOAN_RELEASE";
  if (source === "COLLECTION") return "COLLECTION";
  if (source === "CASH") return "CASH";
  if (source === "BILL_PAYMENT") return "BILL_PAYMENT";
  if (source === "MANUAL") return "MANUAL";
  return "OTHER";
}

async function rowsBetween(
  organizationId: string,
  range: { gte?: Date; lt?: Date } | null,
  includeOpening: boolean
): Promise<StatementRow[]> {
  const accounts = await prisma.account.findMany({
    where: { organizationId },
    orderBy: { code: "asc" },
  });
  const grouped = await prisma.journalLine.groupBy({
    by: ["accountId"],
    where: {
      entry: {
        organizationId,
        ...(range ? { entryDate: range } : {}),
      },
    },
    _sum: { debit: true, credit: true },
  });
  const sums = new Map(grouped.map((row) => [row.accountId, row]));
  return accounts.map((account) => {
    const chart = CHART.find((item) => item.code === account.code);
    const sum = sums.get(account.id);
    return {
      code: account.code,
      name: account.name,
      type: account.type,
      debitNormal: chart?.debitNormal ?? true,
      debit: sum?._sum.debit ?? 0,
      credit: sum?._sum.credit ?? 0,
      opening: includeOpening ? account.openingBalance : 0,
    };
  });
}

export async function loadReports(organizationId: string, monthValue: string | undefined) {
  await syncOrganizationBooks(organizationId);
  const month = parseMonth(monthValue);
  const [through, during, before, cashLines, locked] = await Promise.all([
    rowsBetween(organizationId, { lt: month.end }, true),
    rowsBetween(organizationId, { gte: month.start, lt: month.end }, false),
    rowsBetween(organizationId, { lt: month.start }, true),
    prisma.journalLine.findMany({
      where: {
        account: { organizationId, code: ACCOUNTS.CASH },
        entry: {
          organizationId,
          entryDate: { gte: month.start, lt: month.end },
        },
      },
      include: { entry: true },
    }),
    prisma.accountingPeriod.findMany({
      where: { organizationId },
      orderBy: [{ year: "desc" }, { month: "desc" }],
    }),
  ]);

  const cashBefore = before.find((row) => row.code === ACCOUNTS.CASH);
  const cashAfter = through.find((row) => row.code === ACCOUNTS.CASH);
  const flow = cashFlow(
    cashLines.map((line) => ({
      source: sourceGroup(line.entry.source),
      debit: line.debit,
      credit: line.credit,
    }))
  );

  return {
    month,
    trial: trialBalance(through),
    income: incomeStatement(during),
    sheet: balanceSheet(through),
    flow,
    cashStart: cashBefore ? accountBalance(cashBefore) : 0,
    cashEnd: cashAfter ? accountBalance(cashAfter) : 0,
    locked: locked.some((row) => row.year === month.year && row.month === month.month),
    lockedPeriods: locked,
  };
}
