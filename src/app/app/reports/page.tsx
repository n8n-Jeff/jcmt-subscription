import Link from "next/link";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { accountBalance } from "@/domain/accounting";
import { peso } from "@/lib/money";
import { loadReports } from "@/lib/statements";
import { BooksSubnav } from "@/components/BooksSubnav";
import { lockMonthAction } from "./actions";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; view?: string }>;
}) {
  const user = await requireOrgUser();
  const readOnly = isReadOnly(user);
  const params = await searchParams;
  const report = await loadReports(user.organizationId, params.month);
  const view = ["income", "balance", "cash"].includes(params.view || "")
    ? params.view!
    : "trial";
  const monthQuery = `month=${report.month.value}`;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Reports</div>
          <h1>{report.month.label}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {report.locked ? "This month is closed." : "This month is still open."} Trial balance{" "}
            {report.trial.balanced ? "matches." : "does not match."}
          </p>
        </div>
      </div>
      <BooksSubnav pathname="/app/reports" />

      <form className="form-grid" method="get">
        <label className="field">
          Month
          <input name="month" type="month" defaultValue={report.month.value} />
        </label>
        <input type="hidden" name="view" value={view} />
        <div style={{ alignSelf: "end" }}>
          <button className="btn btn-primary" type="submit">
            Show month
          </button>
        </div>
      </form>

      <nav className="collection-subnav" aria-label="Financial statements">
        <Link className={`collection-subnav-link${view === "trial" ? " is-active" : ""}`} href={`/app/reports?${monthQuery}&view=trial`}>
          Trial balance
        </Link>
        <Link className={`collection-subnav-link${view === "income" ? " is-active" : ""}`} href={`/app/reports?${monthQuery}&view=income`}>
          Income statement
        </Link>
        <Link className={`collection-subnav-link${view === "balance" ? " is-active" : ""}`} href={`/app/reports?${monthQuery}&view=balance`}>
          Balance sheet
        </Link>
        <Link className={`collection-subnav-link${view === "cash" ? " is-active" : ""}`} href={`/app/reports?${monthQuery}&view=cash`}>
          Cash flow
        </Link>
      </nav>

      {view === "trial" ? (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Account</th>
                <th className="money">Debit</th>
                <th className="money">Credit</th>
              </tr>
            </thead>
            <tbody>
              {report.trial.lines.map((line) => (
                <tr key={line.code}>
                  <td>
                    {line.code} {line.name}
                  </td>
                  <td className="money">{line.debitBalance ? `₱${peso(line.debitBalance)}` : ""}</td>
                  <td className="money">{line.creditBalance ? `₱${peso(line.creditBalance)}` : ""}</td>
                </tr>
              ))}
              <tr>
                <td>Total</td>
                <td className="money">₱{peso(report.trial.debit)}</td>
                <td className="money">₱{peso(report.trial.credit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}

      {view === "income" ? (
        <div className="card table-wrap">
          <table className="data">
            <tbody>
              {report.income.income.filter((row) => row.credit - row.debit !== 0).map((row) => (
                <tr key={row.code}>
                  <td>{row.name}</td>
                  <td className="money">₱{peso(row.credit - row.debit)}</td>
                </tr>
              ))}
              <tr>
                <td>Total income</td>
                <td className="money">₱{peso(report.income.incomeTotal)}</td>
              </tr>
              {report.income.cost.filter((row) => row.debit - row.credit !== 0).map((row) => (
                <tr key={row.code}>
                  <td>{row.name}</td>
                  <td className="money">₱{peso(row.debit - row.credit)}</td>
                </tr>
              ))}
              <tr>
                <td>Gross profit</td>
                <td className="money">₱{peso(report.income.grossProfit)}</td>
              </tr>
              {report.income.expense.filter((row) => row.debit - row.credit !== 0).map((row) => (
                <tr key={row.code}>
                  <td>{row.name}</td>
                  <td className="money">₱{peso(row.debit - row.credit)}</td>
                </tr>
              ))}
              <tr>
                <td>Net income</td>
                <td className="money">₱{peso(report.income.netIncome)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}

      {view === "balance" ? (
        <div className="card table-wrap">
          <table className="data">
            <tbody>
              {report.sheet.assets.filter((row) => accountBalance(row) !== 0).map((row) => (
                <tr key={row.code}>
                  <td>{row.name}</td>
                  <td className="money">₱{peso(accountBalance(row))}</td>
                </tr>
              ))}
              <tr>
                <td>Total assets</td>
                <td className="money">₱{peso(report.sheet.assetTotal)}</td>
              </tr>
              {report.sheet.liabilities.filter((row) => accountBalance(row) !== 0).map((row) => (
                <tr key={row.code}>
                  <td>{row.name}</td>
                  <td className="money">₱{peso(accountBalance(row))}</td>
                </tr>
              ))}
              {report.sheet.equity
                .filter((row) => accountBalance(row) !== 0)
                .map((row) => (
                  <tr key={row.code}>
                    <td>{row.name}</td>
                    <td className="money">
                      ₱{peso(row.debitNormal ? -accountBalance(row) : accountBalance(row))}
                    </td>
                  </tr>
                ))}
              <tr>
                <td>Earnings so far</td>
                <td className="money">₱{peso(report.sheet.earnings)}</td>
              </tr>
              <tr>
                <td>Total liabilities and owner stake</td>
                <td className="money">₱{peso(report.sheet.liabilityTotal + report.sheet.equityTotal)}</td>
              </tr>
            </tbody>
          </table>
          <p className="muted">{report.sheet.balanced ? "The balance sheet matches." : "The balance sheet does not match."}</p>
        </div>
      ) : null}

      {view === "cash" ? (
        <div className="card">
          <p>Cash at the start of the month: ₱{peso(report.cashStart)}</p>
          <p>Collections and other operating cash in: ₱{peso(report.flow.operatingIn)}</p>
          <p>Bills and operating cash out: ₱{peso(report.flow.operatingOut)}</p>
          <p>Owner cash in: ₱{peso(report.flow.financingIn)}</p>
          <p>Loans released and owner cash out: ₱{peso(report.flow.financingOut)}</p>
          <p>Change this month: ₱{peso(report.flow.net)}</p>
          <p>Cash at the end of the month: ₱{peso(report.cashEnd)}</p>
        </div>
      ) : null}

      {!readOnly && !report.locked ? (
        <form action={lockMonthAction}>
          <input type="hidden" name="month" value={report.month.value} />
          <button className="btn" type="submit">
            Close {report.month.label}
          </button>
        </form>
      ) : null}
    </div>
  );
}
