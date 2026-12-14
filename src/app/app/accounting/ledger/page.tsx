import { requireOrgUser } from "@/lib/auth";
import { syncOrganizationBooks } from "@/lib/books";
import { peso, ymd } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { BooksSubnav } from "@/components/BooksSubnav";
import { parseMonth } from "@/lib/statements";

export default async function LedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; account?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const month = parseMonth(params.month);
  await syncOrganizationBooks(user.organizationId);

  const accounts = await prisma.account.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { code: "asc" },
  });
  const account = accounts.find((row) => row.code === params.account);

  const entries = await prisma.journalEntry.findMany({
    where: {
      organizationId: user.organizationId,
      entryDate: { gte: month.start, lt: month.end },
      ...(account ? { lines: { some: { accountId: account.id } } } : {}),
    },
    include: { lines: { include: { account: true } }, area: true },
    orderBy: [{ entryDate: "asc" }, { createdAt: "asc" }],
    take: 300,
  });

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Accounting</div>
          <h1>General ledger</h1>
          <p className="muted" style={{ margin: 0 }}>
            {month.label}. Each collection and loan release is one entry.
          </p>
        </div>
      </div>
      <BooksSubnav pathname="/app/accounting/ledger" />

      <form className="form-grid" method="get">
        <label className="field">
          Month
          <input name="month" type="month" defaultValue={month.value} />
        </label>
        <label className="field">
          Account
          <select name="account" defaultValue={params.account || ""}>
            <option value="">All accounts</option>
            {accounts.map((row) => (
              <option key={row.id} value={row.code}>
                {row.code} {row.name}
              </option>
            ))}
          </select>
        </label>
        <div style={{ alignSelf: "end" }}>
          <button className="btn btn-primary" type="submit">
            Show
          </button>
        </div>
      </form>

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Date</th>
              <th>Memo</th>
              <th>Account</th>
              <th>Area</th>
              <th className="money">Debit</th>
              <th className="money">Credit</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={6}>No entries in {month.label}.</td>
              </tr>
            ) : null}
            {entries.flatMap((entry) =>
              entry.lines
                .filter((line) => !account || line.accountId === account.id)
                .map((line) => (
                  <tr key={line.id}>
                    <td>{ymd(entry.entryDate)}</td>
                    <td>{entry.memo}</td>
                    <td>
                      {line.account.code} {line.account.name}
                    </td>
                    <td>{entry.area?.name ?? "—"}</td>
                    <td className="money">{line.debit ? `₱${peso(line.debit)}` : ""}</td>
                    <td className="money">{line.credit ? `₱${peso(line.credit)}` : ""}</td>
                  </tr>
                ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
