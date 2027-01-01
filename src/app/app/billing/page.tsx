import { requireOrgUser } from "@/lib/auth";
import { safeQueryText } from "@/lib/safe-query";
import { prisma } from "@/lib/prisma";
import {
  effectiveSubscriptionStatus,
  gcashConfig,
  subscriptionAllowsWrites,
  upgradeAmountPhp,
} from "@/lib/billing";
import {
  createMonthlyInvoiceAction,
  requestGrowthUpgradeAction,
  submitGcashReferenceAction,
} from "./actions";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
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

  const growth = plans.find((p) => p.code === "GROWTH");
  const onGrowth = sub?.plan.code === "GROWTH";
  const openPay = invoices.find(
    (inv) => inv.status === "DUE" || inv.status === "SUBMITTED"
  );
  const openUpgrade = invoices.find(
    (inv) =>
      inv.kind === "UPGRADE" &&
      (inv.status === "DUE" || inv.status === "SUBMITTED")
  );
  const upgradePreview =
    sub && growth && !onGrowth
      ? upgradeAmountPhp(
          sub.plan.setupFeePhp,
          growth.setupFeePhp,
          growth.monthlyPricePhp
        )
      : null;

  const effective = effectiveSubscriptionStatus(
    sub?.status,
    sub?.currentPeriodEnd
  );
  const canWrite = subscriptionAllowsWrites(sub?.status, sub?.currentPeriodEnd);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Billing</div>
          <h1>Subscription &amp; GCash</h1>
          <p className="muted" style={{ margin: 0 }}>
            Pay setup, monthly, or Growth upgrade via GCash. Platform owner
            confirms manually.
          </p>
        </div>
        <div className="actions">
          <form action={createMonthlyInvoiceAction}>
            <button className="btn btn-primary" type="submit">
              Create monthly invoice
            </button>
          </form>
        </div>
      </div>

      {params.error ? (
        <div className="alert alert-danger">
          {safeQueryText(params.error)}
        </div>
      ) : null}
      {params.ok ? (
        <div className="alert alert-ok">{safeQueryText(params.ok)}</div>
      ) : null}

      {openPay ? (
        <div className="card stack">
          <div className="hero-mark">Pay now</div>
          <h2 style={{ marginBottom: 0 }}>
            ₱{money(openPay.amountPhp)} · {openPay.kind.replace("_", " ")}
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            {openPay.description}
          </p>
          <p>
            Send exactly <strong>₱{money(openPay.amountPhp)}</strong> to{" "}
            <strong>{gcash.name}</strong> · <strong>{gcash.number}</strong>,
            then paste the GCash reference below.
          </p>
          {gcash.isPlaceholder ? (
            <div className="alert alert-danger">
              GCash number is still a placeholder. Set{" "}
              <code>GCASH_NUMBER</code> and <code>GCASH_NAME</code> on Hostinger
              before collecting real payments.
            </div>
          ) : null}
          {openPay.status === "SUBMITTED" ? (
            <div className="alert alert-ok">
              Reference <strong>{openPay.gcashReference}</strong> submitted.
              Waiting for platform owner to mark paid.
            </div>
          ) : (
            <form action={submitGcashReferenceAction} className="row">
              <input type="hidden" name="invoiceId" value={openPay.id} />
              <label className="field" style={{ flex: 1, minWidth: 200 }}>
                GCash reference
                <input
                  name="gcashReference"
                  placeholder="e.g. 1234-5678-9012"
                  required
                  defaultValue={openPay.gcashReference ?? ""}
                />
              </label>
              <div style={{ alignSelf: "end" }}>
                <button className="btn btn-primary" type="submit">
                  Submit payment
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <div className="card stack">
          <h2>GCash payment instructions</h2>
          {gcash.isPlaceholder ? (
            <div className="alert alert-danger">
              GCash number is still a placeholder. Set{" "}
              <code>GCASH_NUMBER</code> and <code>GCASH_NAME</code> on the host
              before collecting real payments.
            </div>
          ) : null}
          <p>
            Send to <strong>{gcash.name}</strong> ·{" "}
            <strong>{gcash.number}</strong>
          </p>
          <p className="muted" style={{ margin: 0 }}>
            Create a monthly invoice (or upgrade) when you need to pay, then
            submit the GCash reference. Access unlocks when the owner marks it
            paid.
          </p>
        </div>
      )}

      <div className="card stack">
        <h2>Current plan</h2>
        <p style={{ margin: 0 }}>
          <strong>{sub?.plan.name ?? "—"}</strong>
          {sub?.plan ? (
            <>
              {" "}
              · setup ₱{money(sub.plan.setupFeePhp)} · monthly ₱
              {money(sub.plan.monthlyPricePhp)} · {sub.plan.maxAreas} areas /{" "}
              {sub.plan.maxUsers} users
            </>
          ) : null}
        </p>
        <p style={{ margin: 0 }}>
          Status <strong>{effective ?? "none"}</strong>
          {sub?.status && effective && sub.status !== effective ? (
            <span className="muted"> (stored {sub.status})</span>
          ) : null}
          {sub?.currentPeriodEnd ? (
            <>
              {" "}
              · period ends{" "}
              <strong>
                {sub.currentPeriodEnd.toLocaleString("en-PH", {
                  timeZone: "Asia/Manila",
                })}
              </strong>
            </>
          ) : null}
          {" · "}
          {canWrite ? (
            <span>writes unlocked</span>
          ) : (
            <strong>writes locked</strong>
          )}
        </p>

        {!onGrowth && growth ? (
          <div
            style={{
              marginTop: "0.5rem",
              paddingTop: "0.85rem",
              borderTop: "1px solid var(--border)",
            }}
          >
            <h2>Upgrade to Growth</h2>
            <p className="muted">
              {growth.maxAreas} areas / {growth.maxUsers} users · monthly ₱
              {money(growth.monthlyPricePhp)}. Upgrade invoice ≈ ₱
              {money(upgradePreview ?? 0)} (setup delta, floored at Growth
              monthly).
            </p>
            {openUpgrade ? (
              <div className="alert alert-ok">
                Open upgrade invoice already listed above — pay and submit the
                reference.
              </div>
            ) : (
              <form action={requestGrowthUpgradeAction}>
                <button className="btn btn-primary" type="submit">
                  Request Growth upgrade
                </button>
              </form>
            )}
          </div>
        ) : null}
      </div>

      <div className="card table-wrap">
        <h2>Invoices</h2>
        <table className="data">
          <thead>
            <tr>
              <th>Kind</th>
              <th>Description</th>
              <th className="money">Amount</th>
              <th>Status</th>
              <th>Reference</th>
              <th>Submit</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id}>
                <td>{inv.kind}</td>
                <td>{inv.description}</td>
                <td className="money">₱{money(inv.amountPhp)}</td>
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
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  No invoices yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Plans</h2>
        <ul>
          {plans.map((p) => (
            <li key={p.id}>
              <strong>{p.name}</strong>
              {sub?.planId === p.id ? " (current)" : ""} — setup ₱
              {money(p.setupFeePhp)} · monthly ₱{money(p.monthlyPricePhp)} ·{" "}
              {p.maxAreas} areas / {p.maxUsers} users
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
