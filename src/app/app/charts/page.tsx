import Link from "next/link";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeLoanFigures, manilaTodayYmd } from "@/domain/lending";

/** Lightweight due/KPI view — not full Accounting reports. */
export default async function ChartsPage() {
  const user = await requireOrgUser();
  const today = manilaTodayYmd();
  const loans = await prisma.loan.findMany({
    where: { organizationId: user.organizationId },
  });

  const counts: Record<string, number> = {};
  let overdueBalance = 0;
  let receivables = 0;

  for (const loan of loans) {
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
    counts[live.status] = (counts[live.status] || 0) + 1;
    if (live.status !== "FULLY PAID" && live.status !== "CANCELLED") {
      receivables += live.balance;
    }
    if (live.status === "OVER DUE" || live.status === "PAST DUE") {
      overdueBalance += live.balance;
    }
  }

  const collections = await prisma.dailyCollection.aggregate({
    where: { organizationId: user.organizationId },
    _sum: { amount: true },
    _count: true,
  });

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">KPIs</div>
          <h1>Charts &amp; KPIs</h1>
          <p className="muted" style={{ margin: 0 }}>
            Lightweight status counts vs Manila today. Full Accounting deferred.
          </p>
        </div>
        <div className="actions">
          <Link className="btn" href="/app/loans">
            Loans
          </Link>
          <Link className="btn btn-primary" href="/app/collection">
            Collection
          </Link>
        </div>
      </div>
      <div className="row">
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Open receivables</div>
          <h2>
            ₱
            {receivables.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
          </h2>
        </div>
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Past/over due balance</div>
          <h2>
            ₱
            {overdueBalance.toLocaleString("en-PH", {
              minimumFractionDigits: 2,
            })}
          </h2>
        </div>
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Collection entries</div>
          <h2>
            {collections._count} · ₱
            {(collections._sum.amount ?? 0).toLocaleString("en-PH", {
              minimumFractionDigits: 2,
            })}
          </h2>
        </div>
      </div>
      <div className="card table-wrap">
        <h2>Live status counts ({today})</h2>
        <table className="data">
          <thead>
            <tr>
              <th>Status</th>
              <th>Count</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(counts).map(([status, count]) => (
              <tr key={status}>
                <td>{status || "(blank)"}</td>
                <td>{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
