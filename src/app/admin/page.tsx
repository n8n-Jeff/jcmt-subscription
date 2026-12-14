import { prisma } from "@/lib/prisma";
import {
  confirmInvoicePaidAction,
  reactivateOrgAction,
  suspendOrgAction,
} from "./actions";

export default async function AdminPage() {
  const [orgs, invoices] = await Promise.all([
    prisma.organization.findMany({
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { clients: true, loans: true, memberships: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { status: { in: ["DUE", "SUBMITTED"] } },
      include: { organization: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Admin</div>
          <h1>Platform admin</h1>
          <p className="muted" style={{ margin: 0 }}>
            Confirm GCash payments manually. Suspend tenants that fall behind.
            Clients, loans, and collection live in a workspace login — sign out
            and use the tenant admin.
          </p>
        </div>
      </div>

      <div className="card table-wrap">
        <h2>Pending GCash invoices</h2>
        <table className="data">
          <thead>
            <tr>
              <th>Org</th>
              <th>Kind</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Reference</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id}>
                <td>{inv.organization.name}</td>
                <td>{inv.kind}</td>
                <td className="money">₱{inv.amountPhp.toFixed(2)}</td>
                <td>{inv.status}</td>
                <td>{inv.gcashReference ?? "—"}</td>
                <td>
                  <form action={confirmInvoicePaidAction}>
                    <input type="hidden" name="invoiceId" value={inv.id} />
                    <button className="btn btn-primary" type="submit">
                      Mark paid
                    </button>
                  </form>
                </td>
              </tr>
            ))}
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  No pending invoices.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="card table-wrap">
        <h2>Tenants</h2>
        <table className="data">
          <thead>
            <tr>
              <th>Name</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Clients</th>
              <th>Loans</th>
              <th>Users</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {orgs.map((org) => (
              <tr key={org.id}>
                <td>{org.name}</td>
                <td>{org.subscription?.plan.name ?? "—"}</td>
                <td>{org.subscription?.status ?? "—"}</td>
                <td>{org._count.clients}</td>
                <td>{org._count.loans}</td>
                <td>{org._count.memberships}</td>
                <td>
                  {org.subscription?.status === "SUSPENDED" ? (
                    <form action={reactivateOrgAction}>
                      <input
                        type="hidden"
                        name="organizationId"
                        value={org.id}
                      />
                      <button className="btn btn-primary" type="submit">
                        Reactivate
                      </button>
                    </form>
                  ) : (
                    <form action={suspendOrgAction}>
                      <input
                        type="hidden"
                        name="organizationId"
                        value={org.id}
                      />
                      <button className="btn" type="submit">
                        Suspend
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
