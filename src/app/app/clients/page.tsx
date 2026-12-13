import Link from "next/link";
import { requireOrgUser, isReadOnly } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createClientAction } from "./actions";

export default async function ClientsPage() {
  const user = await requireOrgUser();
  const readOnly = isReadOnly(user);

  const [clients, areas] = await Promise.all([
    prisma.client.findMany({
      where: { organizationId: user.organizationId },
      include: { area: true, _count: { select: { loans: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.area.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Clients</div>
          <h1>Client master</h1>
          <p className="muted" style={{ margin: 0 }}>
            Tenant-scoped borrowers. Open a row for loan history.
          </p>
        </div>
        {!readOnly ? (
          <div className="actions">
            <a className="btn btn-primary" href="#add-client">
              Add client
            </a>
          </div>
        ) : null}
      </div>

      {!readOnly ? (
        <div className="card" id="add-client">
          <h2>Add client</h2>
          <form action={createClientAction} className="form-grid">
            <label className="field">
              Name
              <input name="name" required placeholder="LAST, FIRST MIDDLE" />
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
              Contact
              <input name="contactNumber" />
            </label>
            <label className="field">
              Address
              <input name="address" />
            </label>
            <div style={{ alignSelf: "end" }}>
              <button className="btn btn-primary" type="submit">
                Save client
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Name</th>
              <th>Area</th>
              <th>Contact</th>
              <th>Loans</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link
                    href={`/app/clients/${c.id}`}
                    style={{ color: "var(--primary-teal)", fontWeight: 650 }}
                  >
                    {c.name}
                  </Link>
                </td>
                <td>{c.area?.name ?? "—"}</td>
                <td>{c.contactNumber ?? "—"}</td>
                <td>{c._count.loans}</td>
              </tr>
            ))}
            {clients.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  No clients yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
