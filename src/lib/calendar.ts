import {
  computeLoanFigures,
  toYmd,
  type LoanStatusLabel,
} from "@/domain/lending";
import { roundPhp } from "@/lib/money";

export type CalendarLoanInput = {
  id: string;
  jcmtNo: string;
  principal: number;
  termMonths: number;
  interestRate: number;
  additionalInterest: number;
  totalPayment: number;
  shortOver: number;
  priorSystemFullyPaid: boolean;
  penalty?: number;
  transferredOut?: boolean;
  dueDate: Date | string;
  clientName: string;
};

export type DayStatusCounts = {
  active: number;
  forDue: number;
  dueToday: number;
  pastDue: number;
  overDue: number;
  total: number;
  principal: number;
  balance: number;
  clientIds: number;
};

export type CalendarDayCell = {
  ymd: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  counts: DayStatusCounts;
  highlight:
    | "overdue"
    | "past-due"
    | "due-today"
    | "for-due"
    | "active"
    | "";
};

export type MonthSummary = {
  dueCount: number;
  duePrincipal: number;
  dueBalance: number;
  pastPrincipal: number;
  forDuePrincipal: number;
};

const EMPTY_COUNTS = (): DayStatusCounts => ({
  active: 0,
  forDue: 0,
  dueToday: 0,
  pastDue: 0,
  overDue: 0,
  total: 0,
  principal: 0,
  balance: 0,
  clientIds: 0,
});

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function monthBounds(year: number, month: number): {
  startYmd: string;
  endYmd: string;
  daysInMonth: number;
} {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    startYmd: `${year}-${pad2(month)}-01`,
    endYmd: `${year}-${pad2(month)}-${pad2(daysInMonth)}`,
    daysInMonth,
  };
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

function bumpStatus(counts: DayStatusCounts, status: LoanStatusLabel) {
  switch (status) {
    case "ACTIVE":
      counts.active += 1;
      break;
    case "FOR DUE":
      counts.forDue += 1;
      break;
    case "DUE TODAY":
      counts.dueToday += 1;
      break;
    case "PAST DUE":
      counts.pastDue += 1;
      break;
    case "OVER DUE":
      counts.overDue += 1;
      break;
    default:
      return false;
  }
  counts.total += 1;
  return true;
}

export function highlightForCounts(counts: DayStatusCounts): CalendarDayCell["highlight"] {
  if (counts.overDue > 0) return "overdue";
  if (counts.pastDue > 0) return "past-due";
  if (counts.dueToday > 0) return "due-today";
  if (counts.forDue > 0) return "for-due";
  if (counts.active > 0) return "active";
  return "";
}

/**
 * Build a Sunday–Saturday month grid. Counts open loans by maturity due_date
 * using live status (same rules as Loans / Collection).
 */
export function buildLoanCalendar(input: {
  year: number;
  month: number;
  todayYmd: string;
  loans: CalendarLoanInput[];
}): {
  cells: CalendarDayCell[];
  summary: MonthSummary;
  byDay: Map<string, DayStatusCounts>;
} {
  const { year, month, todayYmd, loans } = input;
  const { daysInMonth } = monthBounds(year, month);
  const byDay = new Map<string, DayStatusCounts>();
  const clientsByDay = new Map<string, Set<string>>();

  const summary: MonthSummary = {
    dueCount: 0,
    duePrincipal: 0,
    dueBalance: 0,
    pastPrincipal: 0,
    forDuePrincipal: 0,
  };

  for (const loan of loans) {
    const dueYmd = toYmd(loan.dueDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueYmd)) continue;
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
      referenceDate: todayYmd,
    });
    if (live.status === "FULLY PAID" || live.status === "CANCELLED" || live.status === "Transferred to another account" || !live.status) {
      continue;
    }

    let counts = byDay.get(dueYmd);
    if (!counts) {
      counts = EMPTY_COUNTS();
      byDay.set(dueYmd, counts);
    }
    if (!bumpStatus(counts, live.status)) continue;
    counts.principal += loan.principal;
    counts.balance += live.balance;

    let clients = clientsByDay.get(dueYmd);
    if (!clients) {
      clients = new Set();
      clientsByDay.set(dueYmd, clients);
    }
    clients.add(loan.clientName);
    counts.clientIds = clients.size;

    // "Past / over" covers every loan past due as of today, in any month.
    if (
      dueYmd < todayYmd &&
      (live.status === "PAST DUE" || live.status === "OVER DUE")
    ) {
      summary.pastPrincipal += loan.principal;
    }

    const [y, m] = dueYmd.split("-").map(Number);
    if (y === year && m === month) {
      summary.dueCount += 1;
      summary.duePrincipal += loan.principal;
      summary.dueBalance += live.balance;
      if (live.status === "FOR DUE") {
        summary.forDuePrincipal += loan.principal;
      }
    }
  }

  summary.duePrincipal = roundPhp(summary.duePrincipal);
  summary.dueBalance = roundPhp(summary.dueBalance);
  summary.pastPrincipal = roundPhp(summary.pastPrincipal);
  summary.forDuePrincipal = roundPhp(summary.forDuePrincipal);
  for (const counts of byDay.values()) {
    counts.principal = roundPhp(counts.principal);
    counts.balance = roundPhp(counts.balance);
  }

  // Sunday-first week (matches common PH calendar boards)
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const cells: CalendarDayCell[] = [];
  const leading = firstWeekday;
  const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - leading + 1;
    const inMonth = dayNum >= 1 && dayNum <= daysInMonth;
    let ymd = "";
    if (inMonth) {
      ymd = `${year}-${pad2(month)}-${pad2(dayNum)}`;
    } else if (dayNum < 1) {
      const prev = shiftMonth(year, month, -1);
      const prevDays = monthBounds(prev.year, prev.month).daysInMonth;
      const d = prevDays + dayNum;
      ymd = `${prev.year}-${pad2(prev.month)}-${pad2(d)}`;
    } else {
      const next = shiftMonth(year, month, 1);
      const d = dayNum - daysInMonth;
      ymd = `${next.year}-${pad2(next.month)}-${pad2(d)}`;
    }
    const counts = byDay.get(ymd) ?? EMPTY_COUNTS();
    cells.push({
      ymd,
      day: Number(ymd.slice(8, 10)),
      inMonth,
      isToday: ymd === todayYmd,
      counts,
      highlight: inMonth ? highlightForCounts(counts) : "",
    });
  }

  return { cells, summary, byDay };
}

export function parseCalendarMonth(
  monthRaw: string | undefined,
  yearRaw: string | undefined,
  todayYmd: string
): { year: number; month: number } {
  const todayYear = Number(todayYmd.slice(0, 4));
  const todayMonth = Number(todayYmd.slice(5, 7));
  let month = monthRaw ? Number(monthRaw) : todayMonth;
  let year = yearRaw ? Number(yearRaw) : todayYear;
  if (!Number.isFinite(month) || month < 1 || month > 12) month = todayMonth;
  if (!Number.isFinite(year) || year < 2000 || year > 2100) year = todayYear;
  return { year, month };
}
