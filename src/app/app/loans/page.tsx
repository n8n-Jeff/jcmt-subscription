import { requireOrgUser, isReadOnly } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeLoanFigures, manilaTodayYmd, statusCssKey } from "@/domain/lending";
import { createLoanAction } from "./actions";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default async function LoansPage() {
  const user = await requireOrgUser();
  const readOnly = isReadOnly(user);
  const today = manilaTodayYmd();

  const [loans, clients] = await Promise.all([
    prisma.loan.findMany({
      where: { organizationId: user.organizationId },
      include: { client: true, area: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.client.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="stack">
      <div>
        <h1>Loans</h1>
        <p className="muted">
          Live status vs Manila today ({today}) using centralized formulas.
        </p>
      </div>

      {!readOnly ? (
        <div className="card">
          <h2>Add loan</h2>
          <form action={createLoanAction} className="form-grid">
            <label className="field">
              Client
              <select name="clientId" required defaultValue="">
                <option value="" disabled>
                  Select…
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              JCMT No
              <input name="jcmtNo" required placeholder="JCMT-AREA1-001" />
            </label>
            <label className="field">
              Principal
              <input name="principal" type="number" step="0.01" required />
            </label>
            <label className="field">
              Interest rate (decimal)
              <input name="interestRate" type="number" step="0.01" defaultValue="0.10" />
            </label>
            <label className="field">
              Term (months)
              <select name="termMonths" defaultValue="2">
                <option value="1">1</option>
                <option value="2">2</option>
              </select>
            </label>
            <label className="field">
              Additional interest
              <input name="additionalInterest" type="number" step="0.01" defaultValue="0" />
            </label>
            <label className="field">
              Loan date
              <input name="loanDate" type="date" required />
            </label>
            <label className="field">
              Due date
              <input name="dueDate" type="date" required />
            </label>
            <div style={{ alignSelf: "end" }}>
              <button className="btn btn-primary" type="submit">
                Save loan
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>JCMT No</th>
              <th>Client</th>
              <th>Area</th>
              <th>Due</th>
              <th className="money">Receivable</th>
              <th className="money">Balance</th>
              <th className="money">Daily</th>
              <th>Live status</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((loan) => {
              const live = computeLoanFigures({
                principal: loan.principal,
                termMonths: loan.termMonths,
                interestRate: loan.interestRate,
                additionalInterest: loan.additionalInterest,
                totalPayment: loan.totalPayment,
                shortOver: loan.shortOver,
                priorSystemFullyPaid: loan.priorSystemFullyPaid,
                dueDate: loan.dueDate,
                referenceDate: today,
              });
              return (
                <tr key={loan.id}>
                  <td>{loan.jcmtNo}</td>
                  <td>{loan.client.name}</td>
                  <td>{loan.area?.name ?? "—"}</td>
                  <td>{loan.dueDate.toISOString().slice(0, 10)}</td>
                  <td className="money">{money(live.totalReceivable)}</td>
                  <td className="money">{money(live.balance)}</td>
                  <td className="money">{money(live.dailyPayment)}</td>
                  <td>
                    <span className={`badge ${statusCssKey(live.status)}`}>
                      {live.status || "—"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
