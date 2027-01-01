import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  computeLoanFigures,
  manilaTodayYmd,
  statusCssKey,
} from "@/domain/lending";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default async function LoanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireOrgUser();
  const { id } = await params;
  const today = manilaTodayYmd();

  const loan = await prisma.loan.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { client: true, area: true },
  });
  if (!loan) notFound();

  const [collections, collectors] = await Promise.all([
    prisma.dailyCollection.findMany({
      where: { loanId: loan.id, organizationId: user.organizationId },
      orderBy: [{ collectionDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.collector.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, name: true },
    }),
  ]);

  const collectorName = new Map(collectors.map((c) => [c.id, c.name]));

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

  let runningPaid = 0;
  const historyAsc = [...collections].reverse();
  const historyWithBalance = historyAsc.map((row) => {
    runningPaid += row.amount;
    const balanceAfter = Math.max(
      0,
      live.totalReceivable - runningPaid + loan.shortOver
    );
    return { row, balanceAfter };
  });
  const historyDesc = [...historyWithBalance].reverse();

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Loan ledger</div>
          <h1>{loan.jcmtNo}</h1>
          <p className="muted" style={{ margin: 0 }}>
            <Link
              href={`/app/clients/${loan.clientId}`}
              style={{ color: "var(--primary-teal)", fontWeight: 650 }}
            >
              {loan.client.name}
            </Link>
            {loan.area ? ` · ${loan.area.name}` : ""} · due{" "}
            {loan.dueDate.toISOString().slice(0, 10)}
          </p>
        </div>
        <div className="actions">
          <Link className="btn" href="/app/loans">
            All loans
          </Link>
          <Link
            className="btn btn-primary"
            href={`/app/collection?areaId=${loan.areaId ?? ""}`}
          >
            Collection sheet
          </Link>
        </div>
      </div>

      <div className="row">
        <div className="card dash-stat" style={{ flex: 1 }}>
          <div className="muted">Live status</div>
          <div className="dash-stat-value" style={{ fontSize: "1.25rem" }}>
            <span className={`badge ${statusCssKey(live.status)}`}>
              {live.status || "—"}
            </span>
          </div>
        </div>
        <div className="card dash-stat" style={{ flex: 1 }}>
          <div className="muted">Balance</div>
          <div className="dash-stat-value">₱{money(live.balance)}</div>
        </div>
        <div className="card dash-stat" style={{ flex: 1 }}>
          <div className="muted">Receivable</div>
          <div className="dash-stat-value">₱{money(live.totalReceivable)}</div>
        </div>
        <div className="card dash-stat" style={{ flex: 1 }}>
          <div className="muted">Daily</div>
          <div className="dash-stat-value">₱{money(live.dailyPayment)}</div>
        </div>
      </div>

      <div className="card table-wrap">
        <h2>Loan terms</h2>
        <table className="data">
          <tbody>
            <tr>
              <th>Principal</th>
              <td className="money">₱{money(loan.principal)}</td>
              <th>Interest rate</th>
              <td>{loan.interestRate}</td>
            </tr>
            <tr>
              <th>Term (months)</th>
              <td>{loan.termMonths}</td>
              <th>Additional interest</th>
              <td className="money">₱{money(loan.additionalInterest)}</td>
            </tr>
            <tr>
              <th>Loan date</th>
              <td>{loan.loanDate.toISOString().slice(0, 10)}</td>
              <th>Total paid</th>
              <td className="money">₱{money(loan.totalPayment)}</td>
            </tr>
            <tr>
              <th>Short/over</th>
              <td className="money">₱{money(loan.shortOver)}</td>
              <th>Interest amount</th>
              <td className="money">₱{money(live.interestAmount)}</td>
            </tr>
            {loan.penalty !== 0 ? (
              <tr>
                <th>Penalty</th>
                <td className="money">₱{money(loan.penalty)}</td>
                <th></th>
                <td></td>
              </tr>
            ) : null}
            {loan.transferredOut ? (
              <tr>
                <th>Transferred to another account</th>
                <td className="money">₱{money(loan.transferOutAmount)}</td>
                <th>Transfer date</th>
                <td>{loan.transferOutDate ? loan.transferOutDate.toISOString().slice(0, 10) : "—"}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="card table-wrap">
        <h2>Payment history</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Daily collection lines for this loan (newest first).
        </p>
        <table className="data">
          <thead>
            <tr>
              <th>Date</th>
              <th>Collector</th>
              <th className="money">Amount</th>
              <th className="money">Short/over</th>
              <th className="money">Balance after</th>
            </tr>
          </thead>
          <tbody>
            {historyDesc.map(({ row, balanceAfter }) => (
              <tr key={row.id}>
                <td>{row.collectionDate.toISOString().slice(0, 10)}</td>
                <td>
                  {row.collectorId
                    ? collectorName.get(row.collectorId) ?? "—"
                    : "—"}
                </td>
                <td className="money">₱{money(row.amount)}</td>
                <td className="money">₱{money(row.shortOver)}</td>
                <td className="money">₱{money(balanceAfter)}</td>
              </tr>
            ))}
            {historyDesc.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No collections posted yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
