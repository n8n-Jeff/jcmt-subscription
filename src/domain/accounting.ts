/**
 * Shop books. One chart, one journal.
 * Lending formulas stay in lending.ts. This file only splits a payment
 * and keeps every journal entry balanced.
 */

import { roundPhp } from "@/lib/money";

export const ACCOUNTS = {
  CASH: "1100",
  LOAN_RECEIVABLE: "1200",
  SHORT_OVER: "1300",
  LOANS_TRANSFERRED_OUT: "1250",
  ACCOUNTS_PAYABLE: "2100",
  UNEARNED_INTEREST: "3200",
  OWNER_CAPITAL: "3100",
  OWNER_WITHDRAWAL: "3300",
  SERVICE_CHARGE: "4100",
  EARNED_INTEREST: "4200",
  ADDITIONAL_INTEREST: "4300",
  PENALTIES: "4400",
  BASIC_WAGE: "5100",
  HOLIDAY: "5200",
  GASOLINE: "5300",
  MEAL_ALLOWANCE: "5400",
  OWNER_SALARY: "6100",
  INTEREST_EXPENSE: "6200",
  OFFICE_SUPPLIES: "6300",
  RENT: "6400",
  DEPRECIATION: "6500",
} as const;

export type AccountTypeName =
  | "BANK_CASH"
  | "CURRENT_ASSET"
  | "CURRENT_LIABILITY"
  | "EQUITY"
  | "INCOME"
  | "COST"
  | "EXPENSE";

export type ChartAccount = {
  code: string;
  name: string;
  type: AccountTypeName;
  /** True when a positive balance is a debit (cash, loans, costs, withdrawals). */
  debitNormal: boolean;
};

export const CHART: ChartAccount[] = [
  { code: ACCOUNTS.CASH, name: "Cash", type: "BANK_CASH", debitNormal: true },
  { code: ACCOUNTS.LOAN_RECEIVABLE, name: "Loan Receivable", type: "CURRENT_ASSET", debitNormal: true },
  {
    code: ACCOUNTS.LOANS_TRANSFERRED_OUT,
    name: "Loans Transferred Out / Due from Other Account",
    type: "CURRENT_ASSET",
    debitNormal: true,
  },
  { code: ACCOUNTS.SHORT_OVER, name: "Short/Over", type: "CURRENT_ASSET", debitNormal: true },
  { code: ACCOUNTS.ACCOUNTS_PAYABLE, name: "Accounts Payable", type: "CURRENT_LIABILITY", debitNormal: false },
  { code: ACCOUNTS.OWNER_CAPITAL, name: "Owner Capital", type: "EQUITY", debitNormal: false },
  { code: ACCOUNTS.UNEARNED_INTEREST, name: "Unearned Interest", type: "CURRENT_LIABILITY", debitNormal: false },
  { code: ACCOUNTS.OWNER_WITHDRAWAL, name: "Owner Withdrawal", type: "EQUITY", debitNormal: true },
  { code: ACCOUNTS.SERVICE_CHARGE, name: "Service Charge", type: "INCOME", debitNormal: false },
  { code: ACCOUNTS.EARNED_INTEREST, name: "Earned Interest", type: "INCOME", debitNormal: false },
  { code: ACCOUNTS.ADDITIONAL_INTEREST, name: "Additional Interest", type: "INCOME", debitNormal: false },
  { code: ACCOUNTS.PENALTIES, name: "Penalties", type: "INCOME", debitNormal: false },
  { code: ACCOUNTS.BASIC_WAGE, name: "Basic Wage", type: "COST", debitNormal: true },
  { code: ACCOUNTS.HOLIDAY, name: "Holiday", type: "COST", debitNormal: true },
  { code: ACCOUNTS.GASOLINE, name: "Gasoline", type: "COST", debitNormal: true },
  { code: ACCOUNTS.MEAL_ALLOWANCE, name: "Meal Allowance", type: "COST", debitNormal: true },
  { code: ACCOUNTS.OWNER_SALARY, name: "Owner Salary", type: "EXPENSE", debitNormal: true },
  { code: ACCOUNTS.INTEREST_EXPENSE, name: "Interest Expense", type: "EXPENSE", debitNormal: true },
  { code: ACCOUNTS.OFFICE_SUPPLIES, name: "Office Supplies", type: "EXPENSE", debitNormal: true },
  { code: ACCOUNTS.RENT, name: "Rent", type: "EXPENSE", debitNormal: true },
  { code: ACCOUNTS.DEPRECIATION, name: "Depreciation", type: "EXPENSE", debitNormal: true },
];

export type JournalLineDraft = {
  code: string;
  debit: number;
  credit: number;
};

export function roundMoney(value: number): number {
  return roundPhp(value);
}

export function lineTotals(lines: JournalLineDraft[]): { debit: number; credit: number } {
  return {
    debit: roundMoney(lines.reduce((sum, line) => sum + line.debit, 0)),
    credit: roundMoney(lines.reduce((sum, line) => sum + line.credit, 0)),
  };
}

/** Reject an entry whose sides do not match. Nothing is written when this throws. */
export function assertBalanced(lines: JournalLineDraft[]): void {
  const totals = lineTotals(lines);
  if (totals.debit !== totals.credit) {
    throw new Error(`UNBALANCED:${totals.debit}:${totals.credit}`);
  }
}

/** Interest slice of one payment. Yurong: 600 × (1000 / 6000) = 100. */
export function collectionInterest(
  amount: number,
  interestAmount: number,
  totalReceivable: number
): number {
  if (amount <= 0 || interestAmount <= 0 || totalReceivable <= 0) return 0;
  const share = roundMoney(amount * (interestAmount / totalReceivable));
  return Math.min(share, roundMoney(amount));
}

export function loanReleaseLines(input: {
  principal: number;
  interestAmount: number;
  additionalInterest: number;
  serviceCharge: number;
  totalReceivable: number;
}): JournalLineDraft[] {
  const service = roundMoney(Math.max(0, input.serviceCharge));
  // Negative additional interest is a rebate: it lowers the receivable and
  // is debited to Additional Interest as a contra-income line.
  const additional = roundMoney(input.additionalInterest);
  const interest = roundMoney(Math.max(0, input.interestAmount));
  const cashOut = roundMoney(roundMoney(input.principal) - service);
  if (cashOut < 0) {
    throw new Error("SERVICE_CHARGE_EXCEEDS_PRINCIPAL");
  }

  // Debit the rounded credit parts. A separately rounded receivable can be
  // one centavo off and would make assertBalanced reject the release.
  const receivable = roundMoney(cashOut + service + interest + additional);
  const lines: JournalLineDraft[] = [
    { code: ACCOUNTS.LOAN_RECEIVABLE, debit: receivable, credit: 0 },
    { code: ACCOUNTS.CASH, debit: 0, credit: cashOut },
  ];
  if (service > 0) lines.push({ code: ACCOUNTS.SERVICE_CHARGE, debit: 0, credit: service });
  if (interest > 0) lines.push({ code: ACCOUNTS.UNEARNED_INTEREST, debit: 0, credit: interest });
  if (additional > 0) lines.push({ code: ACCOUNTS.ADDITIONAL_INTEREST, debit: 0, credit: additional });
  if (additional < 0) lines.push({ code: ACCOUNTS.ADDITIONAL_INTEREST, debit: -additional, credit: 0 });
  assertBalanced(lines);
  return lines;
}

/**
 * Penalty adjustment on a loan.
 * Positive penalty (charged): debit Loan Receivable, credit Penalties.
 * Negative penalty (as stored in the source ledger, a reduction): the reverse.
 */
export function penaltyLines(penalty: number): JournalLineDraft[] {
  const amount = roundMoney(penalty);
  if (amount === 0) return [];
  const abs = Math.abs(amount);
  const lines: JournalLineDraft[] =
    amount > 0
      ? [
          { code: ACCOUNTS.LOAN_RECEIVABLE, debit: abs, credit: 0 },
          { code: ACCOUNTS.PENALTIES, debit: 0, credit: abs },
        ]
      : [
          { code: ACCOUNTS.PENALTIES, debit: abs, credit: 0 },
          { code: ACCOUNTS.LOAN_RECEIVABLE, debit: 0, credit: abs },
        ];
  assertBalanced(lines);
  return lines;
}

/**
 * Loan moved to a different account: debit the transfer clearing account,
 * credit Loan Receivable. No income or expense effect.
 */
export function transferOutLines(amount: number): JournalLineDraft[] {
  const value = roundMoney(Math.abs(amount));
  if (value === 0) return [];
  const lines: JournalLineDraft[] = [
    { code: ACCOUNTS.LOANS_TRANSFERRED_OUT, debit: value, credit: 0 },
    { code: ACCOUNTS.LOAN_RECEIVABLE, debit: 0, credit: value },
  ];
  assertBalanced(lines);
  return lines;
}

/**
 * Positive shortOver matches the loan balance: the client still owes more (a short).
 * Short: debit cash, credit short/over.
 * Over (negative): debit short/over, credit cash.
 * A zero difference writes nothing.
 */
export function shortOverLines(shortOver: number): JournalLineDraft[] {
  const amount = roundMoney(Math.abs(shortOver));
  if (amount === 0) return [];
  if (shortOver > 0) {
    return [
      { code: ACCOUNTS.CASH, debit: amount, credit: 0 },
      { code: ACCOUNTS.SHORT_OVER, debit: 0, credit: amount },
    ];
  }
  return [
    { code: ACCOUNTS.SHORT_OVER, debit: amount, credit: 0 },
    { code: ACCOUNTS.CASH, debit: 0, credit: amount },
  ];
}

export function collectionLines(input: {
  amount: number;
  shortOver: number;
  interestAmount: number;
  totalReceivable: number;
}): JournalLineDraft[] {
  const amount = roundMoney(Math.max(0, input.amount));
  const interest = collectionInterest(amount, input.interestAmount, input.totalReceivable);
  const lines: JournalLineDraft[] = [];
  if (amount > 0) {
    lines.push({ code: ACCOUNTS.CASH, debit: amount, credit: 0 });
    lines.push({ code: ACCOUNTS.LOAN_RECEIVABLE, debit: 0, credit: amount });
    if (interest > 0) {
      lines.push({ code: ACCOUNTS.UNEARNED_INTEREST, debit: interest, credit: 0 });
      lines.push({ code: ACCOUNTS.EARNED_INTEREST, debit: 0, credit: interest });
    }
  }
  lines.push(...shortOverLines(input.shortOver));
  if (lines.length === 0) return lines;
  assertBalanced(lines);
  return lines;
}

/** Leftover interest when a loan is fully paid. Zero while payments are still open. */
export function residualInterest(
  interestAmount: number,
  earnedAlready: number,
  fullyPaid: boolean
): number {
  if (!fullyPaid) return 0;
  const left = roundMoney(interestAmount - earnedAlready);
  return left > 0 ? left : 0;
}

export function residualLines(amount: number): JournalLineDraft[] {
  const interest = roundMoney(amount);
  if (interest <= 0) return [];
  const lines: JournalLineDraft[] = [
    { code: ACCOUNTS.UNEARNED_INTEREST, debit: interest, credit: 0 },
    { code: ACCOUNTS.EARNED_INTEREST, debit: 0, credit: interest },
  ];
  assertBalanced(lines);
  return lines;
}

export function cashRegisterLines(kind: "IN" | "OUT", amount: number): JournalLineDraft[] {
  const value = roundMoney(amount);
  if (value <= 0) return [];
  const lines =
    kind === "IN"
      ? [
          { code: ACCOUNTS.CASH, debit: value, credit: 0 },
          { code: ACCOUNTS.OWNER_CAPITAL, debit: 0, credit: value },
        ]
      : [
          { code: ACCOUNTS.OWNER_WITHDRAWAL, debit: value, credit: 0 },
          { code: ACCOUNTS.CASH, debit: 0, credit: value },
        ];
  assertBalanced(lines);
  return lines;
}

export function billLines(expenseCode: string, amount: number): JournalLineDraft[] {
  const value = roundMoney(amount);
  const lines: JournalLineDraft[] = [
    { code: expenseCode, debit: value, credit: 0 },
    { code: ACCOUNTS.ACCOUNTS_PAYABLE, debit: 0, credit: value },
  ];
  assertBalanced(lines);
  return lines;
}

export function billPaymentLines(amount: number): JournalLineDraft[] {
  const value = roundMoney(amount);
  const lines: JournalLineDraft[] = [
    { code: ACCOUNTS.ACCOUNTS_PAYABLE, debit: value, credit: 0 },
    { code: ACCOUNTS.CASH, debit: 0, credit: value },
  ];
  assertBalanced(lines);
  return lines;
}

export type StatementRow = {
  code: string;
  name: string;
  type: AccountTypeName;
  debitNormal: boolean;
  debit: number;
  credit: number;
  opening: number;
};

export function accountBalance(row: Pick<StatementRow, "debitNormal" | "debit" | "credit" | "opening">): number {
  if (row.debitNormal) return roundMoney(row.opening + row.debit - row.credit);
  return roundMoney(row.opening + row.credit - row.debit);
}

export function trialBalance(rows: StatementRow[]) {
  let debit = 0;
  let credit = 0;
  const lines = rows
    .map((row) => {
      const balance = accountBalance(row);
      const debitBalance = row.debitNormal ? Math.max(balance, 0) : Math.max(-balance, 0);
      const creditBalance = row.debitNormal ? Math.max(-balance, 0) : Math.max(balance, 0);
      debit += debitBalance;
      credit += creditBalance;
      return { ...row, debitBalance: roundMoney(debitBalance), creditBalance: roundMoney(creditBalance) };
    })
    .filter((row) => row.debitBalance !== 0 || row.creditBalance !== 0);
  return {
    lines,
    debit: roundMoney(debit),
    credit: roundMoney(credit),
    balanced: roundMoney(debit) === roundMoney(credit),
  };
}

export function incomeStatement(rows: StatementRow[]) {
  const income = rows.filter((row) => row.type === "INCOME");
  const cost = rows.filter((row) => row.type === "COST");
  const expense = rows.filter((row) => row.type === "EXPENSE");
  const incomeTotal = roundMoney(income.reduce((sum, row) => sum + (row.credit - row.debit), 0));
  const costTotal = roundMoney(cost.reduce((sum, row) => sum + (row.debit - row.credit), 0));
  const expenseTotal = roundMoney(expense.reduce((sum, row) => sum + (row.debit - row.credit), 0));
  const grossProfit = roundMoney(incomeTotal - costTotal);
  const netIncome = roundMoney(grossProfit - expenseTotal);
  return { income, cost, expense, incomeTotal, costTotal, expenseTotal, grossProfit, netIncome };
}

export function balanceSheet(rows: StatementRow[]) {
  const assets = rows.filter((row) => row.type === "BANK_CASH" || row.type === "CURRENT_ASSET");
  const liabilities = rows.filter((row) => row.type === "CURRENT_LIABILITY");
  const equity = rows.filter((row) => row.type === "EQUITY");
  const assetTotal = roundMoney(assets.reduce((sum, row) => sum + accountBalance(row), 0));
  const liabilityTotal = roundMoney(liabilities.reduce((sum, row) => sum + accountBalance(row), 0));
  const equityAccounts = roundMoney(
    equity.reduce((sum, row) => sum + (row.debitNormal ? -accountBalance(row) : accountBalance(row)), 0)
  );
  const earnings = incomeStatement(rows).netIncome;
  const equityTotal = roundMoney(equityAccounts + earnings);
  return {
    assets,
    liabilities,
    equity,
    assetTotal,
    liabilityTotal,
    equityAccounts,
    earnings,
    equityTotal,
    balanced: assetTotal === roundMoney(liabilityTotal + equityTotal),
  };
}

export type CashMovement = {
  source: "LOAN_RELEASE" | "COLLECTION" | "CASH" | "BILL_PAYMENT" | "MANUAL" | "OTHER";
  debit: number;
  credit: number;
};

export function cashFlow(moves: CashMovement[]) {
  let operatingIn = 0;
  let operatingOut = 0;
  let financingIn = 0;
  let financingOut = 0;
  for (const move of moves) {
    if (move.source === "COLLECTION" || move.source === "MANUAL" || move.source === "OTHER") {
      operatingIn += move.debit;
      operatingOut += move.credit;
    } else if (move.source === "BILL_PAYMENT") {
      operatingOut += move.credit;
      operatingIn += move.debit;
    } else if (move.source === "LOAN_RELEASE") {
      financingOut += move.credit;
      financingIn += move.debit;
    } else if (move.source === "CASH") {
      financingIn += move.debit;
      financingOut += move.credit;
    }
  }
  operatingIn = roundMoney(operatingIn);
  operatingOut = roundMoney(operatingOut);
  financingIn = roundMoney(financingIn);
  financingOut = roundMoney(financingOut);
  const net = roundMoney(operatingIn - operatingOut + financingIn - financingOut);
  return { operatingIn, operatingOut, financingIn, financingOut, net };
}

export function chartByCode(code: string): ChartAccount | undefined {
  return CHART.find((account) => account.code === code);
}

export function expenseAccounts(): ChartAccount[] {
  return CHART.filter((account) => account.type === "COST" || account.type === "EXPENSE");
}
