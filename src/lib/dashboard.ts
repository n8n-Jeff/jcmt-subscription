import type { Loan } from "@prisma/client";
import { computeLoanFigures, manilaTodayYmd } from "@/domain/lending";
import { roundPhp } from "@/lib/money";

export type DashWidgetId =
  | "clients"
  | "loans"
  | "collectedToday"
  | "dueToday"
  | "overdue"
  | "receivables"
  | "overdueBalance"
  | "statusBreakdown"
  | "collectiblesByArea";

export const DEFAULT_DASH_ORDER: DashWidgetId[] = [
  "clients",
  "loans",
  "collectedToday",
  "dueToday",
  "overdue",
  "receivables",
  "overdueBalance",
  "statusBreakdown",
  "collectiblesByArea",
];

export type AreaCollectible = {
  areaId: string;
  areaName: string;
  loanCount: number;
  balance: number;
  dailyTarget: number;
  collectedToday: number;
};

export type DashboardPayload = {
  today: string;
  areas: number;
  collectors: number;
  clients: number;
  loans: number;
  collectedTodayCount: number;
  collectedTodayAmount: number;
  dueToday: number;
  overdue: number;
  receivables: number;
  overdueBalance: number;
  statusCounts: Record<string, number>;
  byArea: AreaCollectible[];
};

type LoanRow = Pick<
  Loan,
  | "principal"
  | "termMonths"
  | "interestRate"
  | "additionalInterest"
  | "totalPayment"
  | "shortOver"
  | "priorSystemFullyPaid"
  | "dueDate"
  | "areaId"
> & { penalty?: number; transferredOut?: boolean };

export function buildDashboardPayload(input: {
  clients: number;
  areas: number;
  collectors: number;
  loans: LoanRow[];
  areaNames: { id: string; name: string }[];
  todayCollections: { areaId: string | null; amount: number }[];
  today?: string;
}): DashboardPayload {
  const today = input.today ?? manilaTodayYmd();
  const statusCounts: Record<string, number> = {};
  let dueToday = 0;
  let overdue = 0;
  let receivables = 0;
  let overdueBalance = 0;

  const areaMap = new Map<string, AreaCollectible>();
  for (const a of input.areaNames) {
    areaMap.set(a.id, {
      areaId: a.id,
      areaName: a.name,
      loanCount: 0,
      balance: 0,
      dailyTarget: 0,
      collectedToday: 0,
    });
  }

  for (const loan of input.loans) {
    const live = computeLoanFigures({
      principal: loan.principal,
      termMonths: loan.termMonths,
      interestRate: loan.interestRate,
      additionalInterest: loan.additionalInterest,
      totalPayment: loan.totalPayment,
      shortOver: loan.shortOver,
      priorSystemFullyPaid: loan.priorSystemFullyPaid,
      penalty: loan.penalty,
      transferredOut: loan.transferredOut,
      dueDate: loan.dueDate,
      referenceDate: today,
    });
    statusCounts[live.status] = (statusCounts[live.status] || 0) + 1;
    if (live.status === "DUE TODAY" || live.status === "FOR DUE") dueToday += 1;
    if (live.status === "OVER DUE" || live.status === "PAST DUE") {
      overdue += 1;
      overdueBalance += live.balance;
    }
    if (live.status !== "FULLY PAID" && live.status !== "CANCELLED") {
      receivables += live.balance;
      if (loan.areaId && areaMap.has(loan.areaId)) {
        const bucket = areaMap.get(loan.areaId)!;
        bucket.loanCount += 1;
        bucket.balance += live.balance;
        bucket.dailyTarget += live.dailyPayment;
      }
    }
  }

  let collectedTodayAmount = 0;
  for (const row of input.todayCollections) {
    collectedTodayAmount += row.amount;
    if (row.areaId && areaMap.has(row.areaId)) {
      areaMap.get(row.areaId)!.collectedToday += row.amount;
    }
  }

  receivables = roundPhp(receivables);
  overdueBalance = roundPhp(overdueBalance);
  collectedTodayAmount = roundPhp(collectedTodayAmount);
  for (const bucket of areaMap.values()) {
    bucket.balance = roundPhp(bucket.balance);
    bucket.dailyTarget = roundPhp(bucket.dailyTarget);
    bucket.collectedToday = roundPhp(bucket.collectedToday);
  }

  return {
    today,
    areas: input.areas,
    collectors: input.collectors,
    clients: input.clients,
    loans: input.loans.length,
    collectedTodayCount: input.todayCollections.length,
    collectedTodayAmount,
    dueToday,
    overdue,
    receivables,
    overdueBalance,
    statusCounts,
    byArea: [...areaMap.values()].sort((a, b) =>
      a.areaName.localeCompare(b.areaName)
    ),
  };
}

export function money(n: number) {
  return n.toLocaleString("en-PH", { minimumFractionDigits: 2 });
}
