import { requireOrgUser, isReadOnly } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import {
  createAreaAction,
  createCollectorAction,
  toggleCollectorAction,
} from "./actions";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const readOnly = isReadOnly(user);
  const gate = await getOrgBillingGate(user.organizationId);
  const canWrite = gate.canWrite && !readOnly;
  const maxAreas = gate.subscription?.plan?.maxAreas ?? 99;

  const [areas, collectors] = await Promise.all([
    prisma.area.findMany({
      where: { organizationId: user.organizationId },
      include: {
        _count: { select: { clients: true, loans: true, collectors: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.collector.findMany({
      where: { organizationId: user.organizationId },
      include: { area: true },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
  ]);

  return (
    <div className="stack">
      <div>
        <h1>Setup</h1>
        <p className="muted">
          Areas and collectors for collection sheets. Plan limit: {areas.length}/
          {maxAreas} areas.
        </p>
      </div>

      {params.error ? (
        <div className="alert alert-danger">{params.error}</div>
      ) : null}
      {params.ok ? <div className="alert alert-ok">{params.ok}</div> : null}

      {!gate.canWrite ? (
        <div className="alert alert-danger">
          Billing locked. Open Billing before editing setup.
        </div>
      ) : null}

      <div className="card">
        <h2>Areas</h2>
        {canWrite ? (
          <form action={createAreaAction} className="row" style={{ marginBottom: "1rem" }}>
            <label className="field" style={{ flex: 1, minWidth: 180 }}>
              New area name
              <input name="name" required placeholder="AREA 4" />
            </label>
            <button className="btn btn-primary" type="submit">
              Add area
            </button>
          </form>
        ) : null}

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Clients</th>
                <th>Loans</th>
                <th>Collectors</th>
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td>{a._count.clients}</td>
                  <td>{a._count.loans}</td>
                  <td>{a._count.collectors}</td>
                </tr>
              ))}
              {areas.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    No areas yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>Collectors</h2>
        {canWrite ? (
          <form
            action={createCollectorAction}
            className="form-grid"
            style={{ marginBottom: "1rem" }}
          >
            <label className="field">
              Name
              <input name="name" required placeholder="Collector full name" />
            </label>
            <label className="field">
              Default area
              <select name="areaId" defaultValue="">
                <option value="">—</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <div style={{ alignSelf: "end" }}>
              <button className="btn btn-primary" type="submit">
                Add collector
              </button>
            </div>
          </form>
        ) : null}

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Area</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {collectors.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.area?.name ?? "—"}</td>
                  <td>{c.active ? "Active" : "Inactive"}</td>
                  <td>
                    {canWrite ? (
                      <form action={toggleCollectorAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <input
                          type="hidden"
                          name="active"
                          value={c.active ? "0" : "1"}
                        />
                        <button className="btn btn-ghost" type="submit">
                          {c.active ? "Deactivate" : "Activate"}
                        </button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
              {collectors.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    No collectors yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
