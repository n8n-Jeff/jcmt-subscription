import { CHART } from "@/domain/accounting";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { manilaTodayYmd } from "@/domain/lending";
import { peso, ymd } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { BooksSubnav } from "@/components/BooksSubnav";
import { saveJournalAction } from "../actions";

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireOrgUser();
  const readOnly = isReadOnly(user);
  const { error } = await searchParams;
  const today = manilaTodayYmd();
  const [areas, entries] = await Promise.all([
    prisma.area.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.journalEntry.findMany({
      where: { organizationId: user.organizationId, source: "MANUAL" },
      include: { lines: { include: { account: true } } },
      orderBy: { entryDate: "desc" },
      take: 20,
    }),
  ]);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Accounting</div>
          <h1>Journal entry</h1>
          <p className="muted" style={{ margin: 0 }}>
            For a penalty, a correction, or anything the loan screen does not post. Debits must equal credits.
          </p>
        </div>
      </div>
      <BooksSubnav pathname="/app/accounting/journal" />
      {error ? <p className="error">{error}</p> : null}

      {!readOnly ? (
        <div className="card">
          <h2>New entry</h2>
          <form action={saveJournalAction} className="stack">
            <div className="form-grid">
              <label className="field">
                Date
                <input name="entryDate" type="date" defaultValue={today} required />
              </label>
              <label className="field">
                Area
                <select name="areaId" defaultValue="">
                  <option value="">Whole shop</option>
                  {areas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" style={{ gridColumn: "1 / -1" }}>
                Memo
                <input name="memo" required placeholder="Penalty on JCMT-AREA3-084" />
              </label>
            </div>
            {Array.from({ length: 4 }, (_, index) => (
              <div className="form-grid" key={index}>
                <label className="field">
                  Account
                  <select name={`code_${index}`} defaultValue="">
                    <option value="">—</option>
                    {CHART.map((account) => (
                      <option key={account.code} value={account.code}>
                        {account.code} {account.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Debit
                  <input name={`debit_${index}`} type="number" step="0.01" defaultValue="0" />
                </label>
                <label className="field">
                  Credit
                  <input name={`credit_${index}`} type="number" step="0.01" defaultValue="0" />
                </label>
              </div>
            ))}
            <div>
              <button className="btn btn-primary" type="submit">
                Save journal entry
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Date</th>
              <th>Memo</th>
              <th>Lines</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={3}>No manual entries yet.</td>
              </tr>
            ) : null}
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td>{ymd(entry.entryDate)}</td>
                <td>{entry.memo}</td>
                <td>
                  {entry.lines
                    .map((line) => {
                      const side = line.debit ? `Dr ₱${peso(line.debit)}` : `Cr ₱${peso(line.credit)}`;
                      return `${line.account.name} ${side}`;
                    })
                    .join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
