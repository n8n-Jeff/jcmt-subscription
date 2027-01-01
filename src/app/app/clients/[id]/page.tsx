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

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireOrgUser();
  const { id } = await params;
  const today = manilaTodayYmd();

  const client = await prisma.client.findFirst({
    where: { id, organizationId: user.organizationId },
    include: {
      area: true,
      loans: {
        where: { organizationId: user.organizationId },
        include: { area: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!client) notFound();

  const loanRows = client.loans.map((loan) => {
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
    return { loan, live };
  });

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Client</div>
          <h1>{client.name}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {client.area?.name ?? "No area"}
            {client.contactNumber ? ` · ${client.contactNumber}` : ""}
            {client.address ? ` · ${client.address}` : ""}
          </p>
        </div>
        <div className="actions">
          <Link className="btn" href="/app/clients">
            All clients
          </Link>
          <Link className="btn btn-primary" href="/app/loans#add-loan">
            Add loan
          </Link>
        </div>
      </div>

      {client.notes ? (
        <div className="card">
          <h2>Notes</h2>
          <p className="muted" style={{ margin: 0 }}>
            {client.notes}
          </p>
        </div>
      ) : null}

      <div className="card table-wrap">
        <h2>Loans</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Live status vs Manila {today}.
        </p>
        <table className="data">
          <thead>
            <tr>
              <th>JCMT No</th>
              <th>Area</th>
              <th>Due</th>
              <th className="money">Balance</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loanRows.map(({ loan, live }) => (
              <tr key={loan.id}>
                <td>
                  <Link
                    href={`/app/loans/${loan.id}`}
                    style={{ color: "var(--primary-teal)", fontWeight: 650 }}
                  >
                    {loan.jcmtNo}
                  </Link>
                </td>
                <td>{loan.area?.name ?? "—"}</td>
                <td>{loan.dueDate.toISOString().slice(0, 10)}</td>
                <td className="money">₱{money(live.balance)}</td>
                <td>
                  <span className={`badge ${statusCssKey(live.status)}`}>
                    {live.status || "—"}
                  </span>
                </td>
              </tr>
            ))}
            {loanRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No loans for this client.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
