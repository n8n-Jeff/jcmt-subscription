import { CHART } from "@/domain/accounting";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { ensureChart } from "@/lib/books";
import { peso } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { BooksSubnav } from "@/components/BooksSubnav";
import { rebuildBooksAction, saveOpeningBalanceAction } from "./actions";

export default async function ChartPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireOrgUser();
  const readOnly = isReadOnly(user);
  const { error } = await searchParams;
  // Books are posted when loans, collections, cash and bills are saved.
  // Rebuilding every journal on each page view made this page take ~30s.
  await ensureChart(user.organizationId);
  const accounts = await prisma.account.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { code: "asc" },
  });

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Accounting</div>
          <h1>Chart of accounts</h1>
          <p className="muted" style={{ margin: 0 }}>
            One list for the whole shop. Loan releases and collections post to these names.
          </p>
        </div>
      </div>
      <BooksSubnav pathname="/app/accounting" />
      {error ? <p className="error">{error}</p> : null}

      {!readOnly ? (
        <div className="card">
          <h2>Rebuild books</h2>
          <p className="muted">
            Loan releases, collections, cash and bills post to the books when they are saved. Use this only to rebuild those automatic entries.
          </p>
          <form action={rebuildBooksAction}>
            <button className="btn" type="submit">
              Rebuild books
            </button>
          </form>
        </div>
      ) : null}

      {!readOnly ? (
        <div className="card">
          <h2>Opening balance</h2>
          <p className="muted">
            Use this for cash already in the drawer before the first loan in this system. Loans already on the book are posted from the loan list.
          </p>
          <form action={saveOpeningBalanceAction} className="form-grid">
            <label className="field">
              Account
              <select name="code" defaultValue="1100">
                {CHART.map((account) => (
                  <option key={account.code} value={account.code}>
                    {account.code} {account.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Amount
              <input name="amount" type="number" step="0.01" required />
            </label>
            <div style={{ alignSelf: "end" }}>
              <button className="btn btn-primary" type="submit">
                Save opening balance
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Type</th>
              <th className="money">Opening</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.id}>
                <td>{account.code}</td>
                <td>{account.name}</td>
                <td>{account.type.replaceAll("_", " ")}</td>
                <td className="money">₱{peso(account.openingBalance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
