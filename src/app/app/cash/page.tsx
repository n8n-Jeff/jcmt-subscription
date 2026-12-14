import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { manilaTodayYmd } from "@/domain/lending";
import { createCashEntryAction } from "./actions";

export default async function CashPage() {
  const user = await requireOrgUser();
  const readOnly = isReadOnly(user);
  const today = manilaTodayYmd();

  const [entries, areas] = await Promise.all([
    prisma.cashEntry.findMany({
      where: { organizationId: user.organizationId },
      include: { area: true },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.area.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  const inn = entries.filter((e) => e.kind === "IN").reduce((s, e) => s + e.amount, 0);
  const out = entries.filter((e) => e.kind === "OUT").reduce((s, e) => s + e.amount, 0);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Cash</div>
          <h1>Cash register</h1>
          <p className="muted" style={{ margin: 0 }}>
            Cash the owner puts in or takes out. Each line posts to the books. Collections stay on the collection sheet.
          </p>
        </div>
        {!readOnly ? (
          <div className="actions">
            <a className="btn btn-primary" href="#add-entry">
              Add entry
            </a>
          </div>
        ) : null}
      </div>

      <div className="row">
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Cash in</div>
          <h2>₱{inn.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</h2>
        </div>
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Cash out</div>
          <h2>₱{out.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</h2>
        </div>
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Net (listed)</div>
          <h2>
            ₱{(inn - out).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
          </h2>
        </div>
      </div>

      {!readOnly ? (
        <div className="card" id="add-entry">
          <h2>Add entry</h2>
          <form action={createCashEntryAction} className="form-grid">
            <label className="field">
              Date
              <input name="entryDate" type="date" defaultValue={today} required />
            </label>
            <label className="field">
              Kind
              <select name="kind" defaultValue="IN">
                <option value="IN">IN</option>
                <option value="OUT">OUT</option>
              </select>
            </label>
            <label className="field">
              Area
              <select name="areaId" defaultValue="">
                <option value="">—</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Amount
              <input name="amount" type="number" step="0.01" required />
            </label>
            <label className="field" style={{ gridColumn: "1 / -1" }}>
              Description
              <input name="description" required placeholder="Collection remittance / meals" />
            </label>
            <div>
              <button className="btn btn-primary" type="submit">
                Save entry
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
              <th>Kind</th>
              <th>Area</th>
              <th>Description</th>
              <th className="money">Amount</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td>{e.entryDate.toISOString().slice(0, 10)}</td>
                <td>{e.kind}</td>
                <td>{e.area?.name ?? "—"}</td>
                <td>{e.description}</td>
                <td className="money">
                  ₱{e.amount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                </td>
              </tr>
            ))}
            {entries.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No cash entries yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
