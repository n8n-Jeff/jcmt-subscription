import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { gcashConfig } from "@/lib/billing";
import {
  createMonthlyInvoiceAction,
  submitGcashReferenceAction,
} from "./actions";

export default async function BillingPage() {
  const user = await requireOrgUser();
  const gcash = gcashConfig();

  const [sub, invoices, plans] = await Promise.all([
    prisma.subscription.findUnique({
      where: { organizationId: user.organizationId },
      include: { plan: true },
    }),
    prisma.invoice.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.plan.findMany({ orderBy: { monthlyPricePhp: "asc" } }),
  ]);

  const freshInvoices = invoices;

  return (
    <div className="stack">
      <div>
        <h1>Billing</h1>
        <p className="muted">
          Pay setup fee and monthly dues via GCash. Platform owner confirms
          manually.
        </p>
      </div>

      <div className="card stack">
        <h2>GCash payment instructions</h2>
        <p>
          Send to <strong>{gcash.name}</strong> · <strong>{gcash.number}</strong>
        </p>
        <p className="muted">
          After paying, paste your GCash reference on the invoice below. Access
          unlocks when the owner marks it paid.
        </p>
        <p>
          Current plan:{" "}
          <strong>{sub?.plan.name ?? "—"}</strong> · Status{" "}
          <strong>{sub?.status ?? "none"}</strong>
        </p>
        <form action={createMonthlyInvoiceAction}>
          <button className="btn" type="submit">
            Create monthly invoice
          </button>
        </form>
      </div>

      <div className="card table-wrap">
        <h2>Invoices</h2>
        <table className="data">
          <thead>
            <tr>
              <th>Kind</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Reference</th>
              <th>Submit</th>
            </tr>
          </thead>
          <tbody>
            {freshInvoices.map((inv) => (
              <tr key={inv.id}>
                <td>{inv.kind}</td>
                <td className="money">
                  ₱
                  {inv.amountPhp.toLocaleString("en-PH", {
                    minimumFractionDigits: 2,
                  })}
                </td>
                <td>{inv.status}</td>
                <td>{inv.gcashReference ?? "—"}</td>
                <td>
                  {inv.status === "DUE" || inv.status === "SUBMITTED" ? (
                    <form action={submitGcashReferenceAction} className="row">
                      <input type="hidden" name="invoiceId" value={inv.id} />
                      <input
                        name="gcashReference"
                        placeholder="GCash ref"
                        required
                        defaultValue={inv.gcashReference ?? ""}
                      />
                      <button className="btn btn-primary" type="submit">
                        Submit
                      </button>
                    </form>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Plans</h2>
        <ul>
          {plans.map((p) => (
            <li key={p.id}>
              <strong>{p.name}</strong> — setup ₱{p.setupFeePhp} · monthly ₱
              {p.monthlyPricePhp} · {p.maxAreas} areas / {p.maxUsers} users
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
